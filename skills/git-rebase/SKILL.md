---
name: git-rebase
description: 'Use this skill when the user wants to rebase the current branch onto the latest default branch, update a feature branch with main or master, or sync a branch before review. Also use it when the user types "/git-rebase". The skill finds the default branch of the remote, fetches it, rebases the current branch onto it, and guides the user through conflicts. Do not use it for interactive rebases, to squash or reword commits, to rebase onto any other branch, to merge, or to push.'
license: MIT
compatibility: 'Requires Git 2.22 or later, for `git branch --show-current`.'
allowed-tools: shell(git:*)
metadata:
  author: Luke Hackett
  version: "1.0.0"
---

# Git Rebase onto the Default Branch

Replay the commits of the current branch on top of the latest default branch of its remote. The default branch is `main`, `master`, or any other name. Find it. Do not guess it.

A rebase rewrites the commits of the branch. They get new hashes. Tell the user this before you start.

## Workflow

Run each command alone. Do not chain them with `&&`.

### 1. Check the state

```bash
git branch --show-current
git status --long
git status --porcelain
```

- If `git branch --show-current` prints nothing, HEAD is detached. Stop and tell the user.
- If `git status --long` shows "rebase in progress" or "interactive rebase in progress", do not start another rebase. Ask the user whether to continue or to abort it. To continue, go to step 7. To abort, run `git rebase --abort`.
- If it shows a merge, a cherry-pick, a revert, or an am session in progress, stop and tell the user.
- If `git status --porcelain` shows staged or unstaged changes to tracked files, stop. Ask the user whether to commit them or to stash them. Do not stash them yourself. Untracked files (lines that start with `??`) do not block a rebase.

### 2. Read the repository rules

Look for a rule on how to update a branch, in `CONTRIBUTING.md` or in the pull request template. Some repositories ask for a merge, not a rebase. If a repository rule is different from this skill, tell the user and use the repository rule.

### 3. Find the remote and the default branch

The remote is the one that holds the default branch. The upstream of the current branch is usually the remote copy of the same feature branch. Do not rebase onto it.

```bash
git config --get branch.<branch>.remote
git remote
```

- Use the remote from the first command. If it prints nothing and there is one remote, use that remote.
- If there are several remotes and one of them is named `upstream`, ask the user which remote holds the default branch. The user may work in a fork.
- If you cannot choose, ask the user.

Read the default branch from the remote:

```bash
git ls-remote --symref <remote> HEAD
```

The first line starts with `ref: refs/heads/` and the name of the default branch, for example `ref: refs/heads/main`. A tab and the word `HEAD` follow the name. If the command fails, for example because the remote is not reachable, read the local record. It can be out of date:

```bash
git symbolic-ref --short refs/remotes/<remote>/HEAD
```

This prints a name such as `origin/main`. If both commands fail, ask the user. Do not assume that `main` or `master` exists.

If the current branch is the default branch, stop. Do not rebase the default branch.

### 4. Fetch the default branch

```bash
git fetch <remote> <default-branch>
```

If the fetch fails, tell the user. Ask if they want to continue with the remote-tracking branch that already exists. Do not do this without an answer.

`git fetch <remote> <branch>` updates `<remote>/<branch>` only if the fetch refspec of the remote covers that branch. A single-branch clone may not cover it. Check that the ref is current:

```bash
git rev-parse FETCH_HEAD
git rev-parse <remote>/<default-branch>
```

The two commands must print the same hash. Use `<remote>/<default-branch>` as the base in the next steps. If the hashes differ, or the second command fails, use `FETCH_HEAD` as the base, and say so in the report.

### 5. Check what the rebase will do

```bash
git rev-parse HEAD
git merge-base --is-ancestor <base> HEAD
git log --oneline <base>..HEAD
git rev-list --merges <base>..HEAD
```

- Keep the hash from the first command. It is the old tip of the branch.
- If the second command exits with status 0, the branch already contains the base. Tell the user that there is nothing to rebase, and stop.
- The third command lists the commits that the rebase replays.
- If the fourth command prints a hash, the branch has merge commits. A plain rebase drops merge commits and makes the history linear. Tell the user. Ask whether to continue, to keep the merge commits with `--rebase-merges`, or to stop. Do not choose for the user.

Tell the user which branch you rebase onto which base, and how many commits it replays.

### 6. Rebase

```bash
git rebase --no-autostash <base>
```

`--no-autostash` stops Git from stashing the changes of the user, in case `rebase.autoStash` is set. Do not use `-i`, `--interactive`, or `--root`. They wait for an editor.

If Git finishes without a conflict, go to step 8.

### 7. Handle conflicts

If the rebase stops with a conflict, the rebase is paused. Find the state and the unmerged files:

```bash
git status --long
git diff --name-only --diff-filter=U --no-relative
```

During a rebase the two sides are swapped. "Ours" is the base branch with the commits that Git has already replayed. "Theirs" is the commit of the user that Git is replaying now. Do not use `git checkout --ours`, `git checkout --theirs`, or `-X ours` and `-X theirs` unless you checked this.

- Resolve a file yourself only if it is a text file and the right result is clear. Otherwise ask the user how to resolve it.
- Ask the user about every other kind of conflict: a file that one side deleted, a rename, a binary file, and a submodule.
- Do not leave conflict markers in a file.

After you edit a file, check it and stage it:

```bash
git diff --check -- path/to/file1 path/to/file2
git add -- path/to/file1 path/to/file2
```

Stage the files only if `git diff --check` finds no "leftover conflict marker" line. Then continue. The option `-c core.editor=true` keeps Git from opening an editor for the commit message. It applies to this one command and does not change the configuration:

```bash
git -c core.editor=true rebase --continue
```

If the rebase stops again, repeat this step for the next commit.

- If Git says that a commit has no changes left, the commit became empty. Ask the user. Run `git rebase --skip` only if the user agrees.
- If you cannot finish, tell the user and ask. Run `git rebase --abort` only if the user wants it. It restores the branch to the state before the rebase.
- Never use `git reset --hard`, `git clean`, or `git checkout -- .` to finish a rebase.

### 8. Offer to run the checks

Look for the validation steps of the repository, for example in `CONTRIBUTING.md`, the pre-commit configuration, or the lint and test scripts. Ask the user whether to run them. If the user agrees, run them and report the results. Do not skip or disable hooks.

### 9. Report

```bash
git status --long
git log --oneline <base>..HEAD
```

Tell the user:

- The branch, and the base that it now sits on (the name, and the short hash).
- The number of commits that were replayed, and the files that had conflicts.
- The results of the checks, if you ran them.
- The old tip from step 5. The user can find the branch before the rebase with `git reflog`.
- If the branch was pushed before, that it now differs from its remote copy. The user needs a force push to publish it, for example `git push --force-with-lease`. Do not run it yourself.

## Safety Rules

- Do not change the Git configuration.
- Do not stash, reset, clean, or discard the changes of the user without asking.
- Do not rebase the default branch. Do not rebase onto a local `main` or `master`. Rebase onto the fetched remote branch.
- Do not use interactive rebase, and do not squash, reword, or reorder commits.
- Do not use `--no-verify`, and do not disable hooks.
- Do not push or force push. Tell the user when a push is needed.
