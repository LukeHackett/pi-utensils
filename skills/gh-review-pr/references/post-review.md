# Post the pending review

Check the anchors, then create one pending review with all the comments. Skip this page on a self-review.

The script `scripts/post-review.sh` does the checks and the request, so that they are the same on every run. The path is relative to the folder of this skill.

## 1. Write the comments to a file

Write the drafted comments as a JSON array to a temporary file. Use a quoted heredoc, so that the shell does not touch the text:

```bash
COMMENTS="$(mktemp)"
cat > "$COMMENTS" <<'COMMENTS_END'
[
  {"path": "src/api.ts", "line": 42, "side": "RIGHT", "body": "..."},
  {"path": "src/api.ts", "start_line": 50, "start_side": "RIGHT", "line": 56, "side": "RIGHT", "body": "..."}
]
COMMENTS_END
```

Escape the quotes and the line breaks inside each `body` as JSON requires. The fields are in [comment-format.md](comment-format.md).

If there are findings that cannot be anchored, write them as the bulleted list from [comment-format.md](comment-format.md) to a second file, for example `$BODY`. This becomes the body of the review.

## 2. Dry run

```bash
scripts/post-review.sh --dry-run <OWNER>/<REPO> <PR_NUMBER> <HEAD_SHA> "$COMMENTS" ["$BODY"]
```

The dry run changes nothing on GitHub. It checks:

- The comments file is valid, has between 1 and 20 comments, and each comment has a path, a body, and a line. A `suggestion` block is refused.
- The signed-in user did not write the pull request. If they did, it stops with exit code 4.
- The signed-in user has no pending review on the pull request. If they have one, it stops with exit code 2.
- Every `line`, and every `start_line`, is on a line that the diff shows. GitHub rejects the whole review with `422` if one is not, and it does not say which. The script prints each one as `NOT IN DIFF: <path> <side> <line>`.

For each `NOT IN DIFF` line:

- If you can see the right line in the patch, correct the comment.
- If the finding is not about a changed line, move it to the list of findings that cannot be anchored.

Run the dry run again until it prints `OK`.

## 3. Create the review

```bash
scripts/post-review.sh <OWNER>/<REPO> <PR_NUMBER> <HEAD_SHA> "$COMMENTS" ["$BODY"]
```

- The script prints the URL of the pending review. Give it to the user.
- It sends one request with all the comments, so there is one review and no stream of notifications.
- It sets `commit_id` to `<HEAD_SHA>`, the commit that you read. If the pull request has moved on, GitHub may show a comment as outdated. This is expected.
- It sets no `event`, so GitHub keeps the review pending. Never add an `event`, and never submit the review.
- Remove the temporary files when you are done.

## Exit codes and errors

| Exit code | Meaning and action                                                                                                                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | Done. The review URL is printed, or `OK` for a dry run.                                                                                                                                                                 |
| 1         | Bad input, or an anchor that is not in the diff. Read the messages, fix the comments, and run the dry run again.                                                                                                        |
| 2         | The user has a pending review already. Tell them to submit it or delete it in GitHub. Do not do it for them.                                                                                                            |
| 3         | GitHub returned an error. Read the message. A `404` means the token cannot see the pull request or the number is wrong. A `403` can mean a missing permission or a rate limit. On a rate limit, stop and tell the user. |
| 4         | The user wrote the pull request. This is a self-review, so print the comments in chat instead.                                                                                                                          |

Change something before you retry a failed command. Do not retry in a loop. If the request fails, print the drafted comments in chat, so that the work is not lost.
