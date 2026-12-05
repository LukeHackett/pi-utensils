# Dependabot YAML Options Reference

Reference for the options in `.github/dependabot.yml`. It follows the [Dependabot options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference). When an option is not covered here, read that page.

## File Structure

```yaml
version: 2 # Required, always 2

registries: # Optional: private registry access
  REGISTRY_NAME:
    type: "..."
    url: "..."

multi-ecosystem-groups: # Optional: cross-ecosystem grouping
  GROUP_NAME:
    schedule:
      interval: "..."

updates: # Required: one entry per package manager
  - package-ecosystem: "..." # Required
    directory: "/" # Required (or directories)
    schedule: # Required
      interval: "..."
```

## Required Keys

### `version`

Always `2`. The file must start with `version: 2`.

### `package-ecosystem`

Define one entry for each package manager. The repository must contain a manifest or lock file for it.

| Package manager                  | YAML value       |
| -------------------------------- | ---------------- |
| APM                              | `apm`            |
| Bazel                            | `bazel`          |
| Bun                              | `bun`            |
| Bundler                          | `bundler`        |
| Cargo                            | `cargo`          |
| Composer                         | `composer`       |
| Conda                            | `conda`          |
| Deno                             | `deno`           |
| Dev containers                   | `devcontainers`  |
| Docker                           | `docker`         |
| Docker Compose                   | `docker-compose` |
| .NET SDK                         | `dotnet-sdk`     |
| elm-package                      | `elm`            |
| Git submodule                    | `gitsubmodule`   |
| GitHub Actions                   | `github-actions` |
| Go modules                       | `gomod`          |
| Gradle                           | `gradle`         |
| Helm charts                      | `helm`           |
| Hex                              | `mix`            |
| Julia                            | `julia`          |
| Maven                            | `maven`          |
| Nix flakes                       | `nix`            |
| npm, pnpm, yarn                  | `npm`            |
| NuGet                            | `nuget`          |
| OpenTofu                         | `opentofu`       |
| pip, pip-compile, pipenv, poetry | `pip`            |
| pre-commit                       | `pre-commit`     |
| pub                              | `pub`            |
| Rust toolchain                   | `rust-toolchain` |
| sbt                              | `sbt`            |
| Swift                            | `swift`          |
| Terraform                        | `terraform`      |
| uv                               | `uv`             |
| vcpkg                            | `vcpkg`          |

Bun support covers the text `bun.lock` file, not the legacy binary `bun.lockb`.

### `directory` / `directories`

Location of the manifests, relative to the repository root.

- `directory` is a single path. It does not support globs.
- `directories` is a list of paths. It supports globbing and `*`.
- When one ecosystem and target branch needs more than one `updates` block, the directories in the blocks must not overlap.
- For GitHub Actions, use `/`. Dependabot searches `.github/workflows` and the root `action.yml` or `action.yaml`.
- For dev containers, use `/`.

```yaml
directories:
  - "/"
  - "/apps/*"
  - "/packages/*"
```

### `schedule`

| Parameter  | Values                               | Notes                                                                                    |
| ---------- | ------------------------------------ | ---------------------------------------------------------------------------------------- |
| `interval` | `daily`, `weekly`, `monthly`, `cron` | Required.                                                                                |
| `day`      | `monday` to `sunday`                 | For `weekly`. The default is Monday.                                                     |
| `time`     | `hh:mm`                              | Interpreted as UTC unless `timezone` is set.                                             |
| `timezone` | IANA time zone name                  | For example `Europe/London`. The default is `UTC`.                                       |
| `cronjob`  | Five-field cron expression           | Required when `interval` is `cron`. Set the zone with `timezone`, not in the expression. |

- `daily` runs Monday to Friday. `monthly` runs on the first day of each month.
- If you set no `time`, Dependabot picks a random time for the whole file.
- Use `cron` for any other cadence, such as quarterly.

```yaml
schedule:
  interval: "weekly"
  day: "tuesday"
  time: "09:00"
  timezone: "Europe/London"
```

```yaml
schedule:
  interval: "cron"
  cronjob: "0 9 1 */3 *" # 09:00 on the first day of every third month
  timezone: "Europe/London"
```

## Grouping Options

### `groups`

Combine updates into fewer pull requests.

| Parameter          | Purpose                                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `IDENTIFIER`       | Group name, used in branch names and PR titles. Must start and end with a letter. May contain letters, pipes, underscores and hyphens. |
| `applies-to`       | `version-updates` (default) or `security-updates`.                                                                                     |
| `dependency-type`  | `development` or `production`. Supported by `bundler`, `composer`, `mix`, `maven`, `npm` and `pip`.                                    |
| `patterns`         | Dependency names to include. `*` is a wildcard.                                                                                        |
| `exclude-patterns` | Dependency names to exclude. A match here wins over `patterns`.                                                                        |
| `update-types`     | `major`, `minor`, `patch`. The default is all levels.                                                                                  |
| `group-by`         | `dependency-name`. Groups one dependency across several directories.                                                                   |

Behavior:

- A dependency that matches more than one group goes into the first group it matches.
- Dependencies that match no group get individual pull requests.
- `group-by: dependency-name` needs multiple directories, one ecosystem for all of them, and applies to version updates only. If directories have incompatible version constraints for a dependency, Dependabot opens separate pull requests.

```yaml
groups:
  dev-deps:
    dependency-type: "development"
    update-types: ["minor", "patch"]
  angular:
    patterns: ["@angular*"]
    exclude-patterns: ["@angular/cdk"]
  monorepo:
    group-by: dependency-name
  security-patches:
    applies-to: security-updates
    patterns: ["*"]
```

### `multi-ecosystem-groups` (top-level)

Combine updates from different ecosystems into one pull request. Each group has its own schedule.

```yaml
multi-ecosystem-groups:
  infrastructure:
    schedule:
      interval: "weekly"
    labels: ["infrastructure", "dependencies"]
    assignees: ["octocat"]

updates:
  - package-ecosystem: "docker"
    directory: "/"
    patterns: ["nginx", "redis"]
    multi-ecosystem-group: "infrastructure"
```

Each ecosystem entry in the group needs `patterns` (use `["*"]` for everything) and the same `multi-ecosystem-group` name.

## Filtering Options

### `allow` and `ignore`

Dependabot first collects the allowed dependencies, then removes the ignored ones. A dependency that matches both is ignored.

`allow` parameters:

| Parameter         | Purpose                                                                          |
| ----------------- | -------------------------------------------------------------------------------- |
| `dependency-name` | Name to match. `*` matches zero or more characters.                              |
| `dependency-type` | `direct`, `indirect`, `all`, `production`, `development`.                        |
| `update-types`    | `version-update:semver-patch`, `-minor`, `-major`. Affects version updates only. |

`indirect` and the indirect part of `all` are supported by `bundler`, `pip`, `composer`, `cargo`, `gomod` and `uv`. `production` and `development` are supported by `bundler`, `composer`, `mix`, `maven`, `npm`, `pip` and `uv`.

`ignore` parameters:

| Parameter         | Purpose                                                          |
| ----------------- | ---------------------------------------------------------------- |
| `dependency-name` | Name to match. `*` matches zero or more characters.              |
| `versions`        | Versions or ranges, written in the package manager's own syntax. |
| `update-types`    | `version-update:semver-patch`, `-minor`, `-major`.               |

Name formats: Gradle and Maven use `groupId:artifactId`. Docker uses the full repository name, such as `base/foo/bar/ruby`.

Range syntax: npm `^1.0.0`, Bundler `~> 2.0`, Docker uses Bundler syntax, NuGet `7.*`, Maven `[1.4,)`.

```yaml
allow:
  - dependency-type: "production"
  - dependency-name: "express"

ignore:
  - dependency-name: "lodash"
  - dependency-name: "@types/node"
    update-types: ["version-update:semver-patch"]
  - dependency-name: "express"
    versions: ["5.x"]
```

### `exclude-paths`

Glob patterns for files and directories that Dependabot skips when it scans for manifests. Patterns are relative to `directory`. Each `updates` entry has its own list.

```yaml
exclude-paths:
  - "vendor/**"
  - "test/fixtures/**"
```

## Pull Request Options

### `labels`

By default every pull request gets `dependencies` plus a label for the ecosystem. When you set `labels`, your labels replace those defaults. SemVer labels (`major`, `minor`, `patch`) still apply if they exist in the repository. Labels that do not exist in the repository are ignored. `labels: []` turns off all labels, including the defaults.

Setting `labels` also affects security update pull requests for that ecosystem, unless `target-branch` is set.

### `assignees`

Individual users. They need write access to the repository. In an organization repository, members with read access are also valid. Security update pull requests get the assignees too, unless `target-branch` is set.

### `milestone`

The numeric ID from the milestone URL, such as `4` for `.../milestone/4`.

### `commit-message`

```yaml
commit-message:
  prefix: "deps"
  prefix-development: "deps-dev"
  include: "scope"
```

- `prefix` is at most 50 characters. Dependabot adds a colon when the value ends with a letter, number, closing parenthesis or closing bracket. End the value with a space to stop that.
- `prefix-development` is supported by `bundler`, `composer`, `mix`, `maven`, `npm`, `pip` and `uv`.
- `include: "scope"` follows the prefix with `deps` or `deps-dev`. It is the only supported value.
- The commit message becomes the PR title. For grouped updates, the group `IDENTIFIER` defines the branch name and PR title.

### `pull-request-branch-name`

The default branch name is `dependabot/PACKAGE-MANAGER/DEPENDENCY`.

| Parameter          | Purpose                                                                                                                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `separator`        | `"-"`, `_` or `/`. Quote the hyphen so YAML does not read it as a list item.                                                                                                       |
| `prefix`           | Replaces `dependabot`. Up to 50 characters.                                                                                                                                        |
| `max-length`       | 20 to 244. The default is 100.                                                                                                                                                     |
| `word-separator`   | Replaces underscores in the name after the prefix.                                                                                                                                 |
| `branch-name-case` | `lowercase` or `uppercase`.                                                                                                                                                        |
| `template`         | Up to 200 characters, built from placeholders such as `{prefix}`, `{package_manager}`, `{directory}`, `{target_branch}`, `{dependency}`, `{version}`, `{group_name}` and `{name}`. |

### `target-branch`

Dependabot checks manifests on this branch and opens version update pull requests against it. Security updates always use the default branch, so the other options in the same entry do not apply to them.

## Rate Limits and Cooldown

### `open-pull-requests-limit`

The default is 5 open version update pull requests. Security update pull requests have a separate fixed limit of 10, which this option does not change. Set `0` to turn off version updates for that ecosystem.

### `cooldown`

A new release is not considered for a version update until its cooldown ends. Cooldown does not apply to security updates.

Dependabot applies a default cooldown of 3 days to version updates, even if you set no `cooldown`.

| Parameter           | Purpose                                                                         |
| ------------------- | ------------------------------------------------------------------------------- |
| `default-days`      | Cooldown for dependencies without a more specific rule. The default is 3.       |
| `semver-major-days` | Cooldown for major updates.                                                     |
| `semver-minor-days` | Cooldown for minor updates.                                                     |
| `semver-patch-days` | Cooldown for patch updates.                                                     |
| `include`           | Dependencies the cooldown applies to. Up to 150 items. `*` is a wildcard.       |
| `exclude`           | Dependencies exempt from the cooldown. Up to 150 items. It wins over `include`. |

The `semver-*-days` options only work for package managers that support SemVer. When one is unset, `default-days` applies. The docs list which package managers support `cooldown`.

```yaml
cooldown:
  default-days: 5
  semver-major-days: 30
  semver-minor-days: 7
  semver-patch-days: 3
  include: ["*"]
  exclude: ["critical-lib"]
```

## Update Behavior

### `versioning-strategy`

Supported by `bundler`, `cargo`, `composer`, `helm`, `mix`, `npm`, `pip`, `pub` and `uv`.

| Value                   | Behavior                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `auto`                  | Default. Applications use `increase`. Libraries use `widen`.                          |
| `increase`              | Raise the minimum version to match the new version.                                   |
| `increase-if-necessary` | Leave the requirement alone if it already allows the new release. Otherwise widen it. |
| `lockfile-only`         | Only update lockfiles. Skip versions that need a manifest change.                     |
| `widen`                 | Widen the range to include the old and new versions.                                  |

With a current constraint of `^1.0.0` and new version `2.0.0`, `increase` gives `^2.0.0`, `increase-if-necessary` gives `^2.0.0` and `widen` gives `>=1.0.0 <3.0.0`.

### `rebase-strategy`

```yaml
rebase-strategy: "disabled"
```

By default Dependabot rebases open pull requests when it detects changes, such as a conflict after a push to the target branch. It stops rebasing a pull request that has been open for 30 days. Disabling it does not stop rebasing of pull requests opened before the change, until they are 30 days old.

Dependabot also stops rebasing once someone pushes extra commits to its branch. Put one of `[dependabot skip]`, `[skip dependabot]`, `[dependabot-skip]` or `[skip-dependabot]` in the commit message to let Dependabot force push over those commits. The strings are accepted in lower or upper case.

### `vendor`

Supported by `bundler` only. Dependabot detects vendored Go modules without this option.

```yaml
vendor: true
```

### `insecure-external-code-execution`

Supported by `bundler`, `mix` and `pip`. The only value is `allow`.

When you give Dependabot access to registries, external code execution is turned off. Version updates can fail without it. Setting `allow` lets Dependabot run code from the manifest, which a compromised package could use to steal credentials or reach the configured registries.

## Private Registries

Define registries at the top level, then reference them in each `updates` entry. A file can define up to 100 registries, and an `updates` entry can reference up to 100.

```yaml
registries:
  npm-private:
    type: npm-registry
    url: https://npm.example.com
    token: ${{secrets.NPM_TOKEN}}

updates:
  - package-ecosystem: "npm"
    directory: "/"
    registries:
      - npm-private
    schedule:
      interval: "weekly"
```

Use `registries: "*"` to give an entry access to every defined registry.

Every registry needs `type` and `url`, plus authentication details.

| `type`                | Authentication                                             |
| --------------------- | ---------------------------------------------------------- |
| `cargo-registry`      | `token`                                                    |
| `composer-repository` | `username` and `password`                                  |
| `docker-registry`     | `username` and `password`                                  |
| `git`                 | `username` and `password`                                  |
| `hex-organization`    | `organization` and `key`                                   |
| `hex-repository`      | `repo` and `auth-key`, optionally `public-key-fingerprint` |
| `maven-repository`    | `username` and `password`                                  |
| `npm-registry`        | `username` and `password`, or `token`                      |
| `nuget-feed`          | `username` and `password`, or `token`                      |
| `pub-registry`        | `token`                                                    |
| `python-index`        | `username` and `password`, or `token`                      |
| `rubygems-server`     | `username` and `password`, or `token`                      |
| `terraform-registry`  | `token`                                                    |

Other options:

- Types that take `username` and `password` can also use OIDC with `tenant-id` and `client-id`. Several providers also support OIDC, as listed in the private registries docs.
- `replaces-base: true` resolves dependencies from `url` instead of the ecosystem's base URL.
- `scope` is for `npm-registry` only. It is an npm scope that starts with `@`, such as `@my-company`. Create one registry entry per scope. Dependabot then generates the `.npmrc` from the registry credentials, which overrides a committed `.npmrc`.

Store credentials as Dependabot secrets (repository or organization Settings, Secrets and variables, Dependabot). Reference them as `${{secrets.NAME}}`. Secret names use only letters, digits and underscores, and cannot start with `GITHUB_` or a number.
