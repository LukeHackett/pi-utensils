# git-branch

`git-branch` creates a Git branch whose name follows the [Conventional Branch](https://conventionalbranch.org) specification, for example `feat/add-login-page`.

## Use it when

- You want to create a branch for a piece of work.
- You want to check that a branch name is valid, or rename the current branch.

## What it does

- Picks a branch type and a short description from the work you describe.
- Builds a name that follows the naming rules, and checks it.
- Creates the branch from the right base.
- Reads the repository's own branch rules first, if it has any.

## Requirements

Git 2.23 or later.

## Not for

Listing, deleting, merging, rebasing, or pushing branches.

## More detail

See the [SKILL.md](../../../skills/git-branch/SKILL.md) file.
