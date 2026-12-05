---
name: create-prompt
description: 'Creates a new prompt file for an AI agent from the user requirements. It picks a structure that fits the size of the task, plans the prompt, writes it, then reviews and dry-runs it before finishing. Use when the user wants to write a new, reusable prompt. Do not use it to run the task the prompt describes.'
argument-hint: '[what the prompt should do]'
license: MIT
metadata:
  author: Luke Hackett
  version: "1.0.0"
---
# Create Prompt

Create one new prompt file for an AI agent, based on the user's requirements. The prompt you write guides a future agent through a task. You do not perform that task.

The user's request: ${@:-(none given, ask for it in Step 1)}

## Scope

You do:

1. Clarify the requirements with the user.
2. Choose a structure that fits the size of the task.
3. Write one prompt file.
4. Review the file and dry-run it against a sample input.

You do not:

1. Run the task the prompt describes.
2. Write several variants of the prompt.
3. Create files other than the prompt and a temporary planning file.
4. Edit any other file in the project.
5. Guess at domain details the user has not given. Ask, or leave the decision to the future agent inside the prompt.

## How Pi Loads a Prompt

The prompt file you write must follow these rules, or it will not work as a Pi command.

### Filename and location

- The command name is the filename without `.md`. The file `pr-summary.md` becomes `/pr-summary`.
- Name the file `<name>.md` in kebab-case. Never use `.prompt.md`, because Pi would create the command `/pr-summary.prompt`.
- Pi loads only the direct `.md` children of a prompt folder. Do not use subfolders.
- Ask the user where to save the file. The usual locations are:
  - `.pi/prompts/` for the current project.
  - `~/.pi/agent/prompts/` for all of the user's projects.
  - The `prompts/` folder of a Pi package, when the user is working in one.
- If the folder already holds prompts, read one or two and follow their frontmatter and style.

### Frontmatter

Pi reads two fields. Other fields are ignored, so add them only when the surrounding project uses them.

```yaml
---
description: One sentence that says what the command does. Shown in command completion.
argument-hint: '[optional] <required>'
---
```

- `description` is optional, but always write one. Without it, Pi uses the first 60 characters of the first line.
- `argument-hint` is optional. Use `<angle brackets>` for required arguments and `[square brackets]` for optional ones. Leave it out when the prompt takes no arguments.

### Arguments

Pi replaces these placeholders in the prompt body when the user runs the command:

| Placeholder | Result |
| --- | --- |
| `$ 1`, `$ 2`, and so on | One positional argument. |
| `$ @` or `$ ARGUMENTS` | All arguments joined with spaces. |
| `$ {1:-default}` | The first argument, or the default when it is missing. |
| `$ {@:-default}` | All arguments, or the default when there are none. |
| `$ {@:N}` | All arguments from position N. |
| `$ {@:N:L}` | L arguments starting at position N. |

Rules for placeholders:

- This file shows each placeholder with a space after the dollar sign, because Pi would otherwise expand it while loading this file. In the prompt you write, remove the space.
- Replacement is plain text over the whole body, and there is no escape character. Any dollar sign followed by a digit, `@`, `ARGUMENTS`, or `{` is replaced. Do not use such text for anything else, such as shell snippets with positional parameters. Describe them in words or use a different form.
- A default value cannot contain a closing brace.
- Arguments follow shell-style quoting. `/name "two words"` supplies one argument.
- Use a placeholder only where the prompt needs user input. Show the agent what to do when the argument is empty.

After saving the file, the user runs `/reload` in an active Pi session to pick it up.

## Choose a Structure

Choose the smallest structure that reliably produces the result. State your choice and the reason to the user in Step 1.

| Tier | Use when | Structure | Typical size |
| --- | --- | --- | --- |
| Simple | The task has one purpose and one pass, such as summarising a diff or drafting a message. | Goal, rules, output format, one example. No phases and no tracking document. | 20 to 80 lines |
| Moderate | The task has several ordered steps and one deliverable. | The simple structure plus numbered steps, each with a check before the next. | 80 to 250 lines |
| Complex | The task reads many sources, builds up findings, or produces a large deliverable. | Full phased structure with a tracking document, as in the template below. | 250 to 600 lines |

When in doubt, choose the lower tier. Extra structure makes the agent slower and more likely to follow the form rather than the intent.

## Quality Standards

Write the prompt so that it is:

- **Specific.** Name the files, sections, fields, and formats. "Read every file under `docs/` and list each public endpoint with its method and path" beats "review the docs".
- **Bounded.** State what is in scope, what is not, and where the output goes. Say what to do when something is missing or unclear.
- **Reasoned.** Give the reason behind each important rule. An agent that knows why a rule exists applies it correctly in cases the rule did not foresee.
- **Verifiable.** Give each step a check the agent can run, such as "the section has at least three findings" or "the command exits with code 0".
- **Illustrated.** Show the exact output format with a template or a short worked example for anything the agent could read two ways.
- **Self-contained.** Include everything the agent needs. Do not point to external documentation. Reading files in the user's project is fine.
- **Calm in tone.** Write plain, direct instructions. Reserve capitals, bold, and warning emoji for the few rules that must never be broken. When everything is emphasised, nothing stands out, and a strongly worded rule is often applied too widely.

Writing guidance:

| Do | Avoid |
| --- | --- |
| "Complete Step 1 before Step 2, because Step 2 uses its output." | "It would be helpful to do Step 1 first." |
| "Never edit files outside `docs/`." | "Try not to touch other files." |
| "Report findings as a table with columns File, Line, Severity." | "Report your findings." |
| "Ask the user before deleting anything." | "Be careful with deletions." |
| One idea per sentence, active voice. | Long sentences with several conditions. |

## Structure for a Complex Prompt

Simple and moderate prompts use a subset of this template. Keep the sections that help and drop the rest.

````markdown
---
description: [One sentence describing the command]
argument-hint: '[optional arguments]'
---
# [Task Name]

[One or two sentences: what the agent will do and for whom.]

## Scope

You will:

1. [Allowed action]
2. [Allowed action]

You will not:

1. [Prohibited action, with the reason]
2. [Prohibited action, with the reason]

Output: [exact path and format of the deliverable]

## Context

[Purpose, audience, vocabulary, categories, and anything else the agent needs
before it starts. Include the required structure of the deliverable.]

## Process

Work through the phases in order. Update `[tracking document]` at the end of
each phase, because later phases read it instead of re-reading the sources.

### Phase 0: Set up

Create `[tracking document]` with these sections: [list]. Check that the file
exists and every section has a heading.

### Phase 1: [Gather or analyse]

[What to read, what to extract, and how.]

Record the result in section 1 of the tracking document, using this format:

```markdown
### [Item name]

- **Source**: [file path]
- **Finding**: [one sentence]
```

Check before continuing: [specific, verifiable criteria].

### Phase N: Produce the deliverable

[How to turn the tracking document into the output.]

### Phase N+1: Review

[Checks to run against the deliverable, and what to do when one fails.]

## Completion Checklist

- [ ] [Specific, verifiable item]
- [ ] [Specific, verifiable item]

The task is complete when every item is checked and [definition of done].
````

## Example of a Simple Prompt

A finished prompt in the simple tier. In the real file the placeholder has no space after the dollar sign.

````markdown
---
description: Summarise the changes on the current branch for a pull request description
argument-hint: '[base branch]'
---
# Pull Request Summary

Write a pull request description for the changes on the current branch.

Compare the branch with `$ {1:-main}` using `git diff` and `git log`. Read the
diff, not only the commit messages, because messages often describe intent
rather than what changed.

Write the description in this format:

```markdown
## Summary
[Two or three sentences on what changed and why.]

## Changes
- [One bullet per logical change, most important first]

## Testing
[How the change was verified. Write "Not tested" if the diff shows no tests and
you did not run any.]
```

Rules:

- Describe only what the diff shows. Do not guess at motives or future work.
- Print the description in your reply. Do not create a file or run `git push`.
````

---

## Process

Follow these steps in order. A step that does not apply to the chosen tier is skipped, and a skipped step needs no mention.

### Step 1: Understand the requirements

Start from the request at the top of this file. If it is empty, ask for it.

Ask the user, in one message, only for what is still unknown:

- What the prompt should make an agent do, and what the deliverable is.
- Where the deliverable goes, and in what format.
- What is out of scope, and which mistakes the prompt must prevent.
- Whether the prompt takes arguments, and which are required.
- The command name. If none is given, derive a kebab-case name from the request.
- Where to save the file (see "Filename and location").

Then tell the user the tier you chose and why, the final command name, and the target path. Continue once the user has no corrections.

Check before continuing: you can state the objective, the deliverable, the boundaries, the name, and the path in one sentence each.

### Step 2: Plan

Simple tier: plan in your head and go to Step 3.

Moderate and complex tiers: write a plan to a temporary file outside the project, for example one created with `mktemp`, so that it never ends up in the user's repository. Use this outline:

```markdown
# Prompt Plan

- **Name and path**: [name].md at [path]
- **Tier**: [tier] because [reason]
- **Objective**: [one sentence]
- **Deliverable**: [format and location]
- **Allowed actions**: [list]
- **Prohibited actions**: [list, with reasons]
- **Common mistakes to prevent**: [list]
- **Phases or steps**: [for each: purpose, inputs, what it records, check before continuing]
- **Examples needed**: [templates and worked examples]
- **Checklist items**: [verifiable end-of-task checks]
```

For the phases, make each one produce something the next one uses. Start with a setup phase when the work builds on a tracking document. Add a review phase at the end that checks the deliverable against the requirements.

Check before continuing: every phase has a purpose, an input, an output, and a check, and nothing in the plan is left as a placeholder.

### Step 3: Write the prompt

Create the prompt file at the agreed path, following the structure for the chosen tier and the Pi rules above.

- Write the file in one operation when it is under about 500 lines. For a longer file, write the title, scope, and context first, then add the phases in a few further edits. Read the file back after each edit to confirm that nothing was cut off.
- Give each moderate or complex phase its dependency on the previous one, its steps, a template for anything it records, and a check before continuing.
- Where the prompt asks the agent to create a large file, tell it to build the file in sections and to verify each section after writing it.
- Add the completion checklist last. Every item must be something the agent can verify, not a matter of opinion.

Check before continuing: the file exists at the agreed path, ends in `.md` but not `.prompt.md`, and has no placeholder text such as "[To be filled]".

### Step 4: Review

Check the prompt against this list, and fix every failure.

1. **Pi compatibility**
   - The frontmatter is valid YAML and has a `description`.
   - `argument-hint` is present exactly when the prompt uses arguments.
   - Every dollar-sign placeholder is intentional. Run `grep -n '\$' <file>` and confirm each match.
   - Every placeholder has a sensible behaviour when its argument is empty.
2. **Completeness**
   - Every phase or step has an input, an output, and a check.
   - Every template the agent must fill in is shown in full.
   - The output path and format are stated.
3. **Boundaries**
   - The prompt states what is in scope, what is not, and what to do when the input is unclear.
   - Destructive actions, such as deleting files or pushing, are either forbidden or require user approval.
4. **Language**
   - Instructions are direct and specific. Vague words such as "appropriate", "relevant", and "as needed" are replaced with criteria.
   - Capitals and warning emoji appear only on the few rules that must not be broken.
5. **Self-containment**
   - The prompt does not depend on external documentation, other prompts, or knowledge the agent cannot get from the project.
6. **Size**
   - The structure matches the tier. Remove sections that repeat each other.

### Step 5: Dry run

Do not run the task. Instead, pick one or two realistic inputs, including one with an empty or unusual argument, and walk through the prompt as the future agent would.

- Note every point where you would have to guess, or where two readings are possible.
- Note every check that cannot be verified from what the prompt supplies.
- Fix the prompt for each point you find.

### Step 6: Finish

1. Delete the temporary planning file.
2. Tell the user:
   - The path of the file and the command name, for example `/pr-summary`.
   - The argument hint, when there is one.
   - The tier you chose.
   - Any decision you made on the user's behalf, and any point in the prompt that needs their confirmation.
3. Remind the user to run `/reload` in an active Pi session.

## Completion Checklist

- [ ] The requirements, tier, name, and path were confirmed with the user.
- [ ] Exactly one prompt file was created, at the agreed path, named `<name>.md`.
- [ ] The frontmatter has a `description`, and `argument-hint` matches the arguments used.
- [ ] Each dollar-sign placeholder in the prompt is intentional and has an empty-argument behaviour.
- [ ] The prompt has no placeholder text and no reference to external documentation.
- [ ] Scope, allowed actions, prohibited actions, and output location are stated.
- [ ] Every phase or step has a verifiable check, and the completion checklist is verifiable.
- [ ] The Step 4 review was done and its failures fixed.
- [ ] The Step 5 dry run was done and its findings fixed.
- [ ] The task described by the prompt was not performed.
- [ ] The temporary planning file was deleted.
- [ ] The user was given the command name and reminded to run `/reload`.

The task is complete when every item is checked.
