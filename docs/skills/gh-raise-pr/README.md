# gh-raise-pr

`gh-raise-pr` opens a GitHub pull request from the current branch into the default branch.

## Use it when

- You want to raise, open, or submit a pull request for the current branch.
- You want to refresh the description of a pull request that is already open.

## What it does

- Finds the default branch and pushes the branch if needed.
- Writes a Conventional Commits title and a description, using only the commits and the diff.
- Fills in the repository's pull request template, or a bundled default if there is none.
- Adds a note that an AI agent raised the pull request on your instruction.
- Opens the pull request in your browser so you can review it before you submit.
- Leaves the checklist boxes that only you can confirm, such as "tests pass", unticked and tells you which they are.

If a pull request is already open, it asks whether to update the description instead.

## Requirements

Git and the GitHub CLI, signed in with `gh auth login`.

## Not for

Committing, rebasing, reviewing or merging a pull request, or addressing review comments.

## More detail

See the [SKILL.md](../../../skills/gh-raise-pr/SKILL.md) file.
