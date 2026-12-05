# Spring Authorization Server

Spring Authorization Server is part of Spring Security 7. Dependency: `spring-boot-starter-security-oauth2-authorization-server` (test companion `-test`). Samples ran on Boot 4.1.1.
**Ask first.** Running your own token issuer makes you responsible for key management, consent, user storage and patching. Use it only when no identity provider (Keycloak, Entra ID, Okta, Auth0, Cognito) can be used.

## Property-driven setup

```yaml
spring:
  security:
    oauth2:
      authorizationserver:
        issuer: https://auth.example.com
        client:
          orders-service:
            registration:
              client-id: orders-service
              client-secret: "{bcrypt}$2a$10$..."      # from the environment, hashed; {noop} is for tests only
              client-authentication-methods: client_secret_basic
              authorization-grant-types: client_credentials
              scopes: orders.read
```

Verified with MockMvc: `POST /oauth2/token` with client-credentials and basic auth returned an access token, a wrong secret returned 401, and `/.well-known/oauth-authorization-server` listed `token_endpoint` from the configured `issuer`. Default endpoint paths (`/oauth2/authorize`, `/oauth2/token`, `/oauth2/jwks`, `/oauth2/introspect`, `/oauth2/revoke`, `/connect/register`, `/userinfo` and others) are configurable under `spring.security.oauth2.authorizationserver.endpoint.*`.
Authorization-code clients add `registration.redirect-uris` (and `post-logout-redirect-uris`), and set `require-proof-key: true` (PKCE) and `require-authorization-consent` directly under the client key. Token lifetimes live under `client.<id>.token.*`. These names come from the Boot 4.1.1 properties classes; the authorization-code flow itself was not run.

## Custom filter chain

Defining your own chains replaces Boot's. Authorization server chain first, application chain second:

```java
@Bean @Order(1)
SecurityFilterChain authorizationServer(HttpSecurity http) throws Exception {
    http
        .oauth2AuthorizationServer(server -> {
            http.securityMatcher(server.getEndpointsMatcher());
            server.oidc(Customizer.withDefaults());
        })
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .formLogin(Customizer.withDefaults());
    return http.build();
}

@Bean @Order(2)
SecurityFilterChain app(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(a -> a.requestMatchers("/error").permitAll().anyRequest().authenticated())
        .formLogin(Customizer.withDefaults());
    return http.build();
}
```

Startup and `/.well-known/openid-configuration` were verified. The custom DSL still needs a `RegisteredClientRepository`, either from the properties above or your own bean; without one startup fails with `No qualifying bean of type RegisteredClientRepository`.

## Production concerns

- **Signing keys:** Boot's `OAuth2AuthorizationServerJwtAutoConfiguration` generates an RSA key at each startup and keeps it in memory. Tokens issued before a restart become invalid and instances disagree. Provide a persistent `JWKSource<SecurityContext>` bean with rotation (key material from a secret store).
- **State:** in-memory clients, authorizations and consents are lost on restart and not shared. Use the JDBC implementations (`JdbcRegisteredClientRepository`, `JdbcOAuth2AuthorizationService`, `JdbcOAuth2AuthorizationConsentService`) with the schema scripts shipped in the library.
- **Jackson:** Spring Authorization Server uses Jackson 3 by default in Security 7. Authorizations serialized with Jackson 2 stay readable. Excluding Jackson 3 to keep Jackson 2 is deprecated.
- **Secrets:** hash client secrets with the delegating encoder (`{bcrypt}`). Never commit them.
- Consumers (resource servers, clients) point at the `issuer`: see [OAuth2 resource server](oauth2-resource-server-jwt.md).
