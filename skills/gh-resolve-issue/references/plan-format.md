# Plan format

The plan is shown in chat. Do not save it to a file, and do not edit any file while you plan.

## Layout

Use these sections, in this order:

| Section            | Content                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| **Understanding**  | Two or three sentences: the problem, the expected result, and any limit that the comments add.                   |
| **Assumptions**    | What the plan takes as true without proof. Number them A1, A2, and so on. Write "None" if there are none.        |
| **Spike findings** | One line for each spike, with the finding and the effect on the plan. Leave this section out if there were none. |
| **Steps**          | The ordered steps. See below.                                                                                    |
| **Risks**          | What could go wrong, and how the plan limits it. Write "None known" if there are none.                           |
| **Out of scope**   | Related work that the plan does not do, so that the user can see the limit.                                      |

## Steps

Write each step as a block:

```text
Step 2: Cap the retry delay
Objective: Stop the delay from growing without a limit.
Files: src/client.ts, src/client.test.ts
Tests: Add a test that checks the delay never exceeds 30 seconds. It fails first, and passes after the change.
Commit: fix(client): cap the retry delay
```

- **Objective**: what is true after the step, in one sentence.
- **Files**: the files that the step adds or changes.
- **Tests**: the tests that the step adds or changes, and how to check the step. Write "none" only if the project has no tests for this kind of change, and say why.
- **Commit**: the first line of the commit message, in the Conventional Commits format. Do not write the issue footers here. The skill adds them when it commits.

Rules for steps:

- One step is one commit. Keep each step small enough to review on its own.
- Each step leaves the project working. Do not plan a step that breaks the build or the tests, to fix them in a later step.
- Prefer test-first where the project has tests: the step adds a test that fails, then the change that makes it pass.
- Order the steps so that each step builds on the ones before it.
- Plan only what the issue needs. Put anything else under **Out of scope**.

## Ask for review

End the plan with the choices of the user:

- **Accept** the plan.
- **Reject** the plan.
- **Alter** the plan, with the syntax below.

## Review decisions

| Decision   | What happens                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------- |
| **Accept** | The user agrees to the plan. Go to the branch question. Nothing has been changed before this point. |
| **Reject** | Ask what to change, and re-plan. If the user wants to stop, stop. Do not change anything.           |
| **Alter**  | Update the plan as asked, show the whole plan again, and ask again.                                 |

Agreement must be clear. "Accept", "yes, go ahead", and "looks good" are agreement. Silence, a question, or a comment about one step is not.

## Alter syntax

The user can write changes in plain language. Accept these forms, and anything that clearly means the same:

| User writes                    | Result                                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `drop 3`                       | Remove step 3. Check that the later steps still make sense, and say if they do not.          |
| `3 = change: use a helper`     | Replace the description of step 3 with the text after the colon. Update its files and tests. |
| `add after 2: update the docs` | Add a new step after step 2.                                                                 |
| `move 4 before 2`              | Reorder the steps. Check that each step still builds on the ones before it.                  |
| `A1 = the API is v2`           | Correct assumption A1. Update every step that depends on it.                                 |
| `spike: does the cache work?`  | Run one more spike on that question, then update the plan. Ask first if it is a fourth.      |
| `more detail on 3`             | Explain step 3 further. The plan does not change.                                            |

- The text of the user replaces the earlier text of that step or assumption. Do not blend the two.
- If a change is unclear, ask one question. Do not guess.
- After each change, show the whole plan again. Mark the lines that changed, for example with "(changed)".
- Repeat until the user accepts or rejects the plan.
