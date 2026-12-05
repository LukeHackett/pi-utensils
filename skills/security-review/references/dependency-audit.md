# Dependency Audit

Use the audit tool of the ecosystem. It reads a current advisory database. A list of vulnerable versions in this file would be out of date within weeks.

## Before you run a tool

- Check that it is installed with `command -v <tool>`. Do not install it. If it is missing, say in the report which tool would have given a better result.
- Audit tools send package names and versions to an advisory service. That is normal, but mention it when the project is private.
- Some tools run project code. A Maven or a Gradle build executes plugins and scripts from the repository, and `pip-audit` can build packages to resolve them. The repository is untrusted input, so run these only when the user agrees. Prefer `osv-scanner`, which reads the lock files and runs nothing.
- Do not run a command that changes the project, such as `npm audit fix`. A tool that writes a report or a cache outside the project is fine.

## Tools by ecosystem

| Ecosystem | Command | Notes |
| --------- | ------- | ----- |
| Any | `osv-scanner scan source -r .` | Reads most lock files. Runs no project code. Use it first. |
| Node.js (npm) | `npm audit --json` and `npm audit --omit=dev --json` | Needs `package-lock.json`. Without one, do not create it: report "not checked". |
| Node.js (pnpm, Yarn) | `pnpm audit --json`, `yarn npm audit --json` (Yarn Berry), `yarn audit --json` (Yarn 1) | Need the lock file. |
| Python | `pip-audit --no-deps --disable-pip -r requirements.txt` | The requirements must be pinned or hashed. Otherwise `pip-audit` resolves them, and that can run build code. |
| Rust | `cargo audit` | Reads `Cargo.lock`. |
| Go | `govulncheck ./...` | Reports only the vulnerable code that the project reaches. Needs the Go toolchain and the module source. |
| Ruby | `bundle audit check` | Reads `Gemfile.lock`. |
| PHP | `composer audit` | Reads `composer.lock`. |
| Java | `osv-scanner` on `pom.xml` or the Gradle lock file | The OWASP dependency-check plugins run the build. Use them only with the user's agreement. |

`npm audit` also reports vulnerabilities in development dependencies. Those are usually less serious than in production dependencies. Say which kind each one is.

## Interpret the output

- Report the package, the installed version, the advisory ID, the fixed version, and whether the dependency is direct or transitive.
- Check whether the vulnerable function is reachable from this project. A `govulncheck` result has this information. For the others, read the advisory and search the code for the vulnerable API. Lower the severity when the code does not use it.
- A tool rates severity for the average user. Rate it again with the threat model from step 1.

## When no tool is available

Read the lock file and the manifest. Report only what you can see from them, with LOW confidence, and write "not checked against an advisory database" in the summary. Do not name a CVE that you remember from training data, unless the user gave you the advisory.

## Red flags in any ecosystem

These do not need an advisory database.

- A dependency that its maintainer has deprecated with a security notice.
- A package with no release for more than two years that handles untrusted input, parses files, or does cryptography. Rate this INFO unless there is an advisory.
- A name that differs by one character from a popular package, for example `1odash` for `lodash`. This is typosquatting.
- A dependency from a Git URL, a tarball URL, or a branch name, instead of a registry version.
- A manifest without a lock file in an application, or a lock file that the manifest does not match.
- Install scripts (`preinstall`, `postinstall`, `setup.py` code) that download or run code from the network.
- A registry or an index URL that points to a host that the organization does not own.
- A GitHub Action referenced by a tag or branch, not by a commit SHA, in a workflow with write permissions or access to secrets.
