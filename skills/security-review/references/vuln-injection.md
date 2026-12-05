# Injection

Each section lists what to look for, how to tell a real problem from a safe use, and what to check next. The code samples show the shape of a problem. They are not search strings.

## SQL injection

Look for:

- String concatenation or interpolation in a query: `"SELECT ... " + id`, `` `... ${id}` ``, `f"... {id}"`, `"..." % id`.
- Raw query APIs that receive variables: `.query()`, `.execute()`, `.raw()`, `whereRaw()`, `orderByRaw()`, `createNativeQuery()`.
- Second-order injection: a value is stored safely, then read and used in a query later.
- A table name, column name, or sort direction from the user. Placeholders cannot protect these. Only an allowlist can.

```js
// VULNERABLE
db.query(`SELECT * FROM users WHERE id = ${req.params.id}`)
// SAFE
db.query('SELECT * FROM users WHERE id = ?', [req.params.id])
```

## Cross-site scripting (XSS)

Look for user data in:

- `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, jQuery `.html()`.
- `dangerouslySetInnerHTML` (React), `bypassSecurityTrust*` (Angular), `v-html` (Vue), `{{{ x }}}` (Handlebars), `!{x}` (Pug), `|safe` or `autoescape off` (Jinja, Django), `raw` or `html_safe` (Rails, ERB).
- `href` or `src` attributes, where `javascript:` URLs run code.
- DOM sources that reach a sink: `location.hash`, `document.referrer`, `window.name`, `postMessage` data without an origin check.

React, Angular, and Vue escape output by default. A finding exists only where the code turns that off. Check whether the value is sanitized with a maintained library such as DOMPurify.

## Command injection

Look for a shell that receives user input: `exec`, `execSync`, `spawn` with `shell: true` or `sh -c`, Python `os.system` and `subprocess` with `shell=True`, PHP `exec`, `system`, `passthru`, and the backtick operator, Ruby backticks and `system` with one string, Go `exec.Command("sh", "-c", ...)`.

Passing arguments as an array without a shell removes the shell risk. Still check for argument injection: a value that starts with `-` can be read as an option, and Java's `Runtime.exec(String)` splits one string on spaces, so extra arguments can be added. Use `--`, a list of arguments, or an allowlist.

## Server-side request forgery (SSRF)

Look for an outgoing HTTP request where the user controls the URL or the host: webhooks, URL previews, image or avatar fetching, PDF and screenshot generators, import from URL, and OAuth or OIDC discovery.

Targets that matter: cloud metadata services (`169.254.169.254` and its IPv6 and hostname forms), `localhost`, private ranges, and internal service names.

A check on the URL string is not enough. Redirects, DNS names that resolve to private addresses, DNS rebinding, and alternative IP notations (`0x7f.1`, `2130706433`) bypass it. A good defence resolves the name, checks the address, and connects to that address, with redirects off or checked again. An allowlist of hosts is better.

## Other injection

- **Template injection**: user input in the template source, for example `render_template_string(f"...{name}")`, not as a template variable.
- **Header injection and log injection**: unfiltered newlines in a header value or in a log line.
- **LDAP, XPath, NoSQL**: query objects built from request bodies, for example `{ "$ne": null }` in a Mongo filter.
- **Regular expression denial of service**: a nested quantifier that runs on user input, for example `(a+)+`.
