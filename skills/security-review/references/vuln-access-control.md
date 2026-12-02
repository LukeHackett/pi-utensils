# Authentication and Access Control

Each section lists what to look for, how to tell a real problem from a safe use, and what to check next. The code samples show the shape of a problem. They are not search strings.

## Missing authentication

Look for sensitive routes without the authentication middleware. Check the order: a route that is registered before `app.use(auth)` is public. Check debug, health, metrics, admin, and documentation endpoints, and GraphQL resolvers and WebSocket handlers, where each field or message needs its own check.

## Broken object-level authorization (BOLA, IDOR)

Look for an identifier from the request that loads an object without a check that the current user may access it.

```js
// VULNERABLE: any logged-in user can read any document
const doc = await Document.findById(req.params.id)
// SAFE: the query includes the owner
const doc = await Document.findOne({ _id: req.params.id, owner: req.user.id })
if (!doc) return res.sendStatus(404)
```

Also check the function level (a normal user calls an admin action) and the property level (a user changes `role` or `isAdmin`). Mass assignment is the usual cause of the second case: `User.update(req.body)`, a Spring `@ModelAttribute` bound to an entity, a Rails `permit!` or `to_unsafe_h`, or a `permit` list that includes `role` or `admin`. Use an allowlist of the fields that the user may set.

## Webhooks, OAuth, and multi-tenancy

- **Webhooks**: an incoming webhook handler that does not verify the signature of the sender, or compares it with `==`. Check the timestamp, to stop replays.
- **OAuth and OIDC**: a missing or unchecked `state` parameter, no PKCE for public clients, a `redirect_uri` that is matched by prefix or by pattern, tokens in URLs, and an ID token whose `aud` and `iss` are not checked.
- **Host header**: a password reset or invitation link that is built from the `Host` or `X-Forwarded-Host` header. An attacker can send the link to their own domain.
- **Multi-tenancy**: a query that does not filter on the tenant, a cache key without the tenant, and a background job that runs without a tenant context. Each is a cross-tenant data leak.

## Sessions and tokens

- **JWT**: `jwt.decode` used where `jwt.verify` is needed. A missing `algorithms` list, which allows `none` or an RS256 to HS256 downgrade. A weak or hardcoded secret. No check of `exp`, `aud`, or `iss`.
- **Cookies**: a session cookie without `HttpOnly`, `Secure`, or `SameSite`. A session ID that does not change after login (session fixation). A session that survives logout or a password change.
- **Password reset and login**: a reset token that is guessable, does not expire, or can be used twice. Different responses for a known and an unknown user (user enumeration). No rate limit or lockout.
- **Token storage**: a long-lived token in `localStorage` is readable by any XSS.

## CSRF

A state-changing request that is authenticated only by a cookie needs a CSRF token or `SameSite=Lax` or `Strict`. APIs that read a bearer token from a header are not open to CSRF.

## Open redirect

A redirect to a URL from the request (`redirect_to params[:url]`, `res.redirect(req.query.next)`) helps phishing and token theft in OAuth flows. Check that the target is a relative path or on an allowlist. A prefix check on the string is not enough (`//evil.example`, `https://good.example.evil.example`).

## CORS

Flag `Access-Control-Allow-Origin` that reflects the request's `Origin` together with `Allow-Credentials: true`. A wildcard origin with credentials is rejected by browsers, but a reflected origin is not.
