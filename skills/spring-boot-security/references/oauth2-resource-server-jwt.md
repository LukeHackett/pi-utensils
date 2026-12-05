# OAuth2 resource server (JWT and opaque tokens)

Dependency: `spring-boot-starter-security-oauth2-resource-server` (test companion `spring-boot-starter-security-oauth2-resource-server-test`). Samples ran on Boot 4.1.1.

## Minimal configuration

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://issuer.example.com/realms/demo   # discovers the JWK Set, validates iss
          audiences: my-api                                    # validates aud
          # or: jwk-set-uri: https://issuer.example.com/.well-known/jwks.json
          # or: public-key-location: classpath:pub.pem        # RSA public key
          # jws-algorithms: ES256                              # default is RS256
```

```java
http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
```

Use `issuer-uri` whenever possible: it validates the issuer and the signature, and Boot resolves it lazily so the application starts while the IdP is down. Keys and secrets come from the identity provider or environment variables, never from the repository.

## Extra validation: add `OAuth2TokenValidator<Jwt>` beans

Boot adds every `OAuth2TokenValidator<Jwt>` bean to the auto-configured decoder, on top of expiry, issuer and `audiences`. Verified with real signed tokens: a token with the wrong `typ` and one with the wrong `aud` both got 401.

```java
@Bean
OAuth2TokenValidator<Jwt> accessTokenTypeValidator() {
    return new JwtTypeValidator("at+jwt");   // RFC 9068 access token type
}
```

Always validate expiry (default), issuer, audience, and `typ` when the IdP sets it. Do not accept `alg: none` or symmetric keys unless deliberately designed.

## Mapping roles and scopes

By default `scope`/`scp` claims become `SCOPE_*` authorities. Properties cover the common cases (verified with a mocked decoder):

```yaml
spring.security.oauth2.resourceserver.jwt:
  authorities-claim-name: roles      # claim holding the authorities
  authority-prefix: ROLE_            # prefix for each value
  principal-claim-name: email        # principal name
```

Nested claims, such as Keycloak realm roles, use a SpEL expression evaluated on the claims map:

```yaml
spring.security.oauth2.resourceserver.jwt:
  authorities-claim-expressions[0]: "['realm_access']['roles']"
  authority-prefix: ROLE_
```

`authorities-claim-expressions` cannot be combined with `authorities-claim-name` or `authorities-claim-delimiter`. For logic the properties cannot express, define a `JwtAuthenticationConverter` bean; the resource server picks it up without further wiring:

```java
@Bean
JwtAuthenticationConverter jwtAuthenticationConverter() {
    JwtGrantedAuthoritiesConverter scopes = new JwtGrantedAuthoritiesConverter();
    JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(jwt -> {
        Collection<GrantedAuthority> authorities = new ArrayList<>(scopes.convert(jwt));
        List<String> roles = jwt.getClaimAsStringList("roles");
        if (roles != null) roles.forEach(r -> authorities.add(new SimpleGrantedAuthority("ROLE_" + r)));
        return authorities;
    });
    return converter;
}
```

Authentication results also carry a `FACTOR_BEARER` authority (Security 7). Tests should assert on the authorities they care about, not the full list.

## Custom `JwtDecoder` (only when properties are not enough)

Define a `JwtDecoder` bean only for something Boot cannot express, such as a non-default algorithm combined with custom validators. It replaces Boot's decoder completely: `audiences` and the validator beans above are then ignored, so build the full validator chain. `NimbusJwtDecoder.withIssuerLocation(...).build()` contacts the issuer immediately and fails startup when it is unreachable; wrap it in `SupplierJwtDecoder` to defer the lookup (verified: the application started with an unreachable issuer).

```java
@Bean
JwtDecoder jwtDecoder(@Value("${app.issuer}") String issuer) {
    return new SupplierJwtDecoder(() -> {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withIssuerLocation(issuer)
            .jwsAlgorithm(SignatureAlgorithm.ES256)
            .build();
        OAuth2TokenValidator<Jwt> audience = new JwtClaimValidator<List<String>>(JwtClaimNames.AUD,
            aud -> aud != null && aud.contains("my-api"));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
            JwtValidators.createDefaultWithIssuer(issuer), audience, new JwtTypeValidator("at+jwt")));
        return decoder;
    });
}
```

## Multiple issuers

```java
var resolver = JwtIssuerAuthenticationManagerResolver.fromTrustedIssuers(
    "https://tenant-a.example.com", "https://tenant-b.example.com");   // an allow-list, never "any issuer"
http.oauth2ResourceServer(o -> o.authenticationManagerResolver(resolver));
```

Context startup was verified; token flow was not run.

## Opaque tokens

`.oauth2ResourceServer(o -> o.opaqueToken(Customizer.withDefaults()))` with `spring.security.oauth2.resourceserver.opaquetoken.introspection-uri`, `client-id` and `client-secret` (from the environment). Startup was verified; introspection was not run.

## Sender-constrained tokens

Security 7 includes DPoP support for resource servers (`DPoPAuthenticationProvider`, DSL class `DPoPDsl`). Not run in the sample project: read the reference chapter before using it.

## Notes

- Stateless: pair with `SessionCreationPolicy.STATELESS` and CSRF off.
- 401 vs 403: a missing or invalid token gives 401 with `WWW-Authenticate`; a valid token lacking authority gives 403. JSON bodies: [filter chains and errors](filter-chains-and-errors.md).
- Short token lifetimes; never log tokens.
