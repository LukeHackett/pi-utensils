---
name: create-readme-md
description: 'Creates a README.md for a repository or package. It reads the manifest, license, CI, docs, and source to find what the project is and how to install, use, and develop it, then writes a short, accurate README for people. It checks every command, link, badge, and code example against the repository before finishing. Use when a project has no README, or has one that is thin, wrong, or out of date. Do not use it to change code or to write AGENTS.md.'
argument-hint: '[path]'
license: MIT
metadata:
  author: Luke Hackett
  version: "1.0.0"
---
# Create README.md

Analyse a project and write a `README.md` for the people who will use it or work on it. A reader should learn in the first screen what the project is, who it is for, and how to try it.

Target directory: ${1:-the current directory}

A README is the entry point. It says what the project is and how to start, and it links to deeper documentation. It is not the place for full reference material, and it is not written for AI agents (that is `AGENTS.md`). Every statement in it must be true of the repository as it is today.

## Scope

You do:

1. Read the project: its manifest, license, CI, documentation, and the source that defines its public surface.
2. Write `README.md` in the target directory.
3. Check every command, link, badge, version, and code example against the repository.
4. Keep what is accurate and valuable in an existing README, and say what you changed.

You do not:

1. Change code, run builds or tests, install dependencies, or publish anything.
2. Create or edit any file other than `README.md` and a temporary notes file outside the repository.
3. State anything you cannot support with evidence from the repository. Do not invent features, install commands, badges, screenshots, benchmarks, or roadmap items.
4. Copy long material from other documents. Link to it.

## The File You Will Write

Include the sections that fit the project, in this order. Leave out a section when the repository gives you nothing true to put in it.

1. **Title and summary**: the project name and one or two sentences on what it does and who it is for.
2. **Badges** (optional): only for services the repository really uses.
3. **Features**: what the project can do, in a short list of concrete points.
4. **Installation**: how to get it, with commands that exist.
5. **Usage**: the smallest example that works, then a link to more.
6. **Configuration**: the options most readers need, then a link to the full list.
7. **Documentation**: links to the docs folder, the changelog, and any other long-form material.
8. **Development**: how to build, test, and lint it, taken from the project's own tooling.
9. **Contributing**: a link to `CONTRIBUTING.md`, and to the code of conduct and the security policy if they exist.
10. **License**: the license name, with a link to the `LICENSE` file.

Standards for the file:

- **Accurate**: every command, option, path, version, and link is verified (Step 4).
- **Brief**: the entry point to the project, usually 50 to 250 lines. Move detail to `docs/` and link to it.
- **Easy to scan**: descriptive headings, short paragraphs, lists for parallel items, and a language tag on every code block.
- **Specific**: real names, real commands, and real output. Describe what the project does, not how good it is.
- **Plain**: no marketing words ("powerful", "blazing fast", "seamless"), no promises ("coming soon"), and no filler.

### Section guidance

#### Title and summary

State what the project is and who it is for in the first two sentences. A reader must be able to decide whether to keep reading.

Good:

```markdown
# tinyurl

`tinyurl` is a command-line tool and HTTP API that shortens URLs for internal links. It is for teams that need short, stable links without sending traffic to a public service.
```

Bad (no facts):

```markdown
# tinyurl

A modern, powerful, blazing-fast solution for all your URL needs.
```

#### Badges

Add a badge only when the repository shows that the service is in use: a CI workflow for a build badge, a package manifest that is published for a version badge, a `LICENSE` file for a license badge. Build the badge URLs from the real repository address (`git remote get-url origin`) and the real workflow file name. If you cannot confirm that a package is published, leave out the registry badge.

#### Features

Write three to seven points. Each says something the project does that the reader can check. Leave out points that every project in the category shares.

#### Installation

Use the project's real install route: the package name and registry from the manifest, or a clone-and-build route when nothing is published. State the requirements, such as the runtime version from `engines` or the toolchain file. If you cannot tell whether the project is published, ask the user. If that is not possible, write the clone route and say in the report that the published route is unconfirmed.

Good:

````markdown
## Installation

Requires Node.js 24 or later.

```bash
npm install --global @example/tinyurl
```
````

Bad (invented):

````markdown
## Installation

```bash
brew install tinyurl   # No formula exists
```
````

#### Usage

Show the smallest example that does something useful, and the output it produces. Take the names, options, and signatures from the source, not from memory. If the project has several entry points, show the most common one and link to the rest.

Good:

````markdown
## Usage

```bash
tinyurl shorten https://example.com/a/very/long/path
# https://tiny.example.com/k3F9a
```

Run `tinyurl --help` for all commands.
````

#### Configuration

List the few options that most readers need to change, each with its default. Take them from the code or the config schema. Link to the full reference when there is one.

#### Development

Take the commands from the project's own tooling (the manifest scripts, `Makefile`, or build files), and name the file each came from in your notes. Include how to run one test, if the tooling makes that clear.

Good:

````markdown
## Development

```bash
npm install
npm test            # Run the tests
npm run lint        # Check formatting and style
```
````

#### License

Name the license as the `LICENSE` file states it, and link to the file.

## Process

Work through the steps in order. Each step uses the results of the one before it.

### Step 0: Prepare

1. Resolve the target directory from the argument at the top of this file. Find the repository root with `git rev-parse --show-toplevel`. If the target is not the root, you are writing the README for one package. Describe only that package, link to the root README for the project as a whole, and use the package's own manifest.
2. Check for an existing `README.md` in the target directory.
   - If it exists, read all of it. Note what is accurate and worth keeping, such as a logo, a badge row, or a project-specific explanation. Note what is wrong, out of date, or empty.
   - If the file is untracked or has uncommitted changes (check with `git status --short -- README.md`), ask the user before overwriting it. Git cannot restore it.
3. Create a notes file outside the repository with `mktemp`. Record findings in it as you go, so that Step 3 writes from evidence and not from memory. Use this outline:

```markdown
# README notes

## Existing file
- Keep: / Rewrite: / Delete:

## Facts
| Fact | Value | Source (file:line) |
| --- | --- | --- |
| Name | | |
| Description | | |
| Version | | |
| License | | |
| Runtime and version | | |
| Install route | | |

## Commands
| Purpose | Command | Source (file:line) |
| --- | --- | --- |

## Links and badges
| Item | Target | Evidence |
| --- | --- | --- |
```

Check before continuing: you know where the file will go, the user has agreed to any overwrite, and the notes file exists.

### Step 1: Discover

Build an understanding of the project before writing anything.

1. Read the manifest and build files: `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `pom.xml`, `build.gradle`, `Makefile`, and similar. Record the name, description, version, license, required runtime, entry points (`bin`, `main`, `exports`), scripts, and whether the package is configured for publishing.
2. Read the `LICENSE` file and confirm that its text matches the license named in the manifest. If they differ, record the difference and ask the user.
3. List the repository root and look for: CI workflows (`.github/workflows/`), `docs/`, `examples/`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, and a logo or screenshots.
4. Read the public surface: for a library, the exported API; for a command-line tool, the commands and options; for a service, its endpoints and configuration. Read the source or the existing docs. Do not run the project.
5. Find the repository address with `git remote get-url origin`, so that links and badges point to the right place.
6. Decide the project type (library, command-line tool, service or application, or other) and its size. Tell the user what you found, and ask only about what the repository cannot answer, such as who the project is for or how it is published.

Check before continuing: the notes hold the name, description, license, install route, and a source for every command.

### Step 2: Choose the shape

Pick the sections from "The File You Will Write" that the project needs. Scale to the project:

- **Small** (a script, a small library, an internal tool): title and summary, installation, usage, license. Usually 30 to 100 lines.
- **Typical** (a maintained library, command-line tool, or service): the sections above, with details linked to `docs/`. Usually 100 to 250 lines.
- **Large** (many packages, many options): a README that works as a signpost. It gives the summary, the quick start, and links to the per-package or per-topic documentation.

Check before continuing: you can name the sections you will write and the source of each.

### Step 3: Draft

Write `README.md` with the chosen sections, following the section guidance and using only what is in the notes.

- Keep accurate parts of an existing README, including its header and badge style, unless the user asked for a new style.
- Link to `CONTRIBUTING.md`, `CHANGELOG.md`, `docs/`, and the license with relative links.
- Leave out a section that has no true content. Say so in the report.

Check before continuing: the file contains no placeholder text and no claim without a source in the notes.

### Step 4: Verify

Check each kind of statement against the repository, and fix every failure.

1. **Commands**: each one appears in the manifest scripts, the build files, or the project's documentation, and the notes name the source. Remove any command you cannot trace.
2. **Links**: for each relative link, confirm that the target file exists, for example with `test -e <path>`. For each link to the repository host, confirm that the address matches the remote.
3. **Badges**: each one points to a workflow file that exists, or to a package that the manifest shows is published.
4. **Code examples**: every name, option, and signature matches the source. The example output is what the code would produce, not a guess.
5. **Facts**: the name, version, runtime requirement, and license match the manifest and the `LICENSE` file.
6. **Claims**: every item in the feature list can be found in the code or the docs.

Check before continuing: every command, link, badge, example, and fact in the file is verified, or removed.

### Step 5: Review

1. **First-screen test.** Read only the title, the summary, and the headings. Can a stranger tell what the project is, who it is for, and how to start?
2. **Length.** If the file is over 250 lines, move detail to `docs/` and link to it.
3. **Style scan.** Confirm that none of these remain:
   - Marketing wording such as "powerful", "seamless", "blazing fast", or "best-in-class".
   - Promises such as "coming soon" or "planned".
   - Content copied from `CONTRIBUTING.md`, the changelog, or the docs.
   - A code block with no language tag.
   - Headings that skip a level.
4. **Audience check.** The README speaks to people. Rules written for AI agents belong in `AGENTS.md`, and the README does not repeat them.

### Step 6: Report and clean up

1. Delete the notes file.
2. Reply with a short report (do not put it in the file):
   - The path and line count of the `README.md`.
   - What was kept, rewritten, and removed from an existing README.
   - Sections left out because the repository gave nothing true to put in them.
   - Anything you could not confirm, such as the publishing route, and what you wrote instead.
   - Facts that disagreed with each other, such as the manifest and the `LICENSE` file.

## Completion Checklist

- [ ] `README.md` is in the target directory and opens with what the project is and who it is for.
- [ ] An existing uncommitted `README.md` was not overwritten without the user's agreement.
- [ ] Every command traces to the manifest, the build files, or the docs.
- [ ] Every relative link points to a file that exists.
- [ ] Every badge points to a real workflow or a published package.
- [ ] Every code example matches the source.
- [ ] The name, version, runtime requirement, and license match the manifest and the `LICENSE` file.
- [ ] The file has no marketing wording, no promises, and no placeholder text.
- [ ] The file is about 250 lines or fewer, or the report explains why not.
- [ ] Nothing in the repository other than `README.md` was created or changed.
- [ ] The notes file was deleted and the report was delivered.

The task is complete when every item is checked.
