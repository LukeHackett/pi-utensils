# create-agents-md

`create-agents-md` writes a lean `AGENTS.md` for a repository, built from evidence in the repository and not from general advice.

## Run it

```text
/create-agents-md [path]
```

The path is optional and defaults to the current directory. Give a path to write a nested `AGENTS.md` for one package in a monorepo.

## Use it when

- A repository has no `AGENTS.md`.
- The existing `AGENTS.md` is bloated, generic, or out of date.

## What it does

- Reads the build tooling, CI, documentation, existing AI context files, and a sample of the source.
- Writes seven sections: Project Overview, Important Commands, Architecture & File Layout, Conventions, Security, Boundaries, and References.
- Takes every command from the repository's own tooling. It does not invent commands.
- Removes rules that a formatter, linter, or compiler already enforces, and generic advice such as "write clean code".
- Checks the result by answering six sample questions from the file alone, and keeps it to about 300 lines or fewer.
- Asks before overwriting an `AGENTS.md` that has uncommitted changes.
- Offers adapter files only for tools that need one, and creates only the ones you pick. Most tools read `AGENTS.md` directly. Claude Code needs a `CLAUDE.md` that contains `@AGENTS.md` when the repository has one.
- Reports what was kept, rewritten, and removed.

## Requirements

A Git repository. The prompt uses Git to check whether an existing `AGENTS.md` has uncommitted changes.

## Not for

Changing application code, running builds or tests, writing scoped instruction files, or creating ADRs.

## More detail

See the [create-agents-md.md](../../../prompts/create-agents-md.md) file.
