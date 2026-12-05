# Boot security autoconfiguration

Verified against Boot 4.1.1 (`spring-boot-security*` modules, Security 7.1.1). Root package: `org.springframework.boot.security.autoconfigure`.

## What you get with `spring-boot-starter-security`

- Every request, including `/error` and Actuator endpoints, needs authentication. Form login or HTTP Basic is chosen from the `Accept` header.
- One in-memory user named `user` with a random password logged at WARN (`Using generated security password`). The log category `org.springframework.boot.security.autoconfigure` must stay at WARN or the password is not printed.
- `@EnableWebSecurity` is applied for you.
- A `DefaultAuthenticationEventPublisher` bean.

## What backs off

| Boot provides | Backs off when |
| --- | --- |
| Default `SecurityFilterChain` (`@ConditionalOnDefaultWebSecurity`) | any `SecurityFilterChain` bean exists |
| In-memory `UserDetailsService` | an `AuthenticationManager`, `AuthenticationProvider`, `UserDetailsService` or `AuthenticationManagerResolver` bean exists, or `spring-security-oauth2-client`, `-oauth2-resource-server` or `-saml2-service-provider` is on the classpath |
| `JwtDecoder` from `spring.security.oauth2.resourceserver.jwt.*` | you define a `JwtDecoder` bean |
| `ClientRegistrationRepository` and `OAuth2AuthorizedClientService` from `spring.security.oauth2.client.*` | you define your own |
| `RegisteredClientRepository`, issuer settings and a signing key for the authorization server | you define your own |
| `DefaultAuthenticationEventPublisher` | you define an `AuthenticationEventPublisher` bean |

Consequences:

- A project with a resource-server or client starter has no default user. Form login or Basic with stored users needs an explicit `UserDetailsService` bean (the passkey and MFA samples hit this).
- With a `JwtDecoder` bean (or JWT properties) and no `SecurityFilterChain` bean, Boot creates a chain that requires authentication and uses JWT. Once you define one chain, nothing from Boot's chain remains.

## Properties

| Property | Notes |
| --- | --- |
| `spring.security.user.name` / `.password` / `.roles` | Local development only. |
| `spring.security.filter.dispatcher-types` | Default `async, error, forward, include, request`. The `error` entry is why `/error` needs a rule. |
| `spring.security.filter.order` | Default `-100`. |
| `spring.security.oauth2.resourceserver.jwt.issuer-uri` | Discovers the JWK Set and validates `iss`. Resolved lazily on the first token, so the IdP may be down at startup. |
| `...jwt.jwk-set-uri`, `...jwt.public-key-location` | Alternatives to `issuer-uri`. |
| `...jwt.jws-algorithms` | Default `RS256`. List others explicitly. |
| `...jwt.audiences` | Adds an `aud` validator. |
| `...jwt.authorities-claim-name`, `.authority-prefix`, `.authorities-claim-delimiter` | Role/scope mapping without code. |
| `...jwt.authorities-claim-expressions` | SpEL list, mutually exclusive with `authorities-claim-name` and `-delimiter`. Example: `['realm_access']['roles']`. |
| `...jwt.principal-claim-name` | Claim used as the principal name. |
| `...opaquetoken.introspection-uri`, `.client-id`, `.client-secret` | Opaque tokens. Secret comes from the environment. |
| `spring.security.oauth2.client.registration.<id>.*`, `.provider.<id>.*` | See [OIDC login and OAuth2 client](oidc-login-oauth2-client.md). |
| `spring.security.oauth2.authorizationserver.*` | See [authorization server](oauth2-authorization-server.md). |
| `spring.security.saml2.relyingparty.registration.*` | SAML 2.0 login. Not covered in the references. |

Boot also collects beans for the auto-configured JWT decoder: every `OAuth2TokenValidator<Jwt>` bean is added to its validation, and `JwkSetUriJwtDecoderBuilderCustomizer` beans customise the builder. Prefer these over a custom `JwtDecoder` (see [OAuth2 resource server](oauth2-resource-server-jwt.md)).

## Matchers provided by Boot

- `PathRequest.toStaticResources().atCommonLocations()` (`org.springframework.boot.security.autoconfigure.web.servlet.PathRequest`; reactive variant in `...web.reactive`).
- `EndpointRequest.toAnyEndpoint()`, `EndpointRequest.to("health", "info")` (`...autoconfigure.actuate.web.servlet.EndpointRequest`). They follow `management.endpoints.web.base-path`. See [actuator protection](actuator-protection.md).
- `spring.mvc.servlet.path` is respected by `requestMatchers("/admin/**")` without extra code (checked on a real server with the dispatcher servlet at `/api`).

## Troubleshooting

- Run with `--debug` for the conditions report to see which security autoconfigurations matched.
- Set `logging.level.org.springframework.security=DEBUG` to see the filter chain that handled each request and why access was denied.
