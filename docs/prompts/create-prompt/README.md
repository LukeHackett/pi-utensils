# create-prompt

`create-prompt` writes a new prompt file for an AI agent from your requirements, ready to run as a Pi slash command.

## Run it

```text
/create-prompt [what the prompt should do]
```

The text after the command is optional. If you leave it out, Pi asks what the prompt should do.

## Use it when

- You repeat a task and want to turn it into a reusable slash command.
- You want a prompt with a clear scope, steps that each have a check, and a defined output format.

## What it does

- Asks only for what is missing: the task, the result, what is out of scope, the arguments, the command name, and where to save the file.
- Chooses a simple, moderate, or complex structure, and tells you why. A simple prompt has no phases. A complex one has a tracking document and a check after each phase.
- Writes the file as `<name>.md` with a `description` and an `argument-hint`, so the command is `/<name>`.
- Handles Pi's argument placeholders correctly, including the fact that Pi replaces them everywhere in the file.
- Reviews the prompt against a checklist, and dry-runs it on sample inputs to find places where the agent would have to guess.
- Reminds you to run `/reload`.

## Not for

Running the task the prompt describes, or writing several variants of one prompt.

## More detail

See the [create-prompt.md](../../../prompts/create-prompt.md) file.
