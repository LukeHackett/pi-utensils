# Delivery

This file covers what happens after the user accepts the plan: the branch, the steps with their commits, and the pull request.

## Issue footers

Every commit refers to the issue. `<ISSUE>` is `#<ISSUE_NUMBER>`, or `<OWNER>/<REPO>#<ISSUE_NUMBER>` if the issue is in another repository than the checkout.

| Commit                    | Footer           |
| ------------------------- | ---------------- |
| Every commit but the last | `Refs: <ISSUE>`  |
| The last commit           | `Closes <ISSUE>` |

- Write `Closes` with no colon. This is the form that GitHub documents for closing keywords.
- If the plan has one step, that commit has `Closes <ISSUE>` only.
- GitHub closes the issue only when the pull request body, or a commit that is merged into the default branch, has a closing keyword. A footer on a commit of a feature branch does nothing until it is merged. This is why the pull request body must also hold the keyword (see below).

## Choose the branch

Do this before any edit.

1. Check that the working tree is clean:

   ```bash
   git status --porcelain
   ```

   If anything is listed, stop. Tell the user, and ask whether to commit it first (the `git-commit` skill can do this) or to stash it. Do not continue until the tree is clean.

2. Find the current branch and the default branch:

   ```bash
   git branch --show-current
   gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name'
   ```

   If the first command prints nothing, `HEAD` is detached. Stop and ask the user to switch to a branch.

3. Ask the user: "Use the current branch `<branch>`, or create a new one?"
   - If the current branch is the default branch, warn that the commits would go straight onto it and that a pull request would not be possible. Recommend a new branch.
   - **Current branch**: continue on it.
   - **New branch**: use the `git-branch` skill. Give it the issue as the hint for the type and the description, for example "fix for issue 42: cap the retry delay". Use the labels of the issue to choose the type (a bug is a fix, an enhancement or a feature request is a feature, anything else is a chore). Do not push the branch.

Tell the user the name of the branch that the work will go on.

## Implement one step at a time

For each step of the plan, in order:

1. **Say which step starts**, with its number and title.
2. **Test first**, where the plan says so. Write the test, run it, and check that it fails for the reason you expect. Then make the change.
3. **Make the change** that the step describes, in the files that the step lists. Change nothing else.
4. **Run the checks** of the project: the lint, build, and test commands. Find them in `package.json`, a `Makefile`, `CONTRIBUTING.md`, or the CI configuration. Run at least the tests that cover the change, and the lint if there is one.
5. **Commit the step** with the `git-commit` skill:
   - Stage only the files of this step.
   - Use the commit message from the plan.
   - Add the issue footer from the table above.
6. **Check the commit** with `git log -1 --stat`, and go to the next step.

### When to stop

Stop, report, and ask the user in these cases. Do not decide alone.

- A check fails after the change. Show the failure. Do not commit the step, do not weaken or skip a test to make it pass, and do not use `--no-verify`.
- The work needs to depart from the plan: another file, a different approach, or an extra step. Explain why, and propose the change to the plan. Continue only if the user agrees, and show the updated plan.
- Something that the plan assumed turns out to be false (an assumption fails).

If the user asks you to continue after a stop, continue from the step that stopped. Do not repeat the steps that are committed.

### After the last step

Summarize the work: the branch, and one line for each commit with its message. Remind the user which commit closes the issue.

## Raise a pull request

After the last commit, ask the user: "Do you want me to raise a pull request?"

- If the user says **no**, stop. Tell the user that the commits stay on the branch and that `/gh-raise-pr` raises a pull request later. The branch is not pushed.
- If the current branch is the default branch, a pull request is not possible. Say so, and stop.
- If the user says **yes**:
  1. Tell the user that the `gh-raise-pr` skill pushes the branch to `origin` and opens the pull request in the browser, so that they can review it before they submit it.
  2. Use the `gh-raise-pr` skill.
  3. The description must contain the closing keyword of the last commit on its own line, `Closes <ISSUE>`, so that GitHub closes the issue when the pull request is merged. The `gh-raise-pr` skill adds it when a commit holds a closing keyword. Check that the description that it wrote has the line. If it does not, add it.
  4. Share the pull request URL. Remind the user to check the `Closes <ISSUE>` line in the description before they submit.

Do not merge the pull request. Do not close the issue yourself.
