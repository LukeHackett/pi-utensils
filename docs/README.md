# Pi Utensils documentation

Pi Utensils is a [Pi](https://pi.dev) package of extensions, skills, and prompts for everyday development. This folder holds the detailed documentation. For installation and a quick overview, see the [main README](../README.md).

## Contents

### Extensions

Extensions are TypeScript modules that add behaviour to Pi.

| Extension                                             | What it does                                                                                                                     |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [agent-sources](./extensions/agent-sources/README.md) | Loads the skills and prompts that GitHub Copilot, OpenCode, and Devin keep in your repository, tagged with where they came from. |

### Skills

Skills are folders of instructions that Pi loads when a task needs them.

| Skill                                                               | What it does                                                                            |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [dependabot-config](./skills/dependabot-config/README.md)           | Creates, reviews, and changes a Dependabot configuration.                               |
| [gh-cli](./skills/gh-cli/README.md)                                 | Rules for running the GitHub CLI correctly, with verified commands.                     |
| [gh-raise-pr](./skills/gh-raise-pr/README.md)                       | Opens a pull request with a Conventional Commits title and a description from the diff. |
| [gh-resolve-issue](./skills/gh-resolve-issue/README.md)             | Reads a GitHub issue, plans the fix with your approval, and implements it.              |
| [gh-triage-pr-comments](./skills/gh-triage-pr-comments/README.md)   | Triages pull request review feedback and plans the fixes.                               |
| [git-branch](./skills/git-branch/README.md)                         | Creates a branch named to the Conventional Branch specification.                        |
| [git-commit](./skills/git-commit/README.md)                         | Makes Conventional Commits from the diff.                                               |
| [git-rebase](./skills/git-rebase/README.md)                         | Rebases the current branch onto the latest default branch.                              |
| [gradle-wrapper-upgrade](./skills/gradle-wrapper-upgrade/README.md) | Upgrades the Gradle wrapper of an existing build.                                       |
| [java-development](./skills/java-development/README.md)             | Everyday guidance for plain Java projects.                                              |
| [java-docs](./skills/java-docs/README.md)                           | Writes and reviews Javadoc.                                                             |
| [java-hibernate-jpa](./skills/java-hibernate-jpa/README.md)         | Diagnoses and fixes Hibernate and Jakarta Persistence problems.                         |
| [java-junit](./skills/java-junit/README.md)                         | Writes and fixes Java tests with JUnit 6, AssertJ, and Mockito.                         |
| [java-springboot](./skills/java-springboot/README.md)               | Application code in an existing Spring Boot 4 project.                                  |
| [java-testcontainers](./skills/java-testcontainers/README.md)       | Integration tests with Testcontainers 2.x.                                              |
| [lean-comments](./skills/lean-comments/README.md)                   | Decides when a code comment is worth writing.                                           |
| [security-review](./skills/security-review/README.md)               | Reviews code for vulnerabilities, secrets, and risky configuration.                     |
| [spring-boot-security](./skills/spring-boot-security/README.md)     | Spring Security 7 in a Spring Boot 4 project.                                           |
| [spring-boot-testing](./skills/spring-boot-testing/README.md)       | Tests and test slices in a Spring Boot 4 project.                                       |

### Prompts

No prompts have been published yet.

## Configuration

Extensions in this package that need settings share one file, `pi-utensils.json`. Each extension owns a named key in it, so the same file can configure several of them:

```json
{
  "version": 1,
  "agentSources": {
    "providers": ["github"]
  }
}
```

Two files are read, and the project file takes priority over the user file:

| Scope   | Location                       | Use it for                            |
| ------- | ------------------------------ | ------------------------------------- |
| Project | `.pi/pi-utensils.json`         | Settings you want to commit and share |
| User    | `~/.pi/agent/pi-utensils.json` | Settings that apply to every project  |

How the two files combine is decided by each extension, and is described on its own page. The `version` field is the format version of the file itself. This release understands version `1`, and a file with a higher version is ignored with a warning.
