# Security Report Format

Use this format for the report in step 8. Write it as Markdown. Do not use box drawing or emoji.

## Structure

````markdown
# Security Review: <project name or path>

- **Date**: <the output of `date +%F`>
- **Scope**: <files and directories reviewed>
- **Languages and frameworks**: <list>
- **Threat model**: <two or three lines from step 1>

## Summary

| Severity | Findings |
| -------- | -------- |
| CRITICAL | <n> |
| HIGH     | <n> |
| MEDIUM   | <n> |
| LOW      | <n> |
| INFO     | <n> |

Dependencies: <n> vulnerable packages, or "not checked: <reason>".
Secrets: <n> exposed credentials, or "not checked: <reason>".

## Findings

### <Category, for example Injection>

#### [SEVERITY] <Vulnerability type> in `<path>:<line>`

- **Confidence**: HIGH | MEDIUM | LOW
- **Reference**: <CWE identifier from the table below, and OWASP category if you are sure>

**Code** (redact secrets)

```js
const query = `SELECT * FROM users WHERE id = ${req.params.id}`;
```

**Risk**: What an attacker can do, in plain words, with an example input.

**Fix**: What to change, in one or two sentences. For CRITICAL and HIGH findings, add "See Patch <n>".

## Dependencies

| Package | Version | Advisory | Severity | Fixed in |
| ------- | ------- | -------- | -------- | -------- |

## Secrets

For each secret: the file and the line, the type of secret, the value as `[redacted]`, and the actions to take. Always include the revocation step, and a check of the Git history. Do not write a patch that shows the value.

## Patches

### Patch 1: <title> (`<path>`)

```diff
-const query = `SELECT * FROM users WHERE id = ${req.params.id}`;
-db.execute(query);
+// Use a parameterized query so the id is never parsed as SQL.
+db.execute('SELECT * FROM users WHERE id = ?', [req.params.id]);
```

Why: <one sentence>. Behavior change: <none, or what changes>.

Nothing has been changed. Review each patch before you apply it.

## Coverage

- **Reviewed**: <what you read, and which steps you ran>
- **Not reviewed**: <what you skipped, and why>
- **Tools used**: <tools and their versions, or "none installed">
- **Limits**: This is a review of the code. It does not run the software, so it cannot find every problem that depends on the runtime configuration or the deployment. Dynamic testing finds the rest.
````

## CWE identifiers

Use these identifiers. Do not write a CWE number that is not here, unless you are certain of it.

| Problem | CWE |
| ------- | --- |
| SQL injection | CWE-89 |
| Cross-site scripting | CWE-79 |
| OS command injection | CWE-78 |
| Template injection | CWE-1336 |
| Server-side request forgery | CWE-918 |
| Path traversal | CWE-22 |
| Missing authentication | CWE-306 |
| Missing authorization | CWE-862 |
| IDOR (user-controlled key) | CWE-639 |
| Mass assignment | CWE-915 |
| Cross-site request forgery | CWE-352 |
| Open redirect | CWE-601 |
| Insecure deserialization | CWE-502 |
| XML external entities | CWE-611 |
| Hardcoded credentials | CWE-798 |
| Sensitive data in logs | CWE-532 |
| Weak cryptographic algorithm | CWE-327 |
| Weak random values | CWE-338 |
| Missing certificate validation | CWE-295 |
| Race condition (TOCTOU) | CWE-367 |
| Missing rate limit | CWE-770 |

## Confidence

Give every finding a confidence rating.

| Confidence | Use it when |
| ---------- | ----------- |
| HIGH | The flaw is clear, nothing in the code prevents it, and you traced the path from the input to the sink. |
| MEDIUM | The flaw is likely, but it depends on the configuration, on the deployment, or on a call path that you could not trace in full. Say what you could not see. |
| LOW | The code looks suspicious and could be a false positive. A person needs to look at it. |

## Rules for findings

- Give the file path, the line, and the exact code. Keep the snippet short.
- Describe the risk in terms of what the attacker gains. Do not only name the category.
- Redact secrets in every snippet, diff, and command output.
- One finding for each root cause. If the same mistake appears in twenty handlers, report it once and list the locations.
- Do not add counts for lines scanned or for how long the review took. You cannot measure them.
