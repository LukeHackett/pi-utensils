# Dependabot PR Comment Commands

Comment `@dependabot <command>` on a Dependabot pull request. Dependabot reacts with a thumbs-up to acknowledge the command and may reply with a comment. Some commands take several minutes when Dependabot is busy. Each pull request lists its available commands under "Dependabot commands and options".

The commands below are the documented set. Merging, closing and reopening are not Dependabot commands, so do those with GitHub's normal pull request controls.

## Commands for individual PRs

| Command                                              | Effect                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@dependabot rebase`                                 | Rebases the pull request.                                                       |
| `@dependabot recreate`                               | Recreates the pull request, overwriting any edits made to it.                   |
| `@dependabot ignore this dependency`                 | Closes the pull request and stops further pull requests for this dependency.    |
| `@dependabot ignore this major version`              | Closes the pull request and stops further pull requests for this major version. |
| `@dependabot ignore this minor version`              | Closes the pull request and stops further pull requests for this minor version. |
| `@dependabot ignore this patch version`              | Closes the pull request and stops further pull requests for this patch version. |
| `@dependabot show DEPENDENCY_NAME ignore conditions` | Comments a table of all stored ignore conditions for the dependency.            |

An ignore applies unless you reopen the pull request or upgrade to the suggested version yourself.

## Commands for grouped PRs

These work on pull requests from grouped version updates and grouped security updates.

| Command                                                 | Effect                                                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `@dependabot ignore DEPENDENCY_NAME`                    | Closes the pull request and stops updating this dependency.                                                                     |
| `@dependabot ignore DEPENDENCY_NAME major version`      | Closes the pull request and stops updating this dependency's major version.                                                     |
| `@dependabot ignore DEPENDENCY_NAME minor version`      | Closes the pull request and stops updating this dependency's minor version.                                                     |
| `@dependabot ignore DEPENDENCY_NAME patch version`      | Closes the pull request and stops updating this dependency's patch version.                                                     |
| `@dependabot unignore *`                                | Closes the pull request, clears all stored ignore conditions for every dependency in the group, and opens a new pull request.   |
| `@dependabot unignore DEPENDENCY_NAME`                  | Closes the pull request, clears all stored ignore conditions for the dependency, and opens a new pull request with its updates. |
| `@dependabot unignore DEPENDENCY_NAME IGNORE_CONDITION` | Closes the pull request, clears that one stored condition, and opens a new pull request.                                        |

Example of a single condition: `@dependabot unignore express [< 1.9, > 1.8.0]`. Run `@dependabot show express ignore conditions` first to see the exact conditions.

## Notes

- Dependabot stores ignores from comment commands centrally for the repository. When a repository has more than one contributor, put the ignore in `dependabot.yml` instead, so everyone can see why a dependency is not updating.
- Dependabot stops rebasing a pull request once extra commits are pushed to it. To let it force push over them, add `[dependabot skip]` (or `[skip dependabot]`, `[dependabot-skip]`, `[skip-dependabot]`) to the commit message.
- By default Dependabot stops rebasing a pull request that has been open for 30 days. You can still rebase it manually.
