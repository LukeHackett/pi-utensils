<!-- markdownlint-disable-file MD033 -->

<!-- Project Introduction -->
<div align="center">
  <a href="https://github.com/LukeHackett/pi-utensils">
    <img src="./.github/docs/logo.png" alt="Logo" height="140">
  </a>

  <h3 align="center">Pi Utensils</h3>

  <p align="center">
    A <a href="https://pi.dev">Pi</a> package of extensions, skills, and prompts for everyday development.
  </p>
  <p align="center">
    <a href="https://www.npmjs.com/package/@lukehackett/pi-utensils">
      <img src="https://img.shields.io/npm/dt/@lukehackett/pi-utensils?style=flat-square" alt="NPM" />
    </a>
    <img src="https://img.shields.io/github/stars/LukeHackett/pi-utensils?label=GitHub%20Stars&style=flat-square" alt="GitHub Repository Stars" />
    <a href="https://github.com/LukeHackett/pi-utensils/blob/main/LICENSE">
      <img src="https://img.shields.io/github/license/LukeHackett/pi-utensils?style=flat-square" alt="License" />
    </a>
    <img src="https://img.shields.io/github/last-commit/LukeHackett/pi-utensils?style=flat-square" alt="Last Commit" />
    <img src="https://img.shields.io/github/actions/workflow/status/LukeHackett/pi-utensils/build.yml?branch=main&style=flat-square" alt="Build Status" />
    <a href="https://github.com/LukeHackett/pi-utensils/issues">
      <img src="https://img.shields.io/github/issues/LukeHackett/pi-utensils?style=flat-square" alt="Issues" />
    </a>
  </p>
</div>

<!-- Core Features -->
## Features

- **[Extensions](./docs/extensions/README.md)**: add behaviour to Pi, for example loading the skills and prompts that other agentic tools keep in your repository.
- **[Prompts](./docs/prompts/README.md)**: slash commands that you run on demand, such as `/create-skill`.
- **[Skills](./docs/skills/README.md)**: instructions that Pi loads when a task needs them, covering Git and GitHub, Java and Spring Boot, and code quality.

See the [documentation](./docs/README.md) for the full list.

<!-- Getting Started -->
## Installation

Pi Utensils is a [Pi package](https://docs.pi.dev/latest/packages), so you install it with Pi rather than adding it to your project's dependencies. It requires [Pi](https://pi.dev) and Node.js 24 or later.

Install it for your user, so it is available in every project:

```bash
pi install npm:@lukehackett/pi-utensils
```

Or install it from GitHub:

```bash
pi install git:github.com/LukeHackett/pi-utensils
```

To share it with your team, add `--local` (or `-l`). This writes the package to `.pi/settings.json` in the current project. Pi only loads project packages once you have granted trust to the project.

```bash
pi install --local npm:@lukehackett/pi-utensils
```

To try it for a single session without changing your settings, use `-e`:

```bash
pi -e npm:@lukehackett/pi-utensils
```

Pin a version by appending it to the source, for example `npm:@lukehackett/pi-utensils@1.0.0` or `git:github.com/LukeHackett/pi-utensils@v1.0.0`. Pinned sources are not moved by updates.

<!-- Usage -->
## Usage

Once installed, Pi discovers the extensions, skills, and prompts in this package automatically. Start Pi as normal, or run `/reload` inside a running session to pick up a new install.

### Managing the package

```bash
pi list                                      # show configured packages
pi update --extensions                       # reconcile installed packages
pi remove npm:@lukehackett/pi-utensils       # uninstall
```

### Choosing what loads

By default everything in the package is enabled. Run `pi config` to switch individual extensions, skills, and prompts on or off. Press Tab to change between personal and project scope, or run `pi config --local` to start with project overrides.

You can also filter resources by hand in `~/.pi/agent/settings.json` (or `.pi/settings.json` for a project). Use the object form of the package entry:

```json
{
  "packages": [
    {
      "source": "npm:@lukehackett/pi-utensils",
      "extensions": [],
      "skills": ["skills/*"],
      "prompts": ["prompts/*.md"]
    }
  ]
}
```

For each resource type (`extensions`, `skills`, `prompts`):

- Omit the property to load everything.
- Use `[]` to load none.
- Use `!pattern` to exclude matches, for example `"!skills/legacy-skill"`.

### Local development

To work on Pi Utensils itself, clone the repository and install it from the local path. Pi loads it in place without copying, so changes take effect after `/reload`.

```bash
git clone https://github.com/LukeHackett/pi-utensils.git
pi install ./pi-utensils
```

#### Try it in a throwaway Pi

To test the package end to end without touching your own Pi setup, run it in a scratch Pi:

```bash
npm run pi:scratch
```

This creates a scratch agent directory in your temp folder, copies your Pi login and your `env` file into it (or creates an empty `env` file if you have none), installs this working copy there, and starts Pi inside it. Its settings, login, and installed packages stay in that folder, and the working copy is loaded in place, so `/reload` picks up your changes. The script prints the folder it uses, and which `pi` it runs.

| Command                              | What it does                                                               |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `npm run pi:scratch -- <extension>`  | Loads only `extensions/<extension>`, with no other extensions or resources |
| `npm run pi:scratch -- --model <id>` | Anything else after `--` is passed to Pi                                   |
| `npm run pi:scratch -- --clean`      | Deletes the scratch folder                                                 |

Set `PI_SCRATCH_DIR` to use a different folder, or `PI_BIN` to run a particular `pi`. By default it runs the `pi` on your `PATH`, not the older copy that this repository pins for its tests.

## Quick Rule of Thumb: Skill vs. Prompt vs. Extension

Before adding something to pi-utensils, place it in the right bucket so your package stays clean:

- Put it in `skills/` when Pi needs procedural judgement and multi-step instructions that trigger automatically on a task (e.g., how to debug systematically, how to use gh safely, how to review a diff).

- Put it in `prompts/` when you want a slash-command template you invoke explicitly on demand (e.g., `/explain-diff` or `/pr-summary`).

- Put it in `extensions/` when you need deterministic code, custom tools, UI widgets, or event hooks (e.g., blocking dangerous shell commands, auto-running a linter on save, or custom status-bar indicators).

<!-- CONTRIBUTING -->
## Contributing

Contributions are what make the open source community such an amazing place to learn, inspire, and create. Any contributions you make are greatly appreciated.

Please review the [Contributing Guidelines](./CONTRIBUTING.md) if you would like to make a contribution to this project.

## Issues

If you encounter any other bugs or need some other features feel free to open an [issue](https://github.com/LukeHackett/pi-utensils/issues).

## License

Distributed under the MIT License. See [LICENSE](./LICENSE) for more information.
