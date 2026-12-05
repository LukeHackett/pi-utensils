# create-readme-md

`create-readme-md` writes a `README.md` for a repository or package, built from evidence in the project and checked before it finishes.

## Run it

```text
/create-readme-md [path]
```

The path is optional and defaults to the current directory. Give a path to write the README of one package in a monorepo.

## Use it when

- A project has no README.
- The existing README is thin, wrong, or out of date.

## What it does

- Reads the manifest, build files, license, CI workflows, documentation, and the source that defines the public surface. It does not run the project.
- Writes the sections the project needs: title and summary, features, installation, usage, configuration, documentation links, development, contributing, and license. It leaves out a section when the repository has nothing true to put in it.
- Scales the README to the project. A small tool gets a short file, and a large project gets a signpost that links to `docs/`.
- Checks every command, link, badge, code example, and fact against the repository, and removes anything it cannot support. It does not invent features, install commands, badges, or screenshots.
- Keeps accurate parts of an existing README, such as a logo or badge row.
- Asks before overwriting a `README.md` that has uncommitted changes.
- Reports what was kept, rewritten, and removed, and anything it could not confirm.

## Requirements

A Git repository. The prompt uses Git to check whether an existing README has uncommitted changes and to find the repository address for links and badges.

## Not for

Changing code, running builds or tests, publishing a package, or writing `AGENTS.md`. See [create-agents-md](../create-agents-md/README.md) for that.

## More detail

See the [create-readme-md.md](../../../prompts/create-readme-md.md) file.
