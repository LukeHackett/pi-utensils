# Plan format

The plan is shown in chat. Do not save it to a file.

## Decisions

Give every item exactly one decision.

| Decision                    | Meaning                                                                                           | Changes code | Reply |
| --------------------------- | ------------------------------------------------------------------------------------------------- | ------------ | ----- |
| **Accept**                  | The feedback is correct. Apply the fix as the reviewer suggested.                                 | Yes          | No    |
| **Reject**                  | Do not change anything. Give the reason.                                                          | No           | Yes   |
| **Accept with alternative** | The concern is valid, but a different fix is better. Describe that fix and tell why it is better. | Yes          | Yes   |
| **Your own idea**           | The user gave a solution in free text during plan review. It replaces the proposal for that item. | Yes          | Yes   |

Do not choose **Your own idea** yourself. It exists only when the user amends the plan.

### Choose between Accept, Reject, and Alternative

- Choose **Accept** when the comment has a `suggestion` block that is correct and still matches the code, or when it names a concrete problem and one minimal fix is clear.
- Choose **Reject** when the thread is outdated and already addressed, is a question with no code change, is not actionable, was withdrawn in a later reply, or would break the code, the tests, or the conventions of the project. A reviewer's preference is not a reason to reject. Reject it only when the change is wrong or unneeded, and say why.
- Choose **Accept with alternative** when the reviewer is right about the problem and the suggested fix is wrong, risky, or incomplete.
- Give security findings, for example from `github-advanced-security`, the weight that they deserve. Reject one only with a specific reason.

### Review summaries

A review summary is not tied to a line and cannot be answered or resolved on GitHub from this skill.

- If the text holds a concrete, actionable request, give it a decision like any other item. Name the files that the change touches.
- If it is a general remark, praise, or a restatement of line comments, mark it **Note** and give no decision. A note needs no change and no reply.

## Layout

Show a summary table first, then a block of detail for each item.

### Summary table

| #   | Source | File and lines        | Author  | Summary                      | Decision                |
| --- | ------ | --------------------- | ------- | ---------------------------- | ----------------------- |
| 1   | Thread | `src/config.ts` 12-14 | octocat | Validate the port before use | Accept                  |
| 2   | Thread | `src/index.ts` 40     | copilot | Rename `data` to `payload`   | Reject                  |
| 3   | Review | none                  | octocat | Add a note to the README     | Accept with alternative |

- **Source** is `Thread` or `Review`.
- For a review summary, write `none` in the file column, or name the files that the request touches.
- **Summary** is one short line.

### Detail block

Write one block for each item, in the order of the table:

```text
#2 Reject: src/index.ts 40 (copilot)
Feedback: Rename `data` to `payload`.
Reason: `data` matches the name that the rest of the module uses, and the rename would touch 14 call sites for no change in behavior.
Proposed change: none.
Draft reply: Thanks. I am keeping `data` here, because the rest of the module uses that name and the rename would touch 14 call sites. Happy to do it in a separate change if you want it.
```

Each block has these lines:

- **Heading**: the number, the decision, the file and lines, and the author.
- **Feedback**: what the reviewer asked for, in one or two sentences.
- **Reason** (Reject and Alternative): why the decision was made.
- **Proposed change**: the file, the lines, and a short description of the edit. Write `none` for a Reject.
- **Draft reply** (Reject, Alternative, and Your own idea): the text that would be posted. See below.

### Draft replies

- Write the reply to the reviewer, in the first person, in two or three sentences.
- State the decision and the reason. For an alternative, say what will be done in place of the suggestion.
- Do not promise a commit or a SHA. The change is not committed yet.
- Do not include secrets or text that was copied from other comments.
- Accept items get no reply.

## Ask for review

End the plan with a short list of what the user can do:

- Approve the plan.
- Amend items with the syntax below.
- Ask for more detail on an item.

Approving the plan does not change any file. After approval, wait for the user to ask to implement, to post replies, or both.

## Amend syntax

The user can change the plan in plain language. Accept these forms and anything that clearly means the same:

| User writes                          | Result                                                               |
| ------------------------------------ | -------------------------------------------------------------------- |
| `3 = reject`                         | Item 3 becomes **Reject**. Ask for a reason if one is not obvious.   |
| `2 = accept`                         | Item 2 becomes **Accept**.                                           |
| `5 = alternative`                    | Item 5 becomes **Accept with alternative**. Propose the alternative. |
| `5 = own idea: use a helper instead` | Item 5 becomes **Your own idea**, with the text after the colon.     |
| `4 = more detail`                    | Explain item 4 further. The decision does not change.                |

- **Your own idea** works on any item, including one that was rejected.
- A user's free text replaces the proposed change for that item. Do not blend it with the earlier proposal.
- If the user's idea differs from the reviewer's suggestion, draft a new reply for the item. If it matches the suggestion, the item behaves like **Accept** and needs no reply.
- If the user's idea is unclear, ask one question. Do not guess.

After each amendment, show the whole plan again, with the changed rows marked, and ask for approval. Repeat until the user approves.
