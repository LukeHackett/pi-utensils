# git-rebase

`git-rebase` rebases the current branch onto the latest default branch of its remote, so a feature branch is up to date before review.

## Use it when

- You want to update a feature branch with `main` or `master`.
- You want to sync a branch before asking for review.

## What it does

- Finds the default branch of the remote, rather than guessing its name.
- Fetches it and shows what the rebase will do.
- Rebases the branch, and guides you through any conflicts.
- Offers to run the project's checks afterwards.
- Warns you first that a rebase rewrites the branch's commits and gives them new hashes.

## Requirements

Git 2.22 or later.

## Not for

Interactive rebases, squashing or rewording commits, rebasing onto any other branch, merging, or pushing.

## More detail

See the [SKILL.md](../../../skills/git-rebase/SKILL.md) file.
