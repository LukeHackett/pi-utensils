# agent-sources

`agent-sources` loads the skills and prompts that other agentic tools keep in your repository, so Pi can use them without you copying anything.

Pi already reads skills from `.pi/skills` and `.agents/skills`, and prompts from `.pi/prompts`. Many repositories also hold files for GitHub Copilot, OpenCode, or Devin in their own folders. This extension reads those folders from the directory you started Pi in and gives them to Pi. Each skill and prompt has its description tagged with where it came from, for example `[github] Review the selected code`.

Nothing loads by default. You turn on each tool you want, in a config file.

- [Quick start](#quick-start)
- [Providers](#providers)
- [Configuration](#configuration)
- [Trust](#trust)
- [What you see in Pi](#what-you-see-in-pi)
- [How it works](#how-it-works)
- [Warnings and troubleshooting](#warnings-and-troubleshooting)
- [Limitations](#limitations)
- [Related Pi behaviour](#related-pi-behaviour)
- [Development](#development)

## Quick start

1. Install Pi Utensils. See the [main README](../../../README.md#installation).
2. In your repository, create `.pi/pi-utensils.json` and list the tools you want:

   ```json
   {
     "version": 1,
     "agentSources": {
       "providers": ["github"]
     }
   }
   ```

3. Start Pi from the repository's root folder, and trust the project when Pi asks, or run `/trust`.
4. Type `/` to see the prompts, or ask Pi what skills it has. Anything from `.github/skills` or `.github/prompts` shows a `[github]` tag.

After you add or edit a skill or prompt in the repository, run `/reload` in Pi to pick up the change.

## Providers

A provider is one tool's folder layout. These are supported:

| Provider   | Skills                             | Prompts                       | Prompt command name                |
| ---------- | ---------------------------------- | ----------------------------- | ---------------------------------- |
| `github`   | `.github/skills/<name>/SKILL.md`   | `.github/prompts/*.prompt.md` | The file name without `.prompt.md` |
| `opencode` | `.opencode/skills/<name>/SKILL.md` | `.opencode/commands/*.md`     | The file name without `.md`        |
| `devin`    | `.devin/skills/<name>/SKILL.md`    | `.devin/workflows/*.md`       | The file name without `.md`        |

For example, `.github/prompts/review.prompt.md` becomes the command `/review`, and `.devin/workflows/deploy.md` becomes `/deploy`.

Folders are looked up directly under the directory Pi was started in. Parent directories are never searched, so a monorepo package needs its own provider folders.

Inside a provider's folder, only the first level is read:

- A skill is a folder that holds a `SKILL.md`. Folders nested deeper, such as `skills/group/name/SKILL.md`, are not found.
- A prompt is a file directly in the prompts folder. Subfolders such as `commands/team/review.md` are ignored.
- Hidden files and folders (names starting with `.`) and `node_modules` are skipped.
- Symbolic links to skill folders and prompt files are followed.

GitHub only loads files that end in `.prompt.md`, which is what Copilot itself recognises. A plain `.md` file in `.github/prompts` is ignored.

## Configuration

Settings live under the `agentSources` key of `pi-utensils.json`. The file is shared with other Pi Utensils extensions, which use their own keys. See the [shared configuration notes](../../README.md#configuration).

```json
{
  "version": 1,
  "agentSources": {
    "providers": ["github", "devin", "opencode"],
    "skipTrust": false
  }
}
```

| Setting     | Type                 | Default | Meaning                                                                                   |
| ----------- | -------------------- | ------- | ----------------------------------------------------------------------------------------- |
| `providers` | List of provider ids | `[]`    | Providers to load, in priority order. See [name clashes](#name-clashes).                  |
| `skipTrust` | `true` or `false`    | `false` | User config only. Loads these folders in projects Pi does not trust. See [Trust](#trust). |

`version` sits at the top of the file, next to `agentSources`. It must be a whole number from `1`. Leave it out and `1` is assumed.

### Where the settings are read from

| Scope   | File                           |
| ------- | ------------------------------ |
| Project | `.pi/pi-utensils.json`         |
| User    | `~/.pi/agent/pi-utensils.json` |

Both are read. The project file wins, key by key:

- `providers` in the project file replaces the user's list. It is not merged with it.
- `"providers": []` in a project file switches everything off for that project, even when your user file enables providers.
- `skipTrust` is only read from the user file.

Some examples:

| User file                | Project file          | Providers that load    |
| ------------------------ | --------------------- | ---------------------- |
| none                     | none                  | none                   |
| `["github"]`             | none                  | `github`               |
| `["github"]`             | `["devin", "github"]` | `devin`, then `github` |
| `["github", "opencode"]` | `[]`                  | none                   |
| none                     | `["opencode"]`        | `opencode`             |

A problem in one setting does not stop the rest. A provider id that is unknown or listed twice is dropped with a warning, and the other providers still load.

### Name clashes

If two providers define a skill with the same name, or a prompt with the same command, the provider listed first wins. The other is skipped and a warning names both files:

```text
Skipped .opencode/skills/code-review/SKILL.md (opencode): a skill named "code-review" is already provided by .github/skills/code-review/SKILL.md, which comes first in your providers list
```

A skill's name is the `name` in its frontmatter, or the folder name when there isn't one. A skill and a prompt with the same name do not clash. If the first provider's skill is skipped for another reason (for example it has no description), the next provider's one is used instead.

Clashes with skills that Pi loads itself, such as those in `.pi/skills` or `.agents/skills`, are handled by Pi, which keeps the first and warns.

## Trust

Skills and prompts can instruct the model, and a repository can contain anything. So the extension loads nothing from a project that Pi does not trust. That includes the project's own `.pi/pi-utensils.json`, which is read only after the trust check passes.

To trust a project, run `/trust` in Pi, which saves your decision in `~/.pi/agent/trust.json` for future sessions. Starting Pi with `--approve` trusts the project for that run only.

Pi only shows its own trust prompt for projects that contain files it protects, such as `.pi/settings.json` or `.agents/skills`. A repository that only has `.github/skills` and `.pi/pi-utensils.json` does not trigger it. In that case the extension shows a notice instead:

```text
Skipped skills and prompts from other tools' folders because this project is not trusted. Run /trust to allow it, or set "agentSources.skipTrust" to true in ~/.pi/agent/pi-utensils.json.
```

The notice only appears when there is something to skip: the project has a `.pi/pi-utensils.json`, or a provider you enabled in your user config has a folder. Untrusted projects with nothing relevant stay quiet.

### skipTrust

Set `skipTrust` to `true` in your user config to load these folders in every project, without being asked:

```json
{
  "version": 1,
  "agentSources": {
    "providers": ["github"],
    "skipTrust": true
  }
}
```

- It only works in the user file, `~/.pi/agent/pi-utensils.json`. In a project file it is ignored with a warning, because a repository must not be able to switch off its own trust check.
- It also overrides `--no-approve` for this extension.
- Use it only if you are comfortable with any repository you open being able to add skills and prompts to your session. A cloned repository you have not reviewed can then give the model instructions.

## What you see in Pi

Every skill and prompt this extension loads has its description prefixed with the provider id in square brackets, for example `[devin] Deploy the service to staging.` The tag appears in `/` completion, in the skill list, and in the descriptions the model sees.

Pi's own completion list may add a `[t]` in front, for example `[t] [devin] Deploy the service to staging.` That marker comes from Pi, not from this extension. Pi marks the source of a command as user (`u`), project (`p`), or temporary (`t`), and anything an extension contributes at runtime counts as temporary.

A skill is run with `/skill:<name>`, using its name without the tag. A prompt is run with `/<name>`.

## How it works

Pi reads a skill's or prompt's description from the file itself, and an extension can only hand Pi a list of paths. To add the tag, the extension writes tagged copies into a staging folder and gives Pi those paths. Your own files are only read, never changed.

```mermaid
flowchart TD
    A[Pi starts or you run /reload] --> B[Read the user config]
    B --> C{skipTrust in user config?}
    C -- yes --> E
    C -- no --> D{Project trusted?}
    D -- no --> N[Show a notice if there is something to skip, and load nothing]
    D -- yes --> E[Read the project config and combine]
    E --> F[For each provider, in order]
    F --> G[Read skills: folder/SKILL.md]
    F --> H[Read prompts: files in the prompts folder]
    G --> I[Tag the description, skip clashes and invalid files]
    H --> I
    I --> J[Write copies into the staging folder]
    J --> K[Remove staged files that are no longer needed]
    K --> L[Give Pi the staging folders]
```

### The staging folder

Copies are written to `.pi/.cache/pi-utensils/` in the directory Pi was started in:

```text
.pi/.cache/pi-utensils/
  .gitignore                        contains "*", so the cache ignores itself
  github/skills/<name>/SKILL.md     tagged copy
  github/skills/<name>/scripts      link to the original folder
  github/prompts/<name>.md          tagged copy
  opencode/...
  devin/...
```

- The folder ignores itself, so you never need a `.gitignore` entry for it.
- The rest of a skill folder (`scripts`, `references`, assets) is linked, not copied, so relative paths inside the skill keep working. If the file system does not allow symbolic links, such as Windows without developer mode, the files are copied instead and refreshed each time.
- The folder is created only when something is staged. A repository with no providers enabled never gets one.
- Staged files for a provider you switch off, or a skill or prompt you delete, are removed on the next run.
- Writes are atomic and the content is the same every time, so two Pi sessions in the same repository can share the folder safely.

### What changes in a file

- The `description` is prefixed with the tag `[<provider>]`. A description that already starts with the tag is left alone. If the result would pass Pi's 1,024-character limit, the original text is shortened and ends with `…`.
- All other frontmatter and the body are kept as they were. Rewriting the frontmatter does not keep YAML comments, and a multi-line description becomes one line.
- A prompt without a description gets one from its first non-empty line, cut to 60 characters, as Pi does for its own prompts.
- Line endings and a leading byte order mark are handled.

Prompt bodies are not translated. Syntax that only the original tool understands, such as Copilot's `${input:name}` variables or OpenCode's `!`command`` blocks, reaches the model as written.

## Warnings and troubleshooting

Warnings appear as one notification headed `agent-sources:`. When Pi has no UI (print mode and similar), each warning is written to stderr with an `agent-sources:` prefix. One bad file or setting never stops the others from loading.

| Warning                                                                            | Meaning and fix                                                                                                               |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `Skipped <file>: it has no description`                                            | The skill has no `description`, so Pi would not load it. Add one.                                                             |
| `Skipped <file>: its frontmatter is not valid YAML (...)`                          | The block between the `---` lines cannot be parsed. Fix the YAML. Quote values that contain `:` or `[`.                       |
| `Skipped <file>: its frontmatter is not a set of key/value pairs`                  | The frontmatter is a list or a single value. Use `key: value` lines.                                                          |
| `Skipped <file> (<provider>): a skill named ... is already provided by ...`        | A provider earlier in your list has the same name. Reorder `providers`, or rename one.                                        |
| `Skipped skills and prompts ... because this project is not trusted`               | See [Trust](#trust).                                                                                                          |
| `Ignoring unknown provider "x" in <file>. Known providers: ...`                    | A typo, or a provider that is not supported. Use one of the listed ids.                                                       |
| `Ignoring duplicate provider "x" in <file>`                                        | The id appears twice. The first one is used.                                                                                  |
| `Ignoring "agentSources.skipTrust" in <file>: it only applies in your user config` | Move `skipTrust` to `~/.pi/agent/pi-utensils.json`.                                                                           |
| `Ignoring <file>: invalid JSON (...)`                                              | The config file is not valid JSON. The whole file is ignored.                                                                 |
| `Ignoring <file>: "version" is 2 but this release only understands version 1`      | The file was written for a newer release. Update Pi Utensils.                                                                 |
| `Could not write to <staging folder>: ...`                                         | The `.pi/.cache` folder cannot be created, for example because `.pi` is a file or the folder is read-only. Nothing is loaded. |

If nothing shows up:

1. Check that the provider id is in `providers` in a config file that is being read, and that you started Pi from the folder that holds the provider folder, not from a subfolder.
2. Check the project is trusted. Run `/trust`, or start Pi with `--approve`.
3. Check the file layout against the [Providers](#providers) table. A GitHub prompt must end in `.prompt.md`, and a skill must be `<folder>/SKILL.md`.
4. Run `/reload` after changing files or config.
5. Look at `.pi/.cache/pi-utensils/` to see what was staged.

## Limitations

- **Sibling references.** A skill that refers to a neighbouring skill folder (for example `../other-skill/notes.md`) will not find it in the staged copy.
- **No syntax translation.** Prompts are used as written. See [What changes in a file](#what-changes-in-a-file).
- **Folders that are not read.** OpenCode's older `command/` folder, flat `skills/*.md` files, nested folders such as `commands/team/review.md`, and Devin's older `.windsurf` folders are not supported.
- **The launch folder only.** Parent directories and your home folder are not searched. Personal skills belong in `~/.agents/skills`, which Pi reads itself.
- **Edits need a reload.** Because Pi reads copies, changes to a skill or prompt apply after `/reload`.
- **Skills and prompts only.** Agents, rules, and instruction files are not loaded.

## Related Pi behaviour

Pi loads some folders without this extension, so you do not need a provider for them:

| What                          | Where Pi looks                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Your personal skills          | `~/.pi/agent/skills/` and `~/.agents/skills/`                                                                   |
| Your personal prompts         | `~/.pi/agent/prompts/`                                                                                          |
| A project's skills            | `.pi/skills/`, and `.agents/skills/` in the launch folder and its parents up to the git root                    |
| A project's prompts           | `.pi/prompts/`                                                                                                  |
| Extra prompt or skill folders | The `prompts` and `skills` lists in `~/.pi/agent/settings.json`, for example `"prompts": ["~/.agents/prompts"]` |

Project folders only load once the project is trusted.

## Development

### Layout

```text
extensions/agent-sources/
  index.ts          the resources_discover hook: config, trust gate, staging
  config.ts         validates the agentSources settings and combines the two files
  trust.ts          decides whether to show the untrusted notice
  providers.ts      the table of supported providers
  stage.ts          scans provider folders and writes the staging folder
  frontmatter.ts    tags descriptions
  files.ts          atomic writes, symbolic links, safe pruning
  report.ts         shows warnings
lib/config/         reads pi-utensils.json (shared by all extensions)
test/fixtures/agent-sources/
  sample-repo/      a repository with GitHub, OpenCode, and Devin files
  configs/          example config files, valid and invalid
```

Each `.ts` file has a `.test.ts` next to it. Tests copy a fixture into a temporary folder first, so staging never writes into the committed files.

### Running the checks

```bash
npm test               # unit tests
npm run test:ci        # tests with the 80% coverage threshold
npm run validate       # Biome, markdownlint, spell check, type check
```

To try it in Pi, copy `test/fixtures/agent-sources/sample-repo` somewhere, then run this from the copy:

```bash
pi -e /path/to/pi-utensils/extensions/agent-sources/index.ts
```

Use `--approve` or `--no-approve` to try both trust paths.

### Adding a provider

1. Add an entry to `PROVIDERS` in `extensions/agent-sources/providers.ts`, with the skills folder, the prompts folder, and the file-name suffix prompts must have.
2. Add example files for it to `test/fixtures/agent-sources/sample-repo`.
3. Update the tests that count providers and staged items (`providers.test.ts`, `stage.test.ts`, and `index.test.ts`).
4. Add the provider to the [Providers](#providers) table here and in the main README.

Skills must stay in `<folder>/SKILL.md` form. A provider with a different layout needs changes to `stage.ts`.
