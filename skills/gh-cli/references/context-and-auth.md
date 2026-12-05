# Context, Authentication, and Failures

Check who you are, which repository you target, and whether `gh` can reach it, before you run any other command. All commands here only read data.

## Check Authentication

```bash
gh auth status
```

- Exit code `0` means every known account is usable. Exit code `1` means at least one has a problem, and the details are on stderr.
- `gh auth status --json hosts` always exits with `0`, even when authentication is broken. Do not use it to test for success. Use the plain command and read the exit code.
- Check one host only with `gh auth status --hostname <HOST>`. Add `--active` to show only the active account.
- Do not use `--show-token`. It prints the secret into the log.
- If authentication fails, stop and ask the user to run `gh auth login`. Do not run it yourself, because it needs a person at a terminal.
- `GH_TOKEN` (or `GITHUB_TOKEN`) replaces the stored credentials for `github.com`. `GH_ENTERPRISE_TOKEN` does the same for a GitHub Enterprise Server host. When one of them is set, `gh auth status` reports on that token.

Find the signed-in user:

```bash
gh api user --jq '.login'
```

## Resolve the Repository

Inside a Git checkout, `gh` reads the repository from the remotes:

```bash
gh repo view --json nameWithOwner,defaultBranchRef,viewerPermission \
  --jq '"\(.nameWithOwner) \(.defaultBranchRef.name) \(.viewerPermission)"'
```

`viewerPermission` is one of `ADMIN`, `MAINTAIN`, `WRITE`, `TRIAGE`, `READ`. Check it before you try a change, for example a push, a merge, or a release.

Outside a checkout, or for a repository that is not the current one, pass the repository as an argument. `gh repo view` takes it as a positional argument, not as `--repo`:

```bash
gh repo view OWNER/REPO --json nameWithOwner,defaultBranchRef --jq '"\(.nameWithOwner) \(.defaultBranchRef.name)"'
```

Then target that repository on every later command:

```bash
gh pr list --repo OWNER/REPO --json number,title
```

Set `GH_REPO` once to apply it to the commands that accept `--repo`, and to the `{owner}` and `{repo}` placeholders of `gh api`:

```bash
export GH_REPO=OWNER/REPO
```

`gh repo view` does not read `GH_REPO`. Pass the repository to it as an argument.

If the user gives a URL such as `https://github.com/OWNER/REPO/pull/42`, take the owner, the repository, and the number from the URL, and pass them explicitly.

## Other GitHub Hosts

For GitHub Enterprise Server, or any host other than `github.com`:

- Write the repository as `HOST/OWNER/REPO` in `--repo` and `GH_REPO`.
- Set `GH_HOST=<HOST>` for commands that cannot infer the host.
- Pass `--hostname <HOST>` to `gh api`.
- Provide a token with `GH_ENTERPRISE_TOKEN`, or sign in with `gh auth login --hostname <HOST>`.

## Check the Rate Limit

```bash
gh api rate_limit --jq '.resources.core'
```

The result has `limit`, `remaining`, `used`, and `reset`. `reset` is a Unix time in seconds. The `graphql` and `search` buckets have their own limits:

```bash
gh api rate_limit --jq '.resources | {core, graphql, search}'
```

Reading the rate limit does not use up any of it.

## Failures

| Symptom                                           | Likely cause                                        | What to do                                                                                        |
| ------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Exit code `4`, or `gh auth login` in the message  | No credentials, or the token has expired            | Stop. Ask the user to run `gh auth login`.                                                        |
| `HTTP 404` or `Could not resolve to a Repository` | The name is wrong, or the token cannot see it       | Check the spelling and the owner. Run `gh auth status`. Private repositories look like a 404.     |
| `HTTP 403` with `rate limit`                      | The rate limit is used up                           | Stop and report the `reset` time from `gh api rate_limit`. Do not retry in a loop.                |
| `HTTP 403` without `rate limit`                   | The token lacks a scope, or SSO needs authorisation | Report the message. Ask the user to run `gh auth refresh -s <scope>` or authorise the token.      |
| `HTTP 422`                                        | The request is valid JSON, but GitHub rejected it   | Read the `errors` in the response. Fix the input. Common causes are a missing or duplicate value. |
| `failed to run git: fatal: not a git repository`  | `gh` needs a checkout and none was found            | Pass the repository explicitly, as in the section above.                                          |

## Pitfalls

- A `404` does not prove that an item is missing. Check access before you tell the user that it does not exist.
- Do not retry a failed command unchanged. Change the input, or stop and report.
- `gh` can print an update notice on stderr. Set `GH_NO_UPDATE_NOTIFIER=1` so that it does not mix with output that you parse.
- When a command behaves in a way that you cannot explain, set `GH_DEBUG=api` and run it once. It logs the HTTP traffic to stderr. Remove it afterwards, because the log can contain sensitive data.
