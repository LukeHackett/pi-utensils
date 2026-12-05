# create-skill

`create-skill` writes a new Agent Skill, a folder with a `SKILL.md`, from your requirements.

## Run it

```text
/create-skill [what the skill should do]
```

The text after the command is optional. If you leave it out, Pi asks what the skill should do.

## Use it when

You want to turn a workflow, a set of conventions, or a runbook into a skill that Pi loads when a task needs it.

## What it does

- Asks for the task, example phrases that should start the skill, tasks it should leave alone, and the source material to learn from. It asks for the source material before writing anything.
- Verifies each command, flag, and version against the tool's documentation. It marks anything it could not verify.
- Chooses a simple, moderate, or complex structure. Longer material goes into `references/` files, and fragile steps go into `scripts/`.
- Writes a description that says what the skill does, when to use it, and when not to, because Pi decides whether to load the skill from the description alone.
- Follows the neighbouring skills in the target folder, for example their frontmatter, license file, and documentation pages.
- Reviews the skill against a checklist, then tests on paper that the right requests would trigger it and the wrong ones would not.
- Reminds you to run `/reload`, and to try `/skill:<name>` on a real task.

## Not for

Running the task the skill describes, or editing files outside the new skill folder other than those that neighbouring skills share.

## More detail

See the [create-skill.md](../../../prompts/create-skill.md) file.
