# GitHub actions

These steps write to GitHub. Run each one only when the user asks for it, and only after the user confirms the exact content or the exact threads.

Use the repository and the pull request number from the fetch step. `<OWNER>`, `<REPO>`, and `<PR_NUMBER>` stand for those values.

## Post replies

Reply to the items that have a drafted reply: **Reject**, **Accept with alternative**, and **Your own idea**. Do not reply to **Accept** items. Review summaries cannot be answered this way, so tell the user which items were left out and why.

1. Show every reply with the item number and the thread, exactly as it will be posted.
2. Ask the user to confirm. Apply any edits that the user gives, show the changed text again, and ask again.
3. For each confirmed reply, write the text to a temporary file and post it. The file keeps the shell from parsing the text.

```bash
REPLY_FILE="$(mktemp)"
cat > "$REPLY_FILE" <<'REPLY_END'
<the confirmed reply>
REPLY_END
gh api --method POST "/repos/<OWNER>/<REPO>/pulls/<PR_NUMBER>/comments/<COMMENT_ID>/replies" \
  -F body=@"$REPLY_FILE" --jq '.html_url'
rm -f "$REPLY_FILE"
```

- `<COMMENT_ID>` is the `reply_to` value of the thread, the ID of its first comment.
- The command prints the URL of the new reply. Share the URLs with the user.
- Post the replies one at a time. If one fails, stop, report the error, and ask the user how to continue.
- Do not post a reply twice. Keep a list of the items that already have a reply in this session.
- Replies can be posted before or after the changes are implemented. A reply never promises a commit.

## Check that the changes are pushed

Run this check when the user says that they have pushed. The skill does not push.

```bash
git status --porcelain
git rev-list --count '@{upstream}..HEAD'
git rev-parse HEAD
gh pr view <PR_NUMBER> --json headRefOid --jq '.headRefOid'
```

The changes are pushed when all of these are true:

- `git status --porcelain` prints nothing, so no change is left uncommitted.
- `git rev-list --count` prints `0`, so no commit is left unpushed.
- The two commit IDs are the same, so the pull request holds the local `HEAD`.

If a check fails, tell the user which one and stop. Do not push for the user.

## Offer to resolve threads

Offer this only after the push check passes. Never resolve a thread during the first run of the skill.

Offer to resolve the threads whose item was **Accept** and was applied without an error. Leave these threads open:

- **Reject** threads, so that the reviewer can answer the reason.
- **Accept with alternative** and **Your own idea** threads, because the reviewer should confirm the different fix.
- Threads whose change failed or was skipped.

1. List the threads that can be resolved, with the item number, the file, and the lines.
2. Ask the user which of them to resolve. Do not resolve any thread without a yes.
3. For each confirmed thread, run the mutation with its `thread_id`:

```bash
gh api graphql \
  -f query='mutation ($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread { isResolved } } }' \
  -f id="<THREAD_ID>" \
  --jq '.data.resolveReviewThread.thread.isResolved'
```

The command prints `true` when the thread is resolved. Report any other result.
