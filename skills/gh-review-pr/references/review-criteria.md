# Review criteria

What to look for in the changed lines, and the tests that a finding must pass before it becomes a comment.

## What to look for

### Bugs

This is the main focus.

- Logic errors, off-by-one mistakes, and wrong conditions.
- Missing guards, wrong branches, and code that cannot be reached.
- Edge cases: null, empty, or undefined input, error conditions, and race conditions.
- Error handling that swallows a failure, throws when it should not, or returns an error type that no caller handles.
- A changed signature, return value, or behaviour whose callers were not updated. Check the callers that you can reach in one hop.
- Tests that do not test what their name says, or that cannot fail.

### Security

Treat it as a first-class concern. Assume that changed code can be reached by untrusted users unless you can see that it cannot.

- Injection (SQL, command, template, header), cross-site scripting, request forgery, server-side request forgery, open redirects, and path traversal.
- Missing or wrong authentication or authorisation, and checks that happen only in the user interface or in the caller, and not at the real boundary.
- Secrets and tokens in code, in logs, in error messages, or in configuration that is committed.
- Unsafe file access, unsafe deserialisation, and weak or home-made cryptography.
- Insecure defaults, a wider access scope than intended, and data from one tenant or user that can reach another.
- CI workflow changes that run untrusted input or widen the permissions of a token.

Name a real path: the input that an attacker controls, the control that is missing, and what the attacker gains. "This could be a security risk" is not a finding.

### Structure

- Does the change follow the patterns and the conventions of the code around it and of the convention files?
- Is there an existing helper or abstraction that it should use and does not?
- Nesting that early returns or a small extraction would clearly flatten.

Do not flag style that the project does not require. Check that the code breaks the convention, and not only your taste. A `let` is fine if the alternative is harder to read.

### Performance

Only when it is plainly a problem: a query inside a loop, quadratic work on unbounded data, or blocking work on a hot path.

## Before you flag

A finding becomes a comment only if it passes all of these tests.

1. **It is in the change.** The line was added or changed in this pull request, or the change makes untouched code wrong (a caller that now breaks). Pre-existing problems are not findings.
2. **You are sure.** Read the whole function and the code that it calls, one hop out, before you call something a bug. If you cannot settle it from what you may read, drop it or write "I'm not sure about X".
3. **It is real.** Describe the actual case in which it breaks. Do not invent hypothetical problems.
4. **It is not a duplicate.** It does not repeat an existing comment, resolved or not, human or bot.
5. **It is visible at the line.** The reader can see the problem by looking at the anchored lines and the code next to them. If the reader needs to trace calls across many files to see it, drop the finding.
6. **Claims of absence say where you looked.** "Nothing validates X" is only true if you name where you looked. If you did not look everywhere, do not claim it.

Group the same defect in three or more places into one comment on the clearest place, and name the count. Two instances stay two comments.

Style, naming, and formatting that the project does not require are not findings.

## Severity

Give each finding one severity. It orders the output and is shown to the user in the chat list. It is not written in the comment as a label.

| Severity | Meaning                                                                                   |
| -------- | ----------------------------------------------------------------------------------------- |
| High     | Data loss or corruption, a security hole, or a crash on a path that users reach normally. |
| Medium   | A wrong result or failure in a real but narrower case.                                    |
| Low      | A small defect, a poor fit with the code base, or a problem that is unlikely to occur.    |

Do not overstate. If the severity depends on a condition, say the condition in the comment.

## Security findings and their cause

Sort every security finding by cause with this test: **would the problem exist if the pull request were reverted?**

- **No: the pull request introduces it.** The vulnerable code is on a changed line, or the change makes existing code reachable or unsafe. Write it as a comment.
- **Yes: it was already there.** Do not write a comment, and do not ask the user to fix it in this pull request. List it in the chat report as pre-existing, with the file, the line, the severity, and one sentence on the problem. The user can raise it separately.
- **Unclear.** Treat it as pre-existing and say why in the report.

### Sensitive areas

Offer the `security-review` skill when the diff touches any of these:

- Authentication, authorisation, sessions, or tokens.
- Cryptography, hashing, or random number generation.
- Input parsing, deserialisation, or file uploads.
- Database queries or query builders.
- Shell or process calls, or the construction of URLs and file paths from input.
- Dependency manifests, or CI workflow and deployment files.

The offer is one sentence in the chat, made before the review is posted. If the user accepts, run `security-review` on the pull request, sort each of its findings with the cause test above, and add the findings that the pull request introduces to the draft comments. Keep to the comment budget, and keep to the comment format. If a finding is on a line that is not in the diff, treat it as a finding that cannot be anchored.
