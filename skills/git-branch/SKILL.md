---
name: git-branch
description: 'Use this skill when the user wants to create a Git branch, name a branch, check whether a branch name is valid, or rename the current branch. Also use it when the user types "/git-branch". The skill picks a type and a description, builds a name that follows the Conventional Branch specification, and creates the branch from the right base. Do not use it to list, delete, merge, rebase, or push branches.'
license: MIT
compatibility: 'Requires Git 2.23 or later, for `git switch`.'
allowed-tools: shell(git:*)
metadata:
  author: Luke Hackett
  version: "1.0.0"
---

# Git Branch with Conventional Branch

Make Git branches that follow the [Conventional Branch](https://conventionalbranch.org) specification. Get the type and the description from the work that the user describes.

## Branch Name Format

```text
<type>/<description>
```

`main`, `master`, and `develop` are trunk branches. They do not use a prefix. Never create a new branch with one of these names. Branch off them instead.

## Types

| Type       | Alias   | Use it for                                                     | Typical commit types                                                |
| ---------- | ------- | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| `feature/` | `feat/` | New features or enhancements                                   | `feat`                                                              |
| `bugfix/`  | `fix/`  | Bug fixes that are not urgent                                  | `fix`                                                               |
| `hotfix/`  | none    | Urgent fixes for production                                    | `fix`                                                               |
| `release/` | none    | Release preparation. Dots are allowed: `release/v1.2.0`        | `chore`                                                             |
| `chore/`   | none    | Non-code tasks and maintenance, for example dependencies, docs | `chore`, `docs`, `test`, `build`, `ci`, `refactor`, `perf`, `style` |

Only these types and their aliases are valid under the specification. The specification has no type for `refactor`, `perf`, or `style` work, so use `chore/` for it. Do not invent other prefixes such as `docs/`, `refactor/`, or `test/`.

A team can add types as a documented extension, for example `dependabot/` for the branches that Dependabot opens. The team must list each extra type in its validator, such as `allow_branch_types` in commit-check. If the repository does this, use its list.

## Naming Rules

- Use lowercase letters (`a-z`), digits (`0-9`), hyphens (`-`), and dots (`.`) only. Do not use uppercase letters, underscores, spaces, or other special characters.
- Do not use a second `/` in the description. `feature/auth/login` is not valid.
- Dots are allowed anywhere in the description. They are usually for version numbers, for example `release/v1.2.0` or `chore/upgrade-node-v20.11`.
- Do not put two hyphens or two dots next to each other. Do not put a hyphen next to a dot (`-.` or `.-`).
- Do not start or end the description with a hyphen or a dot.
- Write ticket numbers in lowercase. `PROJ-123` becomes `proj-123`.

This regular expression matches every valid prefixed name. It is derived from the grammar of the specification:

```text
^(feature|feat|bugfix|fix|hotfix|release|chore)/[a-z0-9]+(\.[a-z0-9]+)*(-[a-z0-9]+(\.[a-z0-9]+)*)*$
```

## Description Guidelines

- Use kebab-case with 2 to 5 words. Keep the whole name to about 50 characters.
- Say what the branch does. Do not repeat the type: use `feature/add-oauth-login`, not `feature/feature-oauth-login`.
- Put the ticket number first if there is one, for example `feature/issue-123-add-oauth` or `bugfix/proj-456-fix-timeout`. Write a GitHub issue `#123` as `issue-123`.
- Good: `add-oauth-login`, `fix-header-overflow`, `update-ci-config`
- Bad: `fix-bug`, `new-feature`, `changes`

## Examples

Valid names:

```text
main
develop
feature/add-login-page
feat/add-login-page
bugfix/fix-header-bug
fix/header-bug
hotfix/security-patch
release/v1.2.0
chore/update-dependencies
chore/upgrade-node-v20.11
feature/issue-123-new-login
feature/proj-123-add-login
```

Invalid names:

| Branch               | Problem                         |
| -------------------- | ------------------------------- |
| `Feature/Add-Login`  | Uppercase letters               |
| `feature/new--login` | Two hyphens in a row            |
| `feature/-new-login` | Leading hyphen                  |
| `feature/new-login-` | Trailing hyphen                 |
| `release/v1.-2.0`    | Hyphen next to a dot            |
| `release/v1.2.0.`    | Trailing dot                    |
| `fix/header bug`     | Space                           |
| `fix/header_bug`     | Underscore                      |
| `feature/auth/login` | Second `/` in the description   |
| `feature/`           | Empty description               |
| `unknown/some-task`  | Unknown type                    |

## Workflow

### 1. Read the repository rules

Look for branch rules before you pick a name:

- A branch-name check in the repository, for example commit-check (`allow_branch_types`), a pre-commit hook, or a CI job.
- `CONTRIBUTING.md`.
- The names that the team uses: `git branch -r`.

If a repository rule is different from this skill, use the repository rule.

### 2. Check the current state

```bash
git branch --show-current
git status --porcelain
```

- If the current branch is not a trunk branch, ask the user whether the new branch starts from it or from the trunk. Use the trunk if the user does not say.
- Git carries uncommitted changes to the new branch. If Git refuses because of a conflict, tell the user. Do not stash, reset, or discard the changes unless the user tells you to.

### 3. Pick the type and the description

Choose the type from the work that the user describes, with the table in the Types section. Ask the user only if the type or the purpose is unclear. If it stays unclear, use `feature` and say so when you confirm.

If the user mentions a ticket or an issue number, include it in the description.

### 4. Build and check the name

Fix the name if it breaks a naming rule:

- Make every letter lowercase.
- Replace spaces, underscores, and slashes in the description with hyphens.
- Remove other special characters. Replace accented letters with their plain letters.
- Collapse repeated hyphens and repeated dots.
- Replace `-.` and `.-` with `-`.
- Remove leading and trailing hyphens and dots.

Check the name against the regular expression in the Naming Rules section. Then check that Git accepts it:

```bash
git check-ref-format --branch <name>
```

Then check that the name is free. Run each command alone:

```bash
git show-ref --verify --quiet refs/heads/<name>
git ls-remote --exit-code --heads origin <name>
```

The first command exits with status 0 if the local branch exists. The second exits with status 0 if the remote branch exists, and with status 2 if it does not. Skip the second command if the repository has no remote, or if the remote is not reachable. If either branch exists, choose a different name with the user. Do not reuse or reset an existing branch.

### 5. Choose the base

Find the default branch of the remote:

```bash
git rev-parse --abbrev-ref origin/HEAD
```

The command prints a name such as `origin/main`. Remove the `origin/` part. If the command fails, check for each trunk branch, one command at a time, in the order `main`, `master`, `develop`:

```bash
git show-ref --verify --quiet refs/heads/main
git show-ref --verify --quiet refs/heads/master
git show-ref --verify --quiet refs/heads/develop
```

Use the first one that exists. If the repository also has a `develop` branch, do not guess which base the team uses. Ask the user. Suggest `develop` for `feature`, `bugfix`, `chore`, and `release` branches, and the default branch for `hotfix` branches.

If the user asks to branch from the current branch, use the current branch as the base.

### 6. Create the branch

Fetch the base, and create the branch from the remote copy. This does not change the local base branch:

```bash
git fetch origin <base>
git switch -c <name> --no-track origin/<base>
```

`--no-track` keeps the new branch from tracking the base branch. The user sets the upstream when they push.

If the repository has no remote, or the user chose the current branch as the base, create the branch from the local copy:

```bash
git switch -c <name> <base>
```

If the fetch fails, tell the user. Ask if they want to use the local copy of the base instead.

### 7. Confirm

```bash
git branch --show-current
```

Tell the user:

- The name of the new branch, and the base that it starts from.
- That they are now on the new branch.
- That `git push -u origin <name>` publishes it when they are ready. Do not push it yourself.

## Check or Rename an Existing Branch

Use this when the user asks whether a branch name is valid, or asks to rename a branch.

1. Read the name: `git branch --show-current`, or the name that the user gives.
2. Check it against the Naming Rules. If it is valid, say so.
3. If it is not valid, say which rule it breaks and suggest a valid name. Build the suggestion with steps 3 and 4 of the workflow.
4. Rename only if the user asks:

```bash
git branch -m <new-name>
```

If the branch has an upstream, or `git ls-remote --exit-code --heads origin <old-name>` finds it, tell the user that the remote branch keeps the old name. Do not push the new name or delete the old remote branch unless the user tells you to.

## Safety Rules

- Do not change the Git configuration.
- Do not delete, reset, or force-update branches.
- Do not stash or discard the uncommitted changes of the user without asking.
- Do not push unless the user tells you to.

## Validation

[commit-check](https://github.com/commit-check/commit-check) validates branch names against the specification. Run `commit-check --branch`, use its `check-branch` pre-commit hook, or use [commit-check-action](https://github.com/commit-check/commit-check-action) in GitHub Actions. The [enforcement guide](https://conventionalbranch.org/enforce/) has the configuration for GitHub rulesets, GitLab, Bitbucket, and Git hooks.
