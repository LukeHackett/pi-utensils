# dependabot-config

`dependabot-config` helps Pi create, review, and change a GitHub Dependabot configuration (`.github/dependabot.yml`).

## Use it when

- You want to set up Dependabot version updates for a repository.
- You want to change ecosystems, directories, schedules, grouping, cooldown, ignore rules, private registries, or security update settings.
- You want to know how to use `@dependabot` comment commands on a pull request.

## What it does

- Reads the existing configuration.
- Detects the ecosystems in the repository and maps them to directories.
- Writes each `updates` entry, then validates the file.
- Includes a reference for every `dependabot.yml` option, example configurations, and the pull request comment commands.

## Not for

Renovate, other CI or workflow configuration, or merging, approving, or triaging pull requests.

## More detail

See the [SKILL.md](../../../skills/dependabot-config/SKILL.md) file.
