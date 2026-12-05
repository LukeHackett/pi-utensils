# In-Progress Operations and Unmerged Files

Use this file when step 3a of `SKILL.md` finds a merge, a cherry-pick, or a revert in progress, or any unmerged file. Follow it instead of step 3b.

The command rules of step 3 apply here. Run each command alone. Do not chain them with `&&`. In a subdirectory, run every command as `git -C <root> ...`.

## Do not unstage or split

Do not unstage files. Do not split the commit. The index holds the result of the operation. If you unstage a file, Git drops the changes of the other side or removes a conflict entry.

## When to stop

Stop and tell the user if `git status --long` shows one of these:

- "rebase in progress"
- "You are in the middle of an am session"
- "Cherry-pick currently in progress"
- "Revert currently in progress"

## Find the unmerged files

Run `git status --porcelain=v2`. A line that starts with `u` shows an unmerged file.

You can resolve a file only if all these conditions are true:

- The line starts with `u UU N...` or `u AA N...`.
- Each mode on the line is `100644`, `100755`, or `000000`.
- `git diff --no-relative` does not show `Binary files differ` for the file.

Ask the user how to resolve all other unmerged files. Git cannot find conflict markers in these files. `git add --resolved` and the checks below stage these files without a warning. Stage each of these files only after the user resolves it:

```bash
git add -- <path>
```

## Stage the files that you can resolve

With Git 2.56 or later, use `--resolved`:

```bash
git add --resolved -- <paths>
```

With older Git, check the files and stage them:

```bash
git diff --check -- path/to/file1 path/to/file2
git add -- path/to/file1 path/to/file2
```

Stage the files only if `git diff --check` finds no "leftover conflict marker" line. Ignore whitespace warnings from the other branch.

## Check the edits in other files

With any Git version, run these commands. They list edits in other files:

```bash
git diff --name-only --no-relative
git ls-files --others --exclude-standard
```

- Skip the files that are still unmerged.
- Show the other paths to the user. Ask if they belong to the commit.
- Stage only the approved paths with `git add -- <paths>`.
- Git quotes some paths, for example paths with non-ASCII characters. `git add` fails for a quoted path. Ask the user about these files.

## Continue

If step 3a found `MERGE_HEAD`, `CHERRY_PICK_HEAD`, or `REVERT_HEAD`, go to step 5. Git keeps its prepared message, so you do not write a new one. In all other cases, continue with step 4.
