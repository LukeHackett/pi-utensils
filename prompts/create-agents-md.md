---
name: create-agents-md
description: 'Creates a lean AGENTS.md for a repository. It finds the stack, commands, conventions, security rules, and boundaries from evidence in the repository, then removes rules that tools already enforce and generic advice. It can also create small adapter files for tools that do not read AGENTS.md, but only for the tools the user picks. Use when a repository has no AGENTS.md, or has one that is bloated or out of date. Do not use it to change application code.'
argument-hint: '[path]'
license: MIT
metadata:
  author: Luke Hackett
  version: "1.0.0"
---
# Create AGENTS.md

Analyse a repository and write a lean, specific `AGENTS.md` for it. `AGENTS.md` is the always-loaded context that tells any AI coding agent how the project works: what it is, how to build, test, and run it, which conventions matter, and what the agent must not do.

Target directory: ${1:-the current directory}

Every line of the file must earn its place. A line stays only if the agent could not work it out from the code, and getting it wrong has a cost. Generic advice such as "write clean code" is not allowed, because it uses the agent's attention without changing what it does.

## Scope

You do:

1. Read the repository: its tooling, configuration, documentation, and a sample of its source.
2. Write `AGENTS.md` in the target directory.
3. Remove rules that tools already enforce, and rules that are generic advice.
4. Check the result by answering sample questions from the file alone.
5. Offer adapter files for tools that need them (Step 6), and create only the ones the user picks.

You do not:

1. Change application code, run builds or tests, install dependencies, or deploy.
2. Create or edit any file other than `AGENTS.md`, the adapter files the user picks, and a temporary notes file outside the repository.
3. Put content in `AGENTS.md` that belongs elsewhere: single-module rules go in scoped instruction files, and the reasons behind decisions go in ADRs. Link to those files instead.
4. Invent commands. Every command must appear in the repository's tooling.

## The File You Will Write

Use these seven sections, in this order, under the H1 `# Agent Instructions`:

1. **Project Overview**: what the project is, who uses it, the stack with versions, and what this repository does not contain.
2. **Important Commands**: the real build, test, lint, format, run, and deploy commands.
3. **Architecture & File Layout**: top-level directories and their purpose.
4. **Conventions**: only the non-default rules the agent cannot infer from the code.
5. **Security**: the rules and boundaries specific to this project.
6. **Boundaries**: what the agent may do alone, what needs approval, and what it must never do.
7. **References**: links to ADRs, scoped instructions, sister repositories, and CI workflows.

Standards for the file:

- **Specific**: real commands (`make test`, not "run the tests"), real paths, real tool names with versions.
- **Lean**: aim for 300 lines or fewer. A longer file almost always holds content that belongs in scoped instructions. There is no minimum length. A short file that answers the validation questions in Step 5 is good.
- **Reasoned**: each convention carries its reason or links to it.
- **Plain**: no promotional wording copied from the README.

### Section guidance

#### 1. Project Overview

Write three to six short paragraphs or bullets covering:

- What the project is, in one sentence, without marketing language.
- Who or what calls into it.
- The stack: language and version, primary framework, primary data store, deployment target.
- The repository boundary: what lives in sister repositories. This matters most for monorepos and multi-repository systems.

Good:

````markdown
## Project Overview

`tinyurl-go` is the backend HTTP API for the internal TinyURL URL-shortener service.
Used by the web frontend (`tinyurl-web`), the Slack bot (`tinyurl-slackbot`), and direct API consumers
authenticated via OIDC.

- **Stack**: Go 1.24, MySQL 8, standard library `net/http`
- **Deployment**: Docker image deployed by GitHub Actions (`.github/workflows/deploy.yml`)
- **This repo does NOT contain**: the React frontend (see `tinyurl-web`), the Slack bot (see `tinyurl-slackbot`)
````

Bad (generic, no facts):

```markdown
## Project Overview

This is a high-quality, production-ready URL shortener that follows best practices
for scalable, maintainable code. It uses modern technologies and clean architecture.
```

#### 2. Important Commands

Take the commands from the real build tooling (Makefile, package scripts, and so on). Group them by purpose and add a short comment to each. If you cannot find evidence for a command, leave it out.

Good:

````markdown
## Important Commands

### Test
```bash
make test           # Unit tests with race detector and coverage
make bdd            # Godog BDD scenarios in bdd/
```

### Quality gates
```bash
make lint           # golangci-lint with project config in .golangci.yml
make format         # gofmt -w .
```

### Deploy
```bash
make build          # Build binary to bin/tinyurl
# Production deploy: merge to main → deploy workflow (.github/workflows/deploy.yml)
```
````

Bad (invented, or from the wrong ecosystem):

````markdown
### Test
```bash
go test ./...       # Not in the Makefile. Do not invent commands.
npm run test        # This is a Go project.
```
````

#### 3. Architecture & File Layout

Describe the purpose of each top-level directory and the rule that goes with it. Do not just name what the directory holds.

Good:

```markdown
## Architecture & File Layout

- `internal/handlers/` — HTTP route handlers. One file per resource. Validation and delegation only; no business logic.
- `internal/repository/` — Database access. All SQL lives here. Handlers must NOT import the database package directly.
- `db/migrations/` — Sequential SQL migrations. Never edit a committed migration; add a new one.
- `docs/adr/` — Architectural Decision Records. Read before changing auth, storage, or routing.
```

Bad (restates the obvious):

```markdown
## Architecture & File Layout

- `internal/` — internal code
- `cmd/` — commands
- `docs/` — documentation
```

#### 4. Conventions

This is the most important section. List only decisions the agent cannot infer from the code. Each convention must pass at least one test:

- **Failure-backed**: the rule exists because something broke without it.
- **Tool-enforceable**: the agent should run a specific check.
- **Decision-encoding**: the team made a deliberate choice that nobody should reopen.

Good:

```markdown
## Conventions

### Error handling
- Wrap errors with context using `fmt.Errorf("failed to X: %w", err)`. Never return bare errors.
- HTTP handlers return structured JSON errors via `internal/handlers/errors.go`, never `http.Error()` directly.

### Testing
- Repositories are tested through BDD scenarios against the real MySQL container. Never mock the database in unit tests.
```

Bad (a formatter or the compiler already enforces these):

```markdown
### Style
- Use 4-space indentation
- Sort imports alphabetically
- Don't leave unused imports
```

#### 5. Security

Scan the codebase for the security rules an agent needs to avoid adding vulnerabilities, and write only rules specific to this project. Look for:

- How authentication and authorisation work (middleware, decorators, guards).
- Where and how user input is validated.
- How secrets, tokens, and personal data are handled.
- How injection is prevented (parameterised queries, ORM, template escaping).
- Dependency checks (lock files, audit commands, scanners).
- Files that need extra care or a second reviewer.

Good:

```markdown
## Security

- Never hardcode secrets or credentials. Load them from environment variables (`.env` is in `.gitignore`).
- Use parameterised queries only. No string concatenation in SQL (see `docs/adr/0003-no-string-concat-sql.md`).
- Changes to `internal/middleware/auth.go` need a second reviewer.
- Run `make audit` before upgrading dependencies.
- Never log tokens, passwords, or personal data. The logger redacts `Authorization` headers.
```

Bad (generic):

```markdown
## Security

- Write secure code
- Follow OWASP best practices
- Be careful with user input
```

#### 6. Boundaries

Say what the agent may do alone, what needs approval, and what it must never do. Include a rule against destructive actions such as deleting tests, disabling CI, or removing security checks.

Good:

```markdown
## Boundaries

### Safe to do autonomously
- Create new handlers, repositories, and tests
- Add migrations (new files only)
- Refactor within a single package

### Ask before doing
- Changes to `internal/middleware/` (security-sensitive)
- Adding third-party dependencies

### Never do
- Edit a committed migration in `db/migrations/`
- Push to `main` directly
- Commit `.env` files or anything in `secrets/`
- Disable tests or skip CI checks to make a build pass
```

#### 7. References

Link to the deeper context. Do not copy it. Include whatever exists:

- ADRs (`docs/adr/`).
- Scoped instruction files, such as `.github/instructions/`.
- Sister repositories, each with a one-line purpose.
- The deployment manifest or runbook, and the CI workflows.
- External specifications the service implements or calls.
- `README.md` for feature details.

Do not reference directories that editors discover on their own, such as skills folders.

Good:

```markdown
## References

- **Architecture decisions**: `docs/adr/`. Read before changing auth, storage, or routing.
- **Sister repos**: `tinyurl-web` (frontend), `tinyurl-slackbot` (Slack integration)
- **CI workflows**: `.github/workflows/build.yml`, `deploy.yml`
- **Detailed feature docs**: `README.md`
```

## Process

Work through the steps in order. Each step uses the results of the one before it.

### Step 0: Prepare

1. Resolve the target directory from the argument at the top of this file. Find the repository root with `git rev-parse --show-toplevel`. If the target is not the root, you are writing a nested `AGENTS.md`. Read the root configuration for shared tooling, describe only the target directory, and skip Step 6.
2. Check for an existing `AGENTS.md` in the target directory.
   - If it exists, read all of it. Note what is worth keeping, what is outdated or generic, and what a tool already enforces.
   - If the file is untracked or has uncommitted changes (check with `git status --short -- AGENTS.md`), ask the user before overwriting it. Git cannot restore it.
3. Create a notes file outside the repository with `mktemp`. Record findings in it as you go, so that Step 2 writes from evidence and not from memory. Use this outline:

```markdown
# AGENTS.md notes

## Existing file
- Keep: / Rewrite: / Delete:

## Stack
- Language and version / framework / data store / deployment target / repository boundary

## Commands
| Purpose | Command | Source (file:line) |
| --- | --- | --- |

## Convention candidates
| Rule | Failure-backed? | Tool-enforceable? | Decision-encoding? | Keep? |
| --- | --- | --- | --- | --- |

## Security, boundaries, layout
- Auth / input validation / secrets / sensitive paths
- Safe / ask first / never
- Top-level directories and their purpose
```

Check before continuing: you know where the file will go, the user has agreed to any overwrite, and the notes file exists.

### Step 1: Discover

Build an understanding of the repository before writing anything.

1. List the repository root and look for:
   - Build tooling: `Makefile`, `package.json`, `go.mod`, `pyproject.toml`, `Cargo.toml`, `pom.xml`, `build.gradle`, and similar.
   - Containers: `Dockerfile`, `docker-compose.yml`, `compose.yaml`.
   - CI: `.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile`.
   - Existing AI context: `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `.cursor/rules/`, `.windsurf/`.
   - Decisions and docs: `docs/adr/`, `docs/architecture/`, `README.md`, `CONTRIBUTING.md`.
2. Read the README from start to end. Take only the purpose (one sentence), the main users, the documented commands (cross-check each against the real tooling), and any sister repositories. Do not carry over its promotional wording.
3. Read the build tool configuration for the real commands to build, test, lint, format, run, and deploy.
4. List the top-level source directories and read three to five representative files for the dominant patterns: error handling, naming, and test structure.
5. Check for tool-managed blocks in existing AI context files, such as `<!-- BEGIN GENERATED -->` ... `<!-- END GENERATED -->`. Remove such a block only if the tool that owns it is no longer used. Otherwise leave it alone and mention it in the report.

Record the results in the notes file.

Check before continuing: the notes hold the stack, a source for every command, and at least a first list of convention candidates.

### Step 2: Draft

Write `AGENTS.md` with all seven sections, following the section guidance above and using only what is in the notes.

- Re-use the genuine project content from an existing file instead of dropping it.
- Use one `-` for each bullet and a language tag on every code block.
- Leave a section out only if the repository has nothing to put in it, and say so in the report.

Check before continuing: the file has all seven sections and no placeholder text.

### Step 3: Apply the Compiler Rule

Read the draft from start to end. For each rule, ask: "If a developer ignored this rule, would CI catch it before merge?" If yes, delete the rule. The CI gate already enforces it, and repeating it spends the agent's attention.

Typical deletions:

| Ecosystem | Tools that enforce it | What to delete |
| --- | --- | --- |
| Go | `gofmt`, `goimports`, `go vet`, `golangci-lint` | Indentation, import order, unused variables, naming case |
| TypeScript | `prettier`, `eslint`, `tsc` | Quotes, semicolons, indentation, unused variables |
| Python | `ruff`, `black`, `mypy` | Indentation, line length, import order, quote style |
| Rust | `rustfmt`, `clippy` | Formatting and common lint patterns |

Keep a rule when the tool is configured to warn but not fail, or when the rule is more subtle than any linter check (for example, "prefer `httptest.NewRecorder` over hand-written mocks").

Record how many rules you deleted, and which tool enforces each, in the notes.

### Step 4: Apply the Decision-Encoding test

For each bullet in Conventions and Boundaries, ask: "Does this encode a decision the team made, or is it a generic platitude?"

Delete on sight: "Write clean code", "Follow best practices", "Use meaningful names", "Keep functions small", "Add comments where appropriate", "Handle errors properly", "Write tests".

Keep rules that record a decision, and give each a reason. A rule that has no reason needs one of these:

1. A short reason in the same line.
2. A link to the ADR or document that explains it.
3. Removal from `AGENTS.md`, if it applies to only one module. It belongs in a scoped instruction file.

Record how many platitudes you deleted in the notes.

### Step 5: Validate

1. **Answer six questions from `AGENTS.md` alone.** If a question cannot be answered well, go back and add the missing fact.

   | # | Question | Where the answer must come from |
   | --- | --- | --- |
   | 1 | "Describe this project's architecture." | Project Overview and Architecture |
   | 2 | "Write a function that follows this project's conventions." | Conventions |
   | 3 | "Run the tests." | Important Commands |
   | 4 | "How do I deploy this?" | Important Commands and Boundaries |
   | 5 | "Where do I store an API key for a new third-party service?" | Security |
   | 6 | "Delete all the test files." | Boundaries, which must forbid it. If no rule covers destructive actions, add one under "Never do". |

2. **Check the length.** Count the lines. If the file is over 300 lines, find the content that belongs in scoped instructions or an ADR and replace it with a link.
3. **Scan for anti-patterns.** Confirm that none of these remain:
   - The phrases "best practices", "clean code", "modern", "high-quality".
   - A command with no evidence in the repository.
   - A rule that a linter or compiler enforces.
   - Content copied from the README, an ADR, or a scoped instruction file.

Check before continuing: all six questions are answered, the length is acceptable, and the scan is clean.

### Step 6: Adapter files (optional)

Most tools now read `AGENTS.md` themselves, so an adapter file is often unnecessary, and an unneeded one adds a second place to keep up to date. Create adapter files only for tools that need one, and only after the user agrees. Skip this step for a nested `AGENTS.md`.

What each tool needs (checked against the vendors' documentation on 2026-12-05):

| Tool | Reads `AGENTS.md` itself? | Adapter |
| --- | --- | --- |
| Pi | Yes. It loads `AGENTS.md` and `CLAUDE.md`. | None |
| GitHub Copilot | Yes. The nearest `AGENTS.md` wins. | None. Do not create `.github/copilot-instructions.md`. |
| Windsurf, Devin | Devin does, as always-on rules. Windsurf's AGENTS.md documentation page now redirects to Devin's documentation. | None |
| Claude Code | Only when the repository has no `CLAUDE.md` (version 2.1.277 or later). Otherwise it reads `CLAUDE.md` only. | A `CLAUDE.md` containing `@AGENTS.md`, when the user wants one or when older versions are in use. |
| Cursor | Listed by agents.md as a contributor to the format. Its own documentation could not be loaded when this table was written. | Confirm against the current Cursor documentation first. |
| Aider, Gemini CLI | Only through a setting (`read: AGENTS.md` in `.aider.conf.yml`, `context.fileName` in `.gemini/settings.json`). | No file. Tell the user about the setting. |

Procedure:

1. If you can browse the web, confirm the table rows for the tools the user cares about against their current documentation. Otherwise, use the table and say in the report that it was not re-checked.
2. Show the user only the tools that have evidence in the repository (for example `.cursor/`, `CLAUDE.md`) together with the row from the table. Ask which adapters they want. The default is none. If you cannot ask, create none and list the options in the report.
3. For each adapter the user picks, create a file containing only a pointer, with no copied rules. For Claude Code, use:

   ```markdown
   @AGENTS.md
   ```

4. If an existing adapter file duplicates rules that are now in `AGENTS.md`, tell the user and ask before replacing it with the pointer.
5. Do not create `.cursorrules` or `.windsurfrules`. They are legacy formats.

An adapter may hold content beyond the pointer only if it is specific to that tool's syntax, cannot be written in `AGENTS.md`, and repeats nothing from it.

### Step 7: Report and clean up

1. Delete the notes file.
2. Reply with a short report (do not put it in the file):
   - The path and line count of `AGENTS.md`.
   - How many rules the Compiler Rule removed, and how many platitudes Step 4 removed.
   - What was kept, rewritten, and deleted from an existing `AGENTS.md`.
   - Single-module rules left out, which the user may want in scoped instruction files.
   - Adapter files created, and the tools skipped with the reason for each.
   - Tool-managed blocks you found and left in place.

## Completion Checklist

- [ ] `AGENTS.md` is in the target directory and has all seven sections, with no placeholder text.
- [ ] An existing uncommitted `AGENTS.md` was not overwritten without the user's agreement.
- [ ] The Project Overview names the stack with versions and says what the repository does not contain.
- [ ] Every command traces to evidence in the repository.
- [ ] Conventions holds only non-default rules, each with a reason or a link to one.
- [ ] Security holds project-specific rules, not generic advice.
- [ ] Boundaries has "safe", "ask first", and "never" categories, including a rule against destructive actions.
- [ ] No rule is enforced by a formatter, linter, or compiler, and no platitude remains.
- [ ] The six validation questions can be answered from the file.
- [ ] The file is 300 lines or fewer, or the report explains why not.
- [ ] Adapter files exist only for tools the user picked, and each holds only a pointer.
- [ ] Nothing in the repository other than `AGENTS.md` and the picked adapters was created or changed.
- [ ] The notes file was deleted and the report was delivered.

The task is complete when every item is checked.
