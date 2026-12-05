# Filter chains, request matching and error responses

All samples here ran on Boot 4.1.1 / Security 7.1.1.

## Request matching

- `requestMatchers("/admin/**")` and `requestMatchers(HttpMethod.GET, "/admin/**")` use path patterns (`PathPatternRequestMatcher`).
- Use `PathPatternRequestMatcher.pathPattern(HttpMethod.POST, "/x")` when a `RequestMatcher` object is needed (for example `csrf.ignoringRequestMatchers(...)`).
- `PathPatternRequestMatcher.withDefaults().basePath(...)` is only for matching below a servlet other than the dispatcher servlet. A non-root `spring.mvc.servlet.path` needs nothing.
- Boot helpers: `PathRequest.toStaticResources().atCommonLocations()` and `EndpointRequest` (see [autoconfiguration](autoconfiguration.md)).

## Several filter chains

Use one chain per audience (API, browser UI, Actuator). The first chain whose `securityMatcher` matches handles the request; later chains never see it.

```java
@Bean @Order(1)
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**") /* ... resource server rules ... */;
    return http.build();
}
@Bean @Order(2)
SecurityFilterChain web(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(a -> a.requestMatchers("/error").permitAll().anyRequest().authenticated())
        .formLogin(Customizer.withDefaults());   // no securityMatcher: matches everything else
    return http.build();
}
```

A chain with a `securityMatcher` only protects what it matches. If no chain matches a request, that request is unsecured, so the last chain must have no matcher.

## The `/error` pitfall

Authorization also applies to the ERROR dispatch. When a handler fails on an endpoint the caller may reach anonymously, the container forwards to `/error`, which then needs authentication, and the client sees 401 instead of the real 400/404/500.
Checked on a real server: `GET /public/bad` (a `permitAll` endpoint throwing a 400) returned 401 without the rule and 400 with it.

```java
.authorizeHttpRequests(a -> a.requestMatchers("/error").permitAll() /* ... */)
```

Authenticated bearer-token requests kept their status without the rule, so the bug only appears on public or anonymous paths. Add the rule to every chain. The test that catches it needs a real server (`webEnvironment = RANDOM_PORT`); MockMvc does not perform the error dispatch.

## 401 and 403 as ProblemDetail

By default a resource server answers 401 with only a `WWW-Authenticate` header and 403 with an empty body. For JSON error bodies, keep the bearer challenge header and add a `ProblemDetail`:

```java
@Component
class ProblemDetailSecurityHandlers implements AuthenticationEntryPoint, AccessDeniedHandler {
    private final BearerTokenAuthenticationEntryPoint bearer = new BearerTokenAuthenticationEntryPoint();
    private final JsonMapper mapper;   // tools.jackson.databind.json.JsonMapper (Jackson 3, Boot bean)

    ProblemDetailSecurityHandlers(JsonMapper mapper) { this.mapper = mapper; }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException ex) throws IOException {
        bearer.commence(request, response, ex);   // sets 401 and WWW-Authenticate (error="invalid_token" for bad tokens)
        write(response, HttpStatus.UNAUTHORIZED, "Authentication required");
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response, AccessDeniedException ex) throws IOException {
        write(response, HttpStatus.FORBIDDEN, "Access denied");
    }

    private void write(HttpServletResponse response, HttpStatus status, String detail) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        mapper.writeValue(response.getOutputStream(), ProblemDetail.forStatusAndDetail(status, detail));
    }
}
```

```java
http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())
        .authenticationEntryPoint(problems).accessDeniedHandler(problems))
    .exceptionHandling(e -> e.authenticationEntryPoint(problems).accessDeniedHandler(problems));
```

The resource server DSL covers requests carrying a bearer token. `exceptionHandling` covers requests without one. Never put exception messages or token contents in the body.

## `@ControllerAdvice` and method-security exceptions

`@PreAuthorize` throws `AccessDeniedException` (or `AuthenticationCredentialsNotFoundException`) from inside the controller call. A catch-all `@ExceptionHandler(Exception.class)` in a `@RestControllerAdvice` handles it first and returns 500. Verified: a denied call returned 500 with a catch-all advice.
Rethrow the security exceptions so the security filter turns them into 403 (authenticated) or 401 (anonymous):

```java
@RestControllerAdvice
class ApiAdvice {
    @ExceptionHandler({AccessDeniedException.class, AuthenticationException.class})
    void rethrowSecurity(Exception e) throws Exception { throw e; }

    @ExceptionHandler(Exception.class)
    ProblemDetail handle(Exception e) { return ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR); }
}
```

With this advice, the denied authenticated call returned 403 and the anonymous call returned 401. Do not map these exceptions to a status in the advice: anonymous callers would then get 403 instead of 401.
