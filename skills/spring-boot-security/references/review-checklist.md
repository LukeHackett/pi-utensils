# Security review checklist (common mistakes)

## Configuration

- [ ] Lambda DSL and `requestMatchers` only; no `WebSecurityConfigurerAdapter`, `authorizeRequests`, `antMatchers`, `and()` (removed in Security 7).
- [ ] Deny by default (`anyRequest().authenticated()`), specific matchers first, narrow `permitAll`.
- [ ] `/error` is permitted in every chain, and a real error on a public endpoint keeps its status.
- [ ] With several chains: the last has no `securityMatcher`, `@Order` values are explicit, no request matches no chain.
- [ ] No default Boot user in production (`spring.security.user.*` unused); a resource-server or client starter on the classpath means an explicit `UserDetailsService` if form login is wanted.

## Authentication

- [ ] JWT issuer, audience, expiry (and `typ` when the IdP sets it) validated; algorithms pinned (`jws-algorithms`); roles/scopes mapped intentionally.
- [ ] A custom `JwtDecoder` bean is justified: it disables Boot's `audiences` and validator beans, and must not call the issuer eagerly (`SupplierJwtDecoder`).
- [ ] Multiple issuers use an allow-list (`fromTrustedIssuers`), never "any issuer".
- [ ] Passwords use the delegating encoder; `JdbcUserDetailsManager.setEnableUpdatePassword(true)` if hashes should upgrade; breached-password check considered.
- [ ] Login and token endpoints are rate limited; unknown user and wrong password look the same.
- [ ] OIDC/OAuth2 clients use the authorization code flow with PKCE; secrets from the environment; outbound calls use client credentials or a user-bound client, not the inbound token.
- [ ] A self-hosted authorization server has persistent signing keys, JDBC-backed state and hashed client secrets.

## Authorization

- [ ] `@EnableMethodSecurity` present; `@PreAuthorize` only on proxied, non-self-invoked methods.
- [ ] SpEL bean rules call a public bean with public methods.
- [ ] No catch-all `@ExceptionHandler` turning `AccessDeniedException` into 500; security exceptions are rethrown.
- [ ] Spring Data query filters are not the only access check for lookups by id.

## Web protections

- [ ] CSRF stays on for cookie-authenticated apps (`csrf.spa()` for SPAs); disabled only for stateless bearer APIs.
- [ ] CORS lists explicit origins (no `*` with credentials); preflight tested.
- [ ] Session cookies `Secure`, `HttpOnly`, `SameSite`; a shared session store for multiple instances.
- [ ] Headers: CSP, HSTS, `Referrer-Policy` set; `headers.disable()` never used.
- [ ] HTTPS enforced (`redirectToHttps` or at the proxy) and `server.forward-headers-strategy` set behind a proxy.

## Operations

- [ ] Actuator limited and secured (no public `env`, `heapdump`, `threaddump`, `shutdown`, `loggers`), with a catch-all chain behind the Actuator chain.
- [ ] `SecurityContext` propagated to `@Async` and virtual-thread work, or the work has an explicit identity.
- [ ] Authentication failures are logged with username and reason, never with the password or token; events cover all failure types.

## Tests

- [ ] 401, 403, success and CSRF covered for new endpoints; method-security denial asserted; one real-server test for the error path.
