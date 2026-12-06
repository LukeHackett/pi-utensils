# Comment format

How to write an inline comment, and how to report the result in chat.

## Anchor

Each comment is tied to the code it is about:

| Field        | Meaning                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------ |
| `path`       | The path of the file in the head commit. For a renamed file, the new path.                 |
| `line`       | The line in the file that shows the problem. For a range, the last line of the range.      |
| `side`       | `RIGHT` for an added line or an unchanged line in the new file. `LEFT` for a deleted line. |
| `start_line` | Only for a range. The first line of the range. It must be before `line`, in the same hunk. |
| `start_side` | Only for a range. The side of `start_line`. Use the same value as `side`.                  |
| `body`       | The text of the comment, in Markdown.                                                      |

- Use one line when one line shows the problem. Use a range only when the problem needs several lines to be seen, and keep it short (about ten lines at most).
- Take the line numbers from the file that you read at the head commit, and check them against the diff, as [post-review.md](post-review.md) says. Never guess a line.
- Comment on a deleted line (`LEFT`) only when the finding is about what was removed, for example a removed check.

## Body

- The first sentence says what is wrong, plainly and directly.
- The next sentence gives the condition and the effect: the input or the situation that triggers it, and what goes wrong. For a security finding, name the input that an attacker controls, the control that is missing, and what the attacker gains.
- Say how to fix it in words, if the fix is not obvious. A short code snippet in a fenced block is fine. Do not use a `suggestion` block.
- One problem for each comment. Do not stack a second finding on the first.
- Put identifiers, paths, and values in backticks. Do not write line numbers in the text, because they move when the code changes.
- Matter-of-fact tone. No flattery, no thanks, no filler, no emoji, no bold labels, and no "Consider" or "It would be better to".
- Do not state a severity as a label. If the severity depends on a condition, say the condition.
- Write so that the reader understands the point without reading closely and without opening another file. If the comment depends on code outside the anchored lines, name that code and its file.
- If you could not verify a point, say "I'm not sure about X", and say what would settle it.
- Do not claim that something is missing everywhere unless you say where you looked.

### Examples

Good:

```text
`attempt` is incremented after the `break`, so a call that succeeds on the second try still reports `0` retries. Move the increment above the `break`.
```

```text
`filename` comes from the request and is joined to `uploadDir` without a check, so `../` in the name writes outside the upload directory. Resolve the path and check that it stays under `uploadDir`.
```

```text
The `catch` swallows the error and returns an empty list, so a failed lookup looks the same as "no results" to the caller. I'm not sure whether `search()` relies on that.
```

Bad, and why:

| Comment                                   | Problem                                              |
| ----------------------------------------- | ---------------------------------------------------- |
| "Great use of the builder pattern!"       | Flattery. It tells the author nothing.               |
| "This could be a security risk."          | No input, no missing control, no impact.             |
| "Consider extracting this into a helper." | A style preference. The project does not require it. |
| "Fix the null check and rename `x`."      | Two problems in one comment.                         |
| "**HIGH:** SQL injection"                 | A severity label, and no explanation.                |

## Findings that cannot be anchored

A finding whose line is not in the diff cannot take an inline comment. This happens when the fix belongs in a file that the pull request does not change, or when a change is missing. Do not put it on an unrelated line.

Keep these in a separate list. In a normal review, put them in the body of the pending review, as a bulleted list with no introduction and no summary of the review:

```text
- `config/app.yaml`: the new `timeout` setting has no default, so existing deployments fail at start-up.
- `docs/api.md`: the new `status` field is not documented.
```

Tell the user that the body is there, so that they can edit it or clear it before they publish. If there are no such findings, leave the body empty.

## Report in chat

### Normal review

```text
Pending review created for #42. It is visible only to you until you publish it:
https://github.com/<OWNER>/<REPO>/pull/42#pullrequestreview-<ID>

5 comments:
- src/api.ts:42  high    The upload path is built from `filename` without a check.
- src/api.ts:88  medium  The `catch` swallows the error and returns an empty list.
- ...

Not anchored (in the review body): 1
Pre-existing security issues (not commented): 1
- src/auth.ts:17  medium  Session tokens are compared with `==`.
Skipped: 3 lockfiles, 2 generated files, 1 rename.

Read each comment before you publish. It appears under your name.
```

Leave out a line that has nothing to report. If there are no findings, say "No issues found in the changed lines" and list what was skipped. Do not create a review.

If the review is partial, say so first, and list the files that were not reviewed.

### Self-review

Post nothing. Print each comment in full, ordered by severity:

````text
src/api.ts:42  (high)
```ts
40  const dir = config.uploadDir;
41  // ...
42  const target = path.join(dir, filename);
```
`filename` comes from the request and is joined to `uploadDir` without a check, so `../` in the name writes outside the upload directory. Resolve the path and check that it stays under `uploadDir`.
````

Show a few lines of the code around the anchor, with line numbers. Then list the findings that cannot be anchored and the pre-existing security issues, in the same way as in a normal review. Say that nothing was posted because the pull request is the user's own.
