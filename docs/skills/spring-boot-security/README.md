# spring-boot-security

`spring-boot-security` helps Pi configure, test, and review Spring Security 7 in an existing Spring Boot 4 project, for both servlet MVC and WebFlux.

## Use it when

You are adding or auditing authentication and authorization in a project that is already on Spring Boot 4.

## What it does

- Never reads, prints, or commits secrets, and never disables security just to make a test pass.
- Covers `SecurityFilterChain` configuration and Boot's security autoconfiguration.
- Covers OAuth2 resource server (JWT and opaque tokens), OIDC login, the OAuth2 client, and Spring Authorization Server.
- Covers method security, CSRF, CORS, sessions and headers, users and password encoding, multi-factor authentication, one-time tokens, and passkeys.
- Covers `ProblemDetail` 401 and 403 responses, Actuator protection, and security tests with MockMvc and WebTestClient.
- Includes a review checklist.

## Not for

Spring Boot 3 projects or version upgrades.

## Related skills

[java-springboot](../java-springboot/README.md) and [spring-boot-testing](../spring-boot-testing/README.md).

## More detail

See the [SKILL.md](../../../skills/spring-boot-security/SKILL.md) file.
