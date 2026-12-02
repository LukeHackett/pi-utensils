# CI/CD and Configuration

Each section lists what to look for, how to tell a real problem from a safe use, and what to check next. The code samples show the shape of a problem. They are not search strings.

## GitHub Actions

```yaml
# VULNERABLE: expression injection. The title is controlled by the attacker,
# and the expression is inserted into the script before the shell runs it.
- run: echo "${{ github.event.pull_request.title }}"

# SAFE: pass the value through an environment variable
- run: echo "$TITLE"
  env:
    TITLE: ${{ github.event.pull_request.title }}
```

- Untrusted fields in expressions: `github.event.issue.title`, `github.event.issue.body`, `github.event.pull_request.title`, `github.event.pull_request.head.ref`, `github.event.comment.body`, `github.head_ref`, and commit messages and author names.
- `pull_request_target` or `workflow_run` together with a checkout of the pull request's code. This runs untrusted code with access to secrets and a write token.
- `permissions: write-all`, or a workflow with no `permissions` block on a repository whose default token is permissive.
- An Action that is referenced by a tag or a branch instead of a commit SHA, when the job has secrets or write access.
- Cache keys or artifacts that a less trusted workflow can write and a more trusted workflow reads.

`zizmor` and `actionlint` find many of these. Use them when they are installed.

## Other configuration

- Debug mode, default credentials, and verbose errors enabled in production configuration.
- Management endpoints exposed without authentication, for example Spring Boot Actuator or a framework debug console.
- Containers that run as root, privileged containers, and mounted Docker sockets.
- Overly broad cloud permissions (`"Action": "*"`, `"Resource": "*"`), public storage buckets, and open security groups.
- Secrets in CI files, Dockerfiles, and infrastructure code. See [secret-patterns.md](secret-patterns.md).
