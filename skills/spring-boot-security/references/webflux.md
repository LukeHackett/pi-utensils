# WebFlux security

Reactive apps use `ServerHttpSecurity` and a `SecurityWebFilterChain` bean. Dependencies: `spring-boot-starter-webflux`, `spring-boot-starter-security`, plus the same OAuth2 starters as servlet apps. Tests: `spring-boot-starter-webflux-test` and `spring-boot-starter-security-test`. The sample below ran on Boot 4.1.1 with a mocked `ReactiveJwtDecoder`.
These servlet APIs do not apply: `SecurityFilterChain`, `HttpSecurity`, `requestMatchers`, `@EnableMethodSecurity`, MockMvc and its request post processors.

```java
@Configuration(proxyBeanMethods = false)
@EnableReactiveMethodSecurity
class ReactiveSecurityConfig {
    @Bean
    SecurityWebFilterChain api(ServerHttpSecurity http) {
        http
            .authorizeExchange(auth -> auth
                .pathMatchers("/actuator/health/**", "/public/**").permitAll()
                .matchers(PathRequest.toStaticResources().atCommonLocations()).permitAll()   // org.springframework.boot.security.autoconfigure.web.reactive.PathRequest
                .pathMatchers("/admin/**").hasRole("ADMIN")
                .anyExchange().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
            .csrf(ServerHttpSecurity.CsrfSpec::disable);   // stateless bearer-token API
        return http.build();
    }
}
```

- Boot applies `@EnableWebFluxSecurity` itself. `@EnableReactiveMethodSecurity` is not added for you; `@PreAuthorize` methods must return `Mono`/`Flux`.
- There is no `/error` re-dispatch in WebFlux. Verified: a `permitAll` endpoint returning 400 kept its status without a rule for `/error`. Keeping `/error` permitted is harmless.
- Properties: the same `spring.security.oauth2.resourceserver.*` and `spring.security.oauth2.client.*` properties apply. The default `UserDetailsService` equivalent is `ReactiveUserDetailsService`, and it backs off for the same reasons as in servlet apps.
- Access the caller with `ReactiveSecurityContextHolder.getContext()` or a controller `Authentication`/`@AuthenticationPrincipal` parameter. The security context travels in the Reactor context, so there is no `TaskDecorator` equivalent to configure. Do not read `SecurityContextHolder` in reactive code.
- Outbound calls: `WebClient` with `ServerOAuth2AuthorizedClientExchangeFilterFunction` and a `ReactiveOAuth2AuthorizedClientManager`. Not run in the sample project.
- Actuator: `org.springframework.boot.security.autoconfigure.actuate.web.reactive.EndpointRequest` with `authorizeExchange(...).matchers(...)`. Define a catch-all chain as in [actuator protection](actuator-protection.md).
- CSRF for browser apps with sessions or SPAs: `ServerHttpSecurity.CsrfSpec` has no `spa()` shortcut in 7.1.1. Use `CookieServerCsrfTokenRepository.withHttpOnlyFalse()` and follow the CSRF chapter of the reference for the token request handler.

## Tests

```java
@SpringBootTest                      // MOCK web environment: mutateWith(...) needs it, a RANDOM_PORT client rejects it
@AutoConfigureWebTestClient          // org.springframework.boot.webtestclient.autoconfigure
class ReactiveSecurityTest {
    @Autowired WebTestClient client;
    @MockitoBean ReactiveJwtDecoder jwtDecoder;

    @Test void anonymous401() { client.get().uri("/me").exchange().expectStatus().isUnauthorized(); }

    @Test void jwtOk() {
        client.mutateWith(SecurityMockServerConfigurers.mockJwt().jwt(j -> j.subject("alice")))
            .get().uri("/me").exchange().expectStatus().isOk();
    }

    @Test void roleDenied() {
        client.mutateWith(SecurityMockServerConfigurers.mockUser().roles("USER"))
            .get().uri("/admin/x").exchange().expectStatus().isForbidden();
    }
}
```

`mockJwt()`, `mockUser()`, `mockOidcLogin()` and `csrf()` are in `SecurityMockServerConfigurers`. The `ReactiveJwtDecoder` mock lets the chain start without a real issuer. Verified for 401, 200 with JWT, 403 by role, public endpoints, a reactive `@PreAuthorize` on a `Mono` method, and POST without CSRF on the stateless chain.
