# Protecting Actuator endpoints

Actuator endpoints can leak configuration, environment, heap contents, and allow shutdown. Treat them as admin surface. Samples ran on Boot 4.1.1.

- Expose the minimum: `management.endpoints.web.exposure.include=health,info` (add `prometheus`/`metrics` only for the scraper).
- Use `EndpointRequest` (`org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest`) for rules:

```java
@Bean
@Order(1)
SecurityFilterChain actuator(HttpSecurity http) throws Exception {
    http.securityMatcher(EndpointRequest.toAnyEndpoint())
        .authorizeHttpRequests(a -> a
            .requestMatchers(EndpointRequest.to("health", "info")).permitAll()
            .anyRequest().hasRole("ACTUATOR_ADMIN"))
        .httpBasic(Customizer.withDefaults());
    return http.build();
}
```

- Defining any `SecurityFilterChain` makes Boot's default chain back off, and the chain above matches only Actuator requests. Always add a lower-priority catch-all chain (with your chosen authentication mechanism), otherwise every non-Actuator request matches no chain and is left unsecured:

```java
@Bean
@Order(2)
SecurityFilterChain application(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(a -> a.requestMatchers("/error").permitAll().anyRequest().authenticated())
        .httpBasic(Customizer.withDefaults()); // or formLogin / oauth2ResourceServer / oauth2Login
    return http.build();
}
```

- Verified with `exposure.include=health,info,env`: anonymous `GET /actuator/env` got 401, a user without the role got 403, `ACTUATOR_ADMIN` got 200, and `GET /app` through the catch-all chain got 401.
- Never expose `env`, `configprops`, `heapdump`, `threaddump`, `loggers`, `shutdown`, `mappings`, `beans` publicly. `heapdump` can contain secrets and personal data.
- Health details: `management.endpoint.health.show-details=when-authorized` with `management.endpoint.health.roles=ACTUATOR_ADMIN`. Verified: anonymous callers get the bare status, admins get `components`.
- Consider a separate management port (`management.server.port`) not reachable from the internet. Not run in the sample project: test the management port separately, with a request to it, before relying on it.
- Sanitization of `env`/`configprops` values is on by default, but do not rely on it.
- WebFlux uses `org.springframework.boot.security.autoconfigure.actuate.web.reactive.EndpointRequest` with `ServerHttpSecurity`.
