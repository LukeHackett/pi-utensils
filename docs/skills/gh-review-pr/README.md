# gh-review-pr

`gh-review-pr` reviews a GitHub pull request and leaves the findings as inline comments, each on the line of code it is about.

## Use it when

You want a review of a pull request. Give it a pull request number or link, for example `/gh-review-pr 42`, or let it use the open pull request of the current branch.

## What it does

- Reads the diff, and each changed file in full, at the head commit. It does not check out or run the code.
- Looks for bugs, security problems, poor fit with the code base, and obvious performance problems, in the changed lines only. It drops anything it is not sure about, and anything that repeats an existing comment.
- Skips lockfiles, generated code, binaries, and pure renames, and limits the number of comments to the size of the change.
- Creates one **pending** review with the comments, and prints a link to it. A pending review is visible only to you. Open it to edit or cut comments, then publish it as a comment, an approval, or a request for changes. A bundled script checks that every comment is on a line the diff shows before anything is sent.
- Puts findings that are not on a changed line in the body of the pending review, instead of attaching them to an unrelated line.
- Offers the [security-review](../security-review/README.md) skill when the change touches a sensitive area, such as authentication, queries, or CI workflows. Security problems that the pull request introduces become comments. Problems that were already there are listed in chat and are not commented on.
- On a pull request that you wrote, posts nothing to GitHub. It returns the comments in chat, so that you can fix the code first.

It never submits a review, approves, or requests changes.

## Requirements

The GitHub CLI signed in with `gh auth login`, plus `bash`, `jq`, and `awk`. The repository does not need to be checked out.

## Not for

Reviewing local changes or a branch, triaging the comments on a pull request (use [gh-triage-pr-comments](../gh-triage-pr-comments/README.md)), raising or merging a pull request, or a full security audit.

## More detail

See the [SKILL.md](../../../skills/gh-review-pr/SKILL.md) file.
