# gh-resolve-issue

`gh-resolve-issue` takes a GitHub issue from the report to an implemented fix, with you approving the plan before any work starts.

## Use it when

You want to resolve, fix, or plan the work for a GitHub issue. Give it the issue number or URL, for example `/gh-resolve-issue 42`.

## What it does

- Reads the issue.
- Runs short investigations ("spikes") first if the fix is not obvious.
- Presents a plan, and lets you accept, reject, or alter it. It does not start until you agree.
- Implements the plan with one commit for each step, using the [git-commit](../git-commit/README.md) skill.
- Offers to raise a pull request that closes the issue.

## Requirements

Git 2.5 or later, the GitHub CLI signed in with `gh auth login`, and `jq`.

## Not for

Triaging pull request comments, raising a pull request on its own, merging, or closing the issue directly.

## More detail

See the [SKILL.md](../../../skills/gh-resolve-issue/SKILL.md) file.
