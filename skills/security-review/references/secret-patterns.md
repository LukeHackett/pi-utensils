# Secret and Credential Detection

Use this file in step 3. Never print a value you find. Write `[redacted]`.

## Use a scanner first

A dedicated scanner has hundreds of maintained rules and searches the Git history. The patterns below are for the files that a scanner does not cover and for the case that none is installed. Check with `command -v` before you run one. Do not install one.

```bash
# gitleaks 8.19 or later: the history, then the working tree.
# -v is needed to list the findings. --redact keeps the values out of the output.
gitleaks git -v --redact --no-banner --timeout 300 .
gitleaks dir -v --redact --no-banner --timeout 300 .
# gitleaks before 8.19
gitleaks detect -v --redact --no-banner --source .

# trufflehog: needs jq. --no-verification stops it from sending the secrets to the provider.
trufflehog git file://. --no-verification --json | jq 'del(.Raw, .RawV2)'
trufflehog filesystem . --no-verification --json | jq 'del(.Raw, .RawV2)'
```

Do not use options that verify a credential against the provider. They send the secret to a third party. For a large repository, use `--max-target-megabytes` (gitleaks) or scan only the paths in scope.

## Without a scanner

Do not print the matching lines. A line with a secret on it puts the secret in the transcript. Print the location only, with the match replaced:

```bash
rg --no-heading -n -o -r '[match]' -e '<pattern>' -g '!node_modules' -g '!*.lock'
rg -l -e '<pattern>'
```

Then read the code around the location, and describe the secret by its type.

## High-confidence patterns

These formats identify a real credential in most cases. Provider formats change, so treat a match as a lead and read the code around it.

```regex
# AWS access key ID
\b(AKIA|ASIA)[0-9A-Z]{16}\b

# AWS secret access key: only when it is within a few lines of an access key ID
(?i)aws_?secret_?(access_?)?key\s*[=:]\s*["']?[A-Za-z0-9/+=]{40}

# GitHub tokens
\bgh[pousr]_[A-Za-z0-9]{36,}\b
\bgithub_pat_[A-Za-z0-9_]{50,}\b

# OpenAI and Anthropic API keys (the first pattern must not match the second)
\bsk-(?!ant-)(proj-)?[A-Za-z0-9_-]{32,}\b
\bsk-ant-[A-Za-z0-9_-]{32,}\b

# Stripe live keys
\b(sk|rk)_live_[A-Za-z0-9]{24,}\b

# Slack tokens
\bxox[abprs]-[A-Za-z0-9-]{10,}\b

# Google API key
\bAIza[0-9A-Za-z_-]{35}\b

# SendGrid
\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b

# Private keys (not certificates: a certificate is public)
-----BEGIN ((RSA|EC|DSA|OPENSSH|PGP|ENCRYPTED) )?PRIVATE KEY( BLOCK)?-----
```

### Connection strings with a password

```regex
(mongodb(\+srv)?|postgres(ql)?|mysql|mariadb|amqps?|redis|rediss)://[^/\s:@]*:[^/\s@]+@
```

### Assignments with a secret-like name

```regex
# Quoted values: source code, JSON, YAML
(?i)["']?\w*(password|passwd|secret|api_?key|auth_?token|access_?token|private_?key|client_?secret)\w*["']?\s*[=:]\s*["'][^"'\s]{8,}["']
# Unquoted values: .env files and YAML
(?im)^\s*\w*(password|passwd|secret|api_?key|auth_?token|access_?token|private_?key|client_?secret)\w*\s*[=:]\s*[^\s"'$#{][^\s#]{7,}$
```

Read the value. A reference to another variable, a path, the name of a secret (`secretName: "my-secret-name"`), `"password"`, or `"changeme"` is not a credential. A default password in the code of a service is still a weakness (LOW to MEDIUM).

## Entropy

A long random string in an assignment can be a secret even when its name does not say so. You cannot calculate entropy by eye, so use a scanner for this. When you do not have one, look at a literal of 20 characters or more that mixes upper case, lower case, and digits, has no words in it, and is assigned to something that is used as a key, a token, or a password. Rule out these cases:

- Hashes, UUIDs, and integrity fields in lock files (`sha512-...`).
- Public keys, certificates, and key IDs.
- Minified or generated code, test data, and encoded images.
- Values that are read from the environment or from a secret store.

## Files that should not be in the repository

Check `git ls-files` for these names. A file is a finding only when it holds a secret. List the key names to find out (see the rules in SKILL.md). Do not read the values.

```text
.env  .env.*  *.pem  *.key  *.p12  *.pfx  id_rsa  id_ecdsa  id_ed25519
.pypirc  .netrc  credentials.json  service-account*.json  secrets.y*ml  secrets.json
terraform.tfstate*  .npmrc (only with _authToken)
```

Not secrets: `.env.example` and `.env.sample` with placeholders, a public `.pem` or `.crt`, a truststore, and a project `.npmrc` without a token. If a file of this kind is not in `.gitignore` and not in the repository, mention it as INFO at most.

## CI and infrastructure

### GitHub Actions

```yaml
# VULNERABLE: a literal value that should come from secrets
env:
  API_KEY: "<literal value>"
```

Expression injection and other workflow risks are in [vuln-ci-config.md](vuln-ci-config.md). Do not assume that `echo ${{ secrets.X }}` is safe because GitHub masks secrets: encoded or split values are not masked.

### Docker

```dockerfile
# VULNERABLE: stored in the image layers and in `docker history`
ENV AWS_SECRET_ACCESS_KEY=<literal value>
ARG NPM_TOKEN=<literal value>
```

Use BuildKit secret mounts (`RUN --mount=type=secret,...`) for build-time secrets.

### Terraform and other infrastructure code

```hcl
# VULNERABLE
password   = "<literal value>"
access_key = "<literal value>"
```

Also check for state files in the repository. State holds secrets in plain text.

## Placeholders that are not findings

```text
your-api-key-here    <YOUR_API_KEY>    ${API_KEY}    process.env.API_KEY
os.environ["API_KEY"]    REPLACE_ME    xxxxxxxx    sk-...
AKIAIOSFODNN7EXAMPLE (the example key in the AWS documentation)
```

## If a real secret is found

1. Tell the user to revoke and rotate it first. Removing it from the code does not make it safe, because it is in the Git history and in every clone.
2. Find the commits that touched the file without printing the value: `git log --all --oneline -- <path>`. When a scanner found it, use the commit hash from its output.
3. Check where else the secret is used, such as other repositories, CI variables, and deployed environments.
4. Remove it from the code, and load it from the environment or a secret store.
5. Rewrite the history only if the user asks. It is a destructive action, and it does not replace revocation.
