# Pi Utensils documentation

Pi Utensils is a [Pi](https://pi.dev) package of extensions, skills, and prompts for everyday development. This folder holds the detailed documentation. For installation and a quick overview, see the [main README](../README.md).

## Contents

- [Extensions](./extensions/README.md): TypeScript modules that add behaviour to Pi.
- [Prompts](./prompts/README.md): Templates that you run as slash commands, for example `/create-skill`.
- [Skills](./skills/README.md): Folders of instructions that Pi loads when a task needs them.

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
