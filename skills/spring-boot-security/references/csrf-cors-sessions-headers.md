# Sessions, CSRF, CORS, headers, HTTPS

Samples ran on Boot 4.1.1 / Security 7.1.1 (MockMvc). Servlet apps; for WebFlux see [webflux](webflux.md).

## Session vs stateless

- Browser apps: default session-based (`IF_REQUIRED`), session fixation protection is on. Limit concurrent sessions with `sessionManagement(s -> s.maximumSessions(1))` if required.
- Token APIs: `SessionCreationPolicy.STATELESS`; no `JSESSIONID`, no cookie auth.
- Cookies: `server.servlet.session.cookie.secure=true`, `http-only=true`, `same-site=lax` (or `strict`). Set `server.servlet.session.timeout` deliberately.
- Multi-instance deployments need a shared session store: `spring-boot-starter-session-jdbc` or `spring-boot-starter-session-data-redis`. Security 7 serializes security objects with Jackson 3: configure session serialization with `SecurityJacksonModules.getModules(classLoader)` on a `tools.jackson.databind.json.JsonMapper.builder()` (round trip of a `UsernamePasswordAuthenticationToken` verified; Spring Session itself was not run). The Jackson 2 `SecurityJackson2Modules` are deprecated.

## CSRF

- Keep CSRF **enabled** for any app that authenticates with cookies/sessions (form login, OIDC login, HTTP Basic in a browser).
- Disable only for stateless bearer-token APIs: `csrf(csrf -> csrf.disable())`, or ignore specific paths with `csrf.ignoringRequestMatchers("/webhooks/**")` and authenticate those another way (for example an HMAC signature).
- **SPA with cookie session: `csrf(csrf -> csrf.spa())`.** It writes the `XSRF-TOKEN` cookie readable by JavaScript and accepts the raw value in `X-XSRF-TOKEN` while keeping BREACH protection for rendered tokens. Verified: the first authenticated `GET` set `XSRF-TOKEN` (not HttpOnly), a `POST` without the header got 403, and a `POST` echoing the cookie value in `X-XSRF-TOKEN` succeeded. The client must make one safe request (any `GET`) before the first unsafe one.
- Alternative: keep session-based CSRF and expose a token-fetch endpoint such as `GET /csrf` returning the resolved `CsrfToken` (`token` and `headerName`). The client fetches it on startup and again after login/logout, and sends it in the returned header name.
- Never allow state-changing `GET` requests.

## CORS

Configure CORS in Spring Security so preflight requests are answered before authorization:

```java
http.cors(Customizer.withDefaults());   // uses the CorsConfigurationSource bean

@Bean
CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration c = new CorsConfiguration();
    c.setAllowedOrigins(List.of("https://app.example.com"));
    c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    c.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-XSRF-TOKEN"));
    c.setAllowCredentials(true);   // only with explicit origins
    c.setMaxAge(3600L);
    UrlBasedCorsConfigurationSource s = new UrlBasedCorsConfigurationSource();
    s.registerCorsConfiguration("/api/**", c);
    return s;
}
```

- Verified: a preflight from the listed origin got 200 with `Access-Control-Allow-Origin` echoing it; a preflight from another origin got 403.
- Never combine `allowedOrigins("*")` with `allowCredentials(true)`.
- List explicit origins, read from configuration per environment.

## Security headers

Defaults already send `X-Content-Type-Options`, `Cache-Control` for secured responses, `X-Frame-Options: DENY`, and HSTS (over HTTPS). Tighten as needed:

```java
http.headers(h -> h
    .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'self'; frame-ancestors 'none'"))
    .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER))
    .httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31536000)));
```

All three headers appeared on an HTTPS response in the sample. Do not call `headers.disable()`. A CSP with `'unsafe-inline'` gives little protection: prefer nonces or hashes.

## HTTPS

- Redirect HTTP to HTTPS inside the application with `http.redirectToHttps(Customizer.withDefaults())` (verified: a plain HTTP request got a redirect, an HTTPS request passed). Terminating TLS at a proxy instead: set `server.forward-headers-strategy=native` (or `framework`) so the application sees the original scheme, and enforce HTTPS at the proxy.
- Without correct forwarded headers, the redirect can loop and cookies can be issued without `Secure`.
