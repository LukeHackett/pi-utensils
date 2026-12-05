# OIDC login and OAuth2 client

Dependency: `spring-boot-starter-security-oauth2-client` (test companion `spring-boot-starter-security-oauth2-client-test`). Samples ran on Boot 4.1.1.

## Login with an OIDC provider

```yaml
spring:
  security:
    oauth2:
      client:
        registration:
          keycloak:
            client-id: ${OIDC_CLIENT_ID}
            client-secret: ${OIDC_CLIENT_SECRET}
            scope: openid,profile,email
        provider:
          keycloak:
            issuer-uri: https://issuer.example.com/realms/demo
```

```java
@Bean
SecurityFilterChain web(HttpSecurity http, ClientRegistrationRepository registrations) throws Exception {
    var logoutHandler = new OidcClientInitiatedLogoutSuccessHandler(registrations);   // RP-initiated logout
    logoutHandler.setPostLogoutRedirectUri("{baseUrl}/");
    http
        .authorizeHttpRequests(a -> a.requestMatchers("/error").permitAll().anyRequest().authenticated())
        .oauth2Login(Customizer.withDefaults())
        .logout(l -> l.logoutSuccessHandler(logoutHandler));
    return http.build();
}
```

- Client id/secret come from environment variables or a secret store; never hard-code or print them.
- Google, GitHub and Facebook have built-in defaults and need only `client-id`/`client-secret`. Every other registration (Okta, Keycloak, Entra ID) also needs `authorization-grant-type: authorization_code`, or startup fails with `authorizationGrantType cannot be null`. Set `redirect-uri` only when the default `{baseUrl}/login/oauth2/code/{registrationId}` is wrong.
- Provider endpoints come from `issuer-uri` (OIDC discovery) or from explicit `authorization-uri`, `token-uri`, `jwk-set-uri`, `user-info-uri` and `user-name-attribute`.
- The logout redirect needs the provider to publish `end_session_endpoint` (discovery via `issuer-uri`). The handler was constructed and wired in the sample; the full logout redirect was not exercised.
- Authorization Code with PKCE: the authorization request carried a `code_challenge` for both a confidential client (with secret) and a public client (`client-authentication-method: none`). Do not use the implicit or password grants.
- Boot's in-memory `UserDetailsService` is absent when this starter is on the classpath, which is what you want for OIDC-only apps.

## Mapping authorities

A `GrantedAuthoritiesMapper` bean is picked up by `oauth2Login`. Example turning a `groups` claim into `ROLE_*` (the mapper function was unit-tested; the full login was not):

```java
@Bean
GrantedAuthoritiesMapper authoritiesMapper() {
    return authorities -> {
        Set<GrantedAuthority> mapped = new HashSet<>(authorities);
        for (GrantedAuthority authority : authorities) {
            if (authority instanceof OidcUserAuthority oidc) {
                List<String> groups = oidc.getIdToken().getClaimAsStringList("groups");
                if (groups != null) groups.forEach(g -> mapped.add(new SimpleGrantedAuthority("ROLE_" + g.toUpperCase())));
            }
        }
        return mapped;
    };
}
```

For claims only available from the user-info endpoint, customize `OidcUserService` instead.

## Calling other APIs with OAuth2

Service-to-service with the client credentials grant (verified end to end against a local token endpoint: the request carried `Authorization: Bearer <token>`):

```yaml
spring.security.oauth2.client:
  registration.inventory:
    client-id: ${INVENTORY_CLIENT_ID}
    client-secret: ${INVENTORY_CLIENT_SECRET}
    authorization-grant-type: client_credentials
    scope: read
    provider: inventory
  provider.inventory.token-uri: https://idp.example.com/oauth2/token
```

```java
@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "inventory", types = InventoryApi.class)
class ClientConfig {
    // No user is involved, so use the service-backed manager, not the request-bound one.
    @Bean
    OAuth2AuthorizedClientManager authorizedClientManager(ClientRegistrationRepository registrations,
            OAuth2AuthorizedClientService clients) {
        var manager = new AuthorizedClientServiceOAuth2AuthorizedClientManager(registrations, clients);
        manager.setAuthorizedClientProvider(OAuth2AuthorizedClientProviderBuilder.builder().clientCredentials().build());
        return manager;
    }

    // HTTP interface clients: methods annotated with @ClientRegistrationId get a token for that registration.
    @Bean
    OAuth2RestClientHttpServiceGroupConfigurer oauth2GroupConfigurer(OAuth2AuthorizedClientManager manager) {
        return OAuth2RestClientHttpServiceGroupConfigurer.from(manager);
    }

    // Plain RestClient: attach the interceptor and choose the registration.
    @Bean
    RestClient inventoryRestClient(RestClient.Builder builder, OAuth2AuthorizedClientManager manager,
            @Value("${inventory.url}") String baseUrl) {
        var interceptor = new OAuth2ClientHttpRequestInterceptor(manager);
        interceptor.setClientRegistrationIdResolver(request -> "inventory");
        return builder.baseUrl(baseUrl).requestInterceptor(interceptor).build();
    }
}

interface InventoryApi {
    @GetExchange("/items")
    @ClientRegistrationId("inventory")
    String items();
}
```

The HTTP service group needs `spring.http.serviceclient.inventory.base-url`. Inject `RestClient.Builder` rather than building clients by hand so Boot customizers and observability apply. Add `spring-boot-starter-restclient`.

- Calls made on behalf of a logged-in user use the authorization-code registration with `DefaultOAuth2AuthorizedClientManager` (request-bound) and `@RegisteredOAuth2AuthorizedClient`. Not run in the sample project.
- Do not forward the caller's inbound access token to other services. Its audience is your API. Use client credentials or token exchange.
- `ServerOAuth2AuthorizedClientExchangeFilterFunction` is for WebFlux only (see [webflux](webflux.md)).

## Sessions and BFF

OIDC login produces an HTTP session. Keep CSRF enabled and configure cookies as described in [web protections](csrf-cors-sessions-headers.md). For a SPA behind the backend (BFF), use `csrf.spa()`.
