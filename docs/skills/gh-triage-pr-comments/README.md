# gh-triage-pr-comments

`gh-triage-pr-comments` reads the review feedback on a pull request and proposes what to do about each comment.

## Use it when

You want to decide which review comments to accept or reject, or plan the fixes for them. Give it a pull request number, for example `/gh-triage-pr-comments 42`, or let it use the open pull request of the current branch.

## What it does

- Fetches the unresolved review threads and the review summaries.
- Proposes a decision for each item: accept, reject, accept with an alternative fix, or your own idea.
- Lets you amend the plan.
- Implements the plan only when you ask, and leaves the changes uncommitted.
- Posts replies for rejected items, and offers to resolve fixed threads after you push. Each step that writes to GitHub waits for your confirmation.

## Requirements

Git, the GitHub CLI signed in with `gh auth login`, and `jq`. The repository must be checked out locally.

## Not for

Raising, approving, or merging a pull request, or committing and pushing.

## More detail

See the [SKILL.md](../../../skills/gh-triage-pr-comments/SKILL.md) file.
