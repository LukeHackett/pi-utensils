# security-review

`security-review` reviews code the way a security researcher does. It finds where untrusted input enters, follows it to the places where it can do harm, and reports the problems that an attacker can use.

## Use it when

You ask for a security review, a vulnerability scan, or an audit of code, a branch, or a pull request. For example: "is this code secure?", "check for SQL injection", or "look for hardcoded secrets".

## What it does

- Audits dependencies, and looks for secrets and risky CI or configuration.
- Traces untrusted data to dangerous sinks, covering injection, access control, data and cryptography, and business logic problems.
- Checks each finding before reporting it, and rates it by severity (critical to info) and by confidence.
- Writes the report in its reply, and saves it to a file only if you ask.
- Proposes patches without applying them.

It covers JavaScript, TypeScript, Python, Java, PHP, Go, Ruby, and Rust in depth, and other languages by general category. It does not run the application or try exploits.

## Requirements

Git and a shell. It uses these tools when they are installed: gitleaks or trufflehog, osv-scanner, ripgrep, zizmor, and the audit tool of the ecosystem, such as `npm audit`.

## Not for

A general code review, penetration testing of live systems, or applying fixes you have not approved.

## More detail

See the [SKILL.md](../../../skills/security-review/SKILL.md) file.
