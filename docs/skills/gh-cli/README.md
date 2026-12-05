# gh-cli

`gh-cli` gives Pi the rules for running the [GitHub CLI](https://cli.github.com) (`gh`) correctly, so it uses commands and flags that exist instead of guessing.

## Use it when

Pi needs to run `gh` to work with pull requests, issues, workflow runs, releases, or search, to call the GitHub API with `gh api`, or to check authentication.

## What it does

- Runs `gh` without interactive prompts.
- Targets the right repository explicitly.
- Passes long text through files, so the shell never has to parse it.
- Checks that a flag or a JSON field exists before using it.
- Checks authentication and handles failures, using the exit codes.
- Points to verified commands for each area: the API and JSON output, pull requests, issues, workflow runs, releases, and search.

## Requirements

The GitHub CLI 2.94.0 or later, signed in with `gh auth login` or a `GH_TOKEN` environment variable.

## Not for

Plain `git` commands. The workflow skills [gh-raise-pr](../gh-raise-pr/README.md), [gh-resolve-issue](../gh-resolve-issue/README.md), and [gh-triage-pr-comments](../gh-triage-pr-comments/README.md) handle those tasks.

## More detail

See the [SKILL.md](../../../skills/gh-cli/SKILL.md) file.
