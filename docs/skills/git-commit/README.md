# git-commit

`git-commit` makes Git commits that follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification, for example `fix(auth): handle expired sessions`.

## Use it when

- You want Pi to commit your changes.
- You want to split a set of changes into several commits.

## What it does

- Reads the diff to decide the type, the scope, and the summary.
- Stages the files that belong together.
- Writes the commit message, including any breaking-change marker, and runs `git commit`.
- Checks that the commit is correct afterwards.
- Handles commits made while a merge or rebase is in progress.

## Requirements

Git. The `--resolved` option of `git add` needs Git 2.56 or later. The skill has a fallback for older versions.

## Not for

Writing a commit message without committing, pushing, opening a pull request, rebasing, or changing history.

## More detail

See the [SKILL.md](../../../skills/git-commit/SKILL.md) file.
