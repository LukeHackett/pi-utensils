---
name: spring-boot-security
description: 'Configure, test and review Spring Security 7 in an existing Spring Boot 4 project (servlet MVC and WebFlux): SecurityFilterChain, Boot security autoconfiguration and spring.security.* properties, OAuth2 resource server (JWT and opaque tokens), OIDC login, OAuth2 client with RestClient, Spring Authorization Server, method security, CSRF/CORS/sessions/headers, users and password encoding, MFA, one-time-token and passkeys, ProblemDetail 401/403 responses, Actuator protection, and MockMvc/WebTestClient security tests. Use when adding or auditing authentication and authorization in a project already on Spring Boot 4. Not for Spring Boot 3 projects or version upgrades.'
license: MIT
metadata:
  author: Luke Hackett
  version: "2.0.0"
---
# Spring Boot security

Opinionated rules plus a router to deeper references. This skill targets Spring Boot 4 with Spring Security 7. Code samples in the references were compiled and run on Boot 4.1.1 (Security 7.1.1); anything not run is marked as such.

## Safety rules

- Never read, print, or commit secrets: `.env`, `application-*.properties` with credentials, client secrets, private keys, JWT signing keys. Reference them via environment variables or a secret manager.
- Never disable security (`permitAll()` on everything, `csrf.disable()` for browser apps) just to make a test or demo pass.
- Do not use the generated default user (`spring.security.user.*`) outside local development.

## Before writing code

1. **Detect, do not assume:** read `pom.xml`/`build.gradle(.kts)`/`libs.versions.toml` for the Boot version and the security starters in use. If the project is not on Spring Boot 4, say so and ask before applying this skill. Never upgrade Boot or Spring Security implicitly.
2. **Identify the app type:** servlet MVC (`SecurityFilterChain`) or WebFlux (`SecurityWebFilterChain`, see [webflux](references/webflux.md)); browser app with sessions or stateless API; which identity provider exists already.
3. **Existing configuration wins:** read the current `SecurityFilterChain` beans, `spring.security.*` properties and test setup first. Match their style.
4. **Ask before adding infrastructure or a new auth mechanism:** a starter, an authorization server, an identity provider, MFA, Spring Session. Use Boot-managed versions (no explicit versions for BOM-managed artifacts).

## Router

| Task | Read |
| --- | --- |
| What Boot configures by default, what backs off, `spring.security.*` properties, `PathRequest`/`EndpointRequest` | [autoconfiguration](references/autoconfiguration.md) |
| Matchers, multiple filter chains, `/error` pitfall, ProblemDetail 401/403, `@ControllerAdvice` swallowing `AccessDeniedException` | [filter chains and errors](references/filter-chains-and-errors.md) |
| Bearer tokens: JWT/opaque resource server, audience and type validation, role mapping, multi-tenancy | [OAuth2 resource server](references/oauth2-resource-server-jwt.md) |
| Login with an OIDC provider, logout, calling other APIs with OAuth2 (`RestClient`, HTTP interfaces) | [OIDC login and OAuth2 client](references/oidc-login-oauth2-client.md) |
| Issuing tokens yourself with Spring Authorization Server | [authorization server](references/oauth2-authorization-server.md) |
| `@PreAuthorize`, role hierarchy, return-object security, Spring Data queries | [method security](references/method-security.md) |
| `@Async`, virtual threads, `SecurityContext` propagation | [context propagation](references/context-propagation.md) |
| Users, password encoding and upgrades, breached passwords, authentication events | [users and passwords](references/users-and-passwords.md) |
| MFA, one-time-token login, passkeys | [authentication factors](references/authentication-factors.md) |
| Sessions, CSRF (including SPA), CORS, security headers, HTTPS redirect | [web protections](references/csrf-cors-sessions-headers.md) |
| Actuator endpoints | [actuator protection](references/actuator-protection.md) |
| Reactive apps | [webflux](references/webflux.md) |
| Tests | [testing security](references/testing-security.md) |
| Reviewing a configuration | [review checklist](references/review-checklist.md) |

## Core configuration

Declare a `SecurityFilterChain` bean. Boot adds `@EnableWebSecurity` itself, so omit it. `@EnableMethodSecurity` is not added for you.

```java
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
class SecurityConfig {
    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/error").permitAll()   // otherwise errors on public endpoints turn into 401
                .requestMatchers("/actuator/health/**", "/public/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable()); // only for stateless token APIs without cookies
        return http.build();
    }
}
```

Rules of thumb:

- Spring Security 7 removed `and()` chaining, `authorizeRequests`, `antMatchers`, `AntPathRequestMatcher` and `MvcRequestMatcher`. Use the lambda DSL and `requestMatchers(...)`.
- Rules are evaluated in order: specific matchers first, then `anyRequest().authenticated()` (deny by default).
- Defining any `SecurityFilterChain` makes Boot's default chain back off. With several chains, the last one must match everything. See [filter chains and errors](references/filter-chains-and-errors.md).
- Prefer Boot properties over hand-built beans when they cover the need (JWT decoder, role claims, OAuth2 clients). See [autoconfiguration](references/autoconfiguration.md).
- Bearer-token authentication adds a `FACTOR_BEARER` authority (Security 7 multi-factor support). Do not assert on the exact full authority list.

## Decision guide

| Situation | Approach |
| --- | --- |
| REST API called by SPA/mobile/services with bearer tokens | Resource server + JWT, stateless, CSRF off (no cookie auth) |
| Server-rendered app or SPA with same-site cookie session | Form login or OIDC login, sessions, CSRF on |
| SPA using BFF pattern | OIDC login in the backend, session cookie to browser, `csrf.spa()` |
| Internal service-to-service | Client credentials grant, resource server on the receiving side |
| Users must log in with a second factor or passkey | [authentication factors](references/authentication-factors.md) |
| The organisation has no identity provider and wants tokens issued by the app | [authorization server](references/oauth2-authorization-server.md), only after confirming an existing IdP (Keycloak, Entra ID, Okta) is not an option |

## Dependencies (Boot BOM manages the versions)

- `spring-boot-starter-security` plus, as needed, `spring-boot-starter-security-oauth2-resource-server`, `-oauth2-client`, `-oauth2-authorization-server`, `-saml2`. SAML needs the OpenSAML artifacts, which are not on Maven Central (resolution failed in the sample project): add the Shibboleth releases repository.
- Passkeys: `org.springframework.security:spring-security-webauthn`. Spring Data `?#{authentication.name}` queries: `org.springframework.security:spring-security-data`.
- Sessions: `spring-boot-starter-session-jdbc` or `spring-boot-starter-session-data-redis`.
- Tests: `spring-boot-starter-security-test` plus `spring-boot-starter-webmvc-test` (or `-webflux-test`), and `spring-boot-starter-security-oauth2-resource-server-test` / `-oauth2-client-test` when those starters are used. `@WithMockUser` needs `spring-boot-starter-security-test` to take effect.

## Verify

Run the app's tests plus security tests: 401 without credentials, 403 with an insufficient role, 200 with the right one, CSRF rejection on state-changing browser requests, and a real error (400/404/500) on a public endpoint keeping its status. List the mappings and check each against the filter chains so no endpoint is accidentally open.
See also: Spring Security reference <https://docs.spring.io/spring-security/reference/index.html>, migration chapter <https://docs.spring.io/spring-security/reference/migration/index.html>, Spring Boot security reference <https://docs.spring.io/spring-boot/reference/web/security.html>. For tests beyond security use the `spring-boot-testing` skill; for application code use `java-springboot`.
