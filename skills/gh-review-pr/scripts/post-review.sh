#!/usr/bin/env bash
# Create a PENDING pull request review with inline comments, after checking every anchor.
#
# Usage:
#   post-review.sh [--dry-run] OWNER/REPO PR_NUMBER HEAD_SHA COMMENTS_FILE [BODY_FILE]
#
#   COMMENTS_FILE  JSON array of {path, line, side?, start_line?, start_side?, body}.
#   BODY_FILE      Optional text file for the body of the review.
#   --dry-run      Run every check and print the result. Do not create the review.
#
# Needs: bash, gh (signed in), jq, awk.
#
# Exit codes:
#   0  Valid. The review URL is printed, or "OK" with --dry-run.
#   1  Bad input, or an anchor that is not in the diff. Details are printed.
#   2  The signed-in user already has a pending review on this pull request.
#   3  GitHub returned an error.
#   4  The signed-in user wrote the pull request. Nothing is posted on one's own pull request.
#
# The review is created without an "event", so GitHub keeps it pending. The script never
# submits, approves, or requests changes.

set -euo pipefail

export GH_PROMPT_DISABLED=1 GH_PAGER=cat NO_COLOR=1 GH_NO_UPDATE_NOTIFIER=1

MAX_COMMENTS=20

die() {
  local code="$1"
  shift
  echo "$*" >&2
  exit "$code"
}

dry_run=false
if [ "${1:-}" = "--dry-run" ]; then
  dry_run=true
  shift
fi

[ "$#" -ge 4 ] && [ "$#" -le 5 ] ||
  die 1 "Usage: post-review.sh [--dry-run] OWNER/REPO PR_NUMBER HEAD_SHA COMMENTS_FILE [BODY_FILE]"

repo="$1"
pr="$2"
sha="$3"
comments_file="$4"
body_file="${5:-}"

case "$repo" in */*) ;; *) die 1 "REPO must look like OWNER/REPO, got: $repo" ;; esac
case "$pr" in '' | *[!0-9]*) die 1 "PR_NUMBER must be a number, got: $pr" ;; esac
case "$sha" in '' | *[!0-9a-fA-F]*) die 1 "HEAD_SHA must be a commit ID, got: $sha" ;; esac
[ -f "$comments_file" ] || die 1 "Comments file not found: $comments_file"
[ -z "$body_file" ] || [ -f "$body_file" ] || die 1 "Body file not found: $body_file"

for tool in gh jq awk; do
  command -v "$tool" > /dev/null || die 1 "Missing required tool: $tool"
done

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# 1. The comments file must be valid, and must follow the rules of the skill.
jq -e . "$comments_file" > /dev/null 2>&1 || die 1 "The comments file is not valid JSON."

problems="$(jq -r --argjson max "$MAX_COMMENTS" '
  if type != "array" then "The comments file must be a JSON array."
  elif length == 0 then "There are no comments."
  elif length > $max then "There are \(length) comments. The most allowed is \($max)."
  else
    to_entries[] | .key as $i | .value as $c |
    (
      if ($c.path | type) != "string" or $c.path == "" then "comment \($i): path must be a non-empty string" else empty end,
      if ($c.body | type) != "string" or ($c.body | gsub("\\s"; "") == "") then "comment \($i): body must be non-empty text" else empty end,
      if ($c.line | type) != "number" or $c.line < 1 or $c.line != ($c.line | floor) then "comment \($i): line must be a positive integer" else empty end,
      if ($c.side // "RIGHT") != "RIGHT" and ($c.side // "RIGHT") != "LEFT" then "comment \($i): side must be RIGHT or LEFT" else empty end,
      if ($c | has("start_line")) and (($c.start_line | type) != "number" or $c.start_line >= ($c.line // 0)) then "comment \($i): start_line must be a number before line" else empty end,
      if ($c | has("start_line")) and (($c.start_side // $c.side // "RIGHT") != ($c.side // "RIGHT")) then "comment \($i): start_side must equal side" else empty end,
      if (($c.body // "") | type) == "string" and (($c.body // "") | contains("```suggestion")) then "comment \($i): suggestion blocks are not allowed" else empty end,
      if ($c | has("event")) then "comment \($i): event is not allowed" else empty end
    )
  end' "$comments_file")"
if [ -n "$problems" ]; then
  echo "$problems" >&2
  exit 1
fi

# 2. Never post on the user's own pull request.
me="$(gh api user --jq '.login')" || die 3 "Could not read the signed-in user. Run: gh auth status"
author="$(gh pr view "$pr" --repo "$repo" --json author --jq '.author.login' 2> /dev/null)" ||
  die 3 "Could not read pull request #$pr in $repo."
if [ "$(printf '%s' "$me" | tr '[:upper:]' '[:lower:]')" = "$(printf '%s' "$author" | tr '[:upper:]' '[:lower:]')" ]; then
  die 4 "Pull request #$pr was written by $me. Nothing is posted on your own pull request."
fi

# 3. One pending review for each user is allowed. Never touch an existing one.
pending="$(gh api --paginate "repos/$repo/pulls/$pr/reviews" \
  --jq '.[] | select(.state == "PENDING") | .id')" || die 3 "Could not list the reviews."
if [ -n "$pending" ]; then
  die 2 "You already have a pending review on #$pr. Submit it or delete it in GitHub, then run this again."
fi

# 4. Build the list of lines that can take a comment, from the patch of each file.
gh api --paginate --slurp "repos/$repo/pulls/$pr/files" | jq 'add // []' > "$tmp/files.json" ||
  die 3 "Could not list the files of the pull request."

jq -r '.[] | select(.patch != null) | .filename' "$tmp/files.json" | while IFS= read -r f; do
  jq -r --arg p "$f" '.[] | select(.filename == $p) | .patch' "$tmp/files.json" |
    awk -v f="$f" '
      /^@@/ { match($0, /-[0-9]+/); old = substr($0, RSTART + 1, RLENGTH - 1) + 0
              match($0, /\+[0-9]+/); new = substr($0, RSTART + 1, RLENGTH - 1) + 0; next }
      /^\\/ { next }
      /^-/  { print f "\tLEFT\t" old++; next }
      /^\+/ { print f "\tRIGHT\t" new++; next }
            { print f "\tRIGHT\t" new++; print f "\tLEFT\t" old++ }'
done > "$tmp/valid.tsv"

# 5. Check every anchor, and the start of every range.
bad=0
while IFS=$'\t' read -r p s l; do
  if ! grep -qxF -- "$(printf '%s\t%s\t%s' "$p" "$s" "$l")" "$tmp/valid.tsv"; then
    echo "NOT IN DIFF: $p $s $l" >&2
    bad=1
  fi
done < <(jq -r '.[] | [.path, (.side // "RIGHT"), (.line | tostring)],
                (select(.start_line != null) | [.path, (.start_side // .side // "RIGHT"), (.start_line | tostring)])
                | @tsv' "$comments_file")
[ "$bad" -eq 0 ] ||
  die 1 "Fix each line above, or move the finding to the review body. Nothing was posted."

if [ "$dry_run" = true ]; then
  echo "OK: $(jq length "$comments_file") comments, all anchors are in the diff. Nothing was posted."
  exit 0
fi

# 6. Create the pending review. There is no "event", so GitHub keeps it pending.
if [ -n "$body_file" ] && [ -s "$body_file" ]; then
  jq -n --arg sha "$sha" --rawfile body "$body_file" --slurpfile c "$comments_file" \
    '{commit_id: $sha, body: $body, comments: $c[0]}' > "$tmp/review.json"
else
  jq -n --arg sha "$sha" --slurpfile c "$comments_file" \
    '{commit_id: $sha, comments: $c[0]}' > "$tmp/review.json"
fi

gh api --method POST "repos/$repo/pulls/$pr/reviews" --input "$tmp/review.json" --jq '.html_url' ||
  die 3 "GitHub rejected the review. Nothing was posted."
