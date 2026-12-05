---
name: dependabot-config
description: 'Use this skill when the user wants to create, review, or change a GitHub Dependabot configuration (`.github/dependabot.yml`), including ecosystems, directories, schedules, grouping, cooldown, ignore rules, private registries, and security update settings. Also use it when the user asks how to use `@dependabot` comment commands on a pull request. Do not use it for Renovate, for other CI or workflow configuration, or to merge, approve, or triage pull requests.'
license: MIT
metadata:
  author: Luke Hackett
  version: "1.0.0"
---

# Dependabot Configuration

Dependabot has three parts:

- **Alerts** notify you of vulnerable dependencies. They are configured in the repository or organization Settings, not in `dependabot.yml`.
- **Security updates** open pull requests that fix vulnerable dependencies.
- **Version updates** open pull requests that keep dependencies current. They need a `dependabot.yml` file.

The file lives at `.github/dependabot.yml` or `.github/dependabot.yaml` on the default branch.

This skill covers `dependabot.yml`. Option details are in `references/dependabot-yml-reference.md`. Read it before you use an option you are not sure about, because several options only work for some ecosystems.

## Workflow

### 1. Read the existing configuration

Check whether `.github/dependabot.yml` or `.github/dependabot.yaml` exists. If it does, read it and change it in place. Keep its conventions for labels, commit prefixes and schedules unless the user asks otherwise.

### 2. Detect the ecosystems

Find the manifest or lock file for each package manager in the repository. Dependabot needs one for every ecosystem you configure. The YAML values are listed in `references/dependabot-yml-reference.md`. Points that are easy to get wrong:

- npm, pnpm and yarn all use `npm`.
- pip, pip-compile, pipenv and poetry all use `pip`. uv has its own value, `uv`.
- Bun is supported through the text `bun.lock` file, not the legacy binary `bun.lockb`.
- Helm charts use `helm`, Hex uses `mix`, and Git submodules use `gitsubmodule`.
- Terraform and OpenTofu are separate values.
- Workflow files and `action.yml` are covered by `github-actions`.

### 3. Map the directories

Use `directory` for one location and `directories` for several. Only `directories` supports globs.

```yaml
directories:
  - "/"
  - "/apps/*"
  - "/packages/*"
```

- For GitHub Actions and dev containers, use `/`.
- When one ecosystem needs more than one `updates` block, the directories in the blocks must not overlap.
- A directory with its own lockfile that is outside the workspace needs its own `updates` entry.

### 4. Write each `updates` entry

The minimum for every entry:

```yaml
- package-ecosystem: "npm"
  directory: "/"
  schedule:
    interval: "weekly"
```

Then add options only where the repository needs them.

| Need                                                           | Option                                    |
| -------------------------------------------------------------- | ----------------------------------------- |
| Fewer pull requests                                            | `groups` (see below)                      |
| One pull request for one dependency across several directories | `groups` with `group-by: dependency-name` |
| One pull request across different ecosystems                   | `multi-ecosystem-groups`                  |
| Wait before adopting new releases                              | `cooldown`                                |
| Skip a dependency or version                                   | `ignore`                                  |
| Limit to chosen dependencies                                   | `allow`                                   |
| Stop version update pull requests for one ecosystem            | `open-pull-requests-limit: 0`             |
| Consistent commit messages and labels                          | `commit-message`, `labels`                |
| Private packages                                               | `registries`                              |

**Grouping.** A dependency goes into the first group it matches. Dependencies that match no group keep individual pull requests. `groups.dependency-type` only works for `bundler`, `composer`, `mix`, `maven`, `npm` and `pip`. Grouped security updates use `applies-to: security-updates`.

```yaml
groups:
  dev-dependencies:
    dependency-type: "development"
    update-types: ["minor", "patch"]
  production-dependencies:
    dependency-type: "production"
    update-types: ["minor", "patch"]
```

**Schedule.** Use `daily`, `weekly`, `monthly` or `cron`. Use a standard five-field cron expression for any other cadence, such as every third month. `daily` runs on weekdays only. Without `time`, Dependabot picks a random time.

**Cooldown.** Dependabot waits 3 days after a release before it proposes a version update, even when you set no `cooldown`. Security updates are never delayed. Set `cooldown` only to change that.

**Security updates.** Enable them in the repository Settings, under Security and quality, Advanced Security. `open-pull-requests-limit: 0` stops version update pull requests for an ecosystem. It does not affect security updates, which have their own fixed limit of 10. Options under a `target-branch` entry do not apply to security updates, because they always use the default branch.

**Auto-triage rules.** These dismiss or snooze alerts and are configured in repository Settings, not in `dependabot.yml`. GitHub presets include one that dismisses low-impact alerts for npm development dependencies. Custom rules are limited to public repositories and organization repositories with GitHub Code Security.

**Registries.** Store credentials as Dependabot secrets and reference them as `${{secrets.NAME}}`. Never put a credential in the file.

### 5. Validate

Before you finish, check the file against this list:

- It starts with `version: 2` and has an `updates` list.
- Every entry has `package-ecosystem`, `directory` or `directories`, and `schedule.interval`.
- No two entries cover the same ecosystem, target branch and directory.
- Every option is supported by that ecosystem. Check the reference for `groups.dependency-type`, `prefix-development`, `versioning-strategy`, `vendor` and `insecure-external-code-execution`.
- Every entry that uses `multi-ecosystem-group` also sets `patterns`.
- A `directory` value does not use a glob.
- Hyphens in `pull-request-branch-name.separator` are quoted (`"-"`).
- Registry credentials use `${{secrets.NAME}}`.

Tell the user that Dependabot only reads the file on the default branch. After it is merged, the repository's Dependabot tab (Insights, Dependency graph, Dependabot) shows which ecosystems are monitored and when Dependabot last checked.

## PR comment commands

Users manage Dependabot pull requests with `@dependabot` comments: `rebase`, `recreate`, the `ignore this ...` family, and `show DEPENDENCY_NAME ignore conditions`. Grouped pull requests also support `ignore DEPENDENCY_NAME` and `unignore`. For the full list, see `references/pr-commands.md`.

Comment-based ignores are stored centrally and are not visible in the repository. When more than one person works in the repository, recommend an `ignore` entry in `dependabot.yml` instead.

## References

- `references/dependabot-yml-reference.md`: every option, with ecosystem support and defaults.
- `references/pr-commands.md`: the `@dependabot` comment commands.
- `references/example-configs.md`: example configurations.
