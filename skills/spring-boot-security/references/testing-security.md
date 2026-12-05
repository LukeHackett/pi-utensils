# Testing Spring Security

Dependencies (Boot-managed): `spring-boot-starter-security-test`, `spring-boot-starter-webmvc-test`, and `spring-boot-starter-security-oauth2-resource-server-test` / `-oauth2-client-test` when those starters are used. `@WithMockUser` and `@WithUserDetails` only work with `spring-boot-starter-security-test` on the test classpath. For slices, Testcontainers and general test structure use the `spring-boot-testing` skill. Samples ran on Boot 4.1.1.
Packages: `org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest` and `AutoConfigureMockMvc`; `org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient`. Use `@MockitoBean`, not `@MockBean`.

## Slice test (stateless API configuration)

These tests use the stateless resource-server configuration (`SecurityConfig`: `csrf.disable()`, `SessionCreationPolicy.STATELESS`), so no CSRF token is needed. Mock `JwtDecoder` (`org.springframework.security.oauth2.jwt.JwtDecoder`) so the filter chain can start without an issuer. `@WithMockUser` supplies authentication for authorization assertions; it does not decode tokens.

```java
@WebMvcTest(AccountController.class)
@Import(SecurityConfig.class)   // the slice does not pick up your config unless imported
class AccountControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean AccountService service;
    @MockitoBean JwtDecoder jwtDecoder;

    @Test void anonymousGets401() throws Exception {
        mvc.perform(get("/accounts")).andExpect(status().isUnauthorized());
    }
    @Test @WithMockUser(roles = "USER")
    void userGets403OnAdmin() throws Exception {
        mvc.perform(get("/admin/accounts")).andExpect(status().isForbidden());
    }
    @Test @WithMockUser(roles = "ADMIN")
    void adminOk() throws Exception {
        mvc.perform(get("/admin/accounts")).andExpect(status().isOk());
    }
    @Test @WithMockUser
    void postWithoutCsrfTokenIsAllowed() throws Exception {
        mvc.perform(post("/accounts")).andExpect(status().isCreated());
    }
}
```

`@WithAnonymousUser` makes the anonymous case explicit. With `MockMvcTester` (AssertJ) the same request post processors work through `.with(...)`:

```java
@Autowired MockMvcTester tester;
assertThat(tester.get().uri("/accounts").with(jwt())).hasStatusOk();
assertThat(tester.get().uri("/accounts")).hasStatus(401);
```

## CSRF test (session/browser configuration)

CSRF applies whenever the browser attaches credentials automatically (session cookies, HTTP Basic, client certificates); it does not apply to explicit bearer tokens sent in headers. Test it against a separate configuration that keeps CSRF enabled (the default), never against the stateless `SecurityConfig` above:

```java
@Configuration(proxyBeanMethods = false)
class BrowserSecurityConfig {
    @Bean
    SecurityFilterChain browser(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(a -> a.anyRequest().authenticated())
            .formLogin(Customizer.withDefaults());   // CSRF protection stays enabled
        return http.build();
    }
}

@WebMvcTest(AccountController.class)
@Import(BrowserSecurityConfig.class)   // not SecurityConfig
class AccountControllerCsrfTest {
    @Autowired MockMvc mvc;
    @MockitoBean AccountService service;

    @Test @WithMockUser
    void postNeedsCsrf() throws Exception {
        mvc.perform(post("/accounts")).andExpect(status().isForbidden());
        mvc.perform(post("/accounts").with(csrf())).andExpect(status().isCreated());
    }
}
```

For the SPA configuration (`csrf.spa()`) assert the cookie flow instead: see [web protections](csrf-cors-sessions-headers.md).

## Post processors and annotations

- JWT resource server: `.with(jwt().authorities(new SimpleGrantedAuthority("SCOPE_read")))` or `jwt().jwt(j -> j.claim("roles", List.of("admin")))`. These bypass the decoder and converter, so they cannot test role mapping.
- Role mapping, audience and `typ` rules: use `@SpringBootTest` + `@AutoConfigureMockMvc` with a mocked `JwtDecoder` returning a `Jwt` with the claims (tests the converter), or sign real tokens with a test key and set `spring.security.oauth2.resourceserver.jwt.public-key-location=classpath:pub.pem` (tests the whole validator chain, including `audiences` and `OAuth2TokenValidator<Jwt>` beans). Nimbus (`com.nimbusds.jwt.SignedJWT` with `RSASSASigner`) is already on the classpath.
- OIDC login: `.with(oidcLogin().idToken(t -> t.claim("email", "a@b.c")))`; OAuth2 login: `oauth2Login()`. They do not run a `GrantedAuthoritiesMapper`; unit-test that bean directly.
- Opaque token: `opaqueToken()`; basic auth: `httpBasic("user", "pw")`; arbitrary user: `user("u").roles("X")`.
- Method security: `@WithMockUser(roles = "ADMIN")` on service tests, or `@WithUserDetails` to load a real user. A denied call must throw `AccessDeniedException`; assert it.
- MFA: `@WithMockUser(authorities = {"FACTOR_PASSWORD", "FACTOR_OTT"})`.
- Bearer-authenticated principals carry a `FACTOR_BEARER` authority; assert with `contains`, not equality on the full list.

## Tests that need a real server

MockMvc does not perform the container's error dispatch, so the `/error` pitfall only shows with `@SpringBootTest(webEnvironment = RANDOM_PORT)` and a real HTTP client: call a public endpoint that fails with 400 and assert 400, not 401 (see [filter chains and errors](filter-chains-and-errors.md)).
Outbound OAuth2 calls: start a JDK `HttpServer` (or MockWebServer) as the token endpoint and the downstream API, set `spring.security.oauth2.client.provider.<id>.token-uri` through `@DynamicPropertySource`, and assert the downstream request carried `Authorization: Bearer <token>`.

## Always test the denied paths

Failing to authenticate or authorize is the most important behaviour: 401 anonymous, 403 wrong role, 200 right role, CSRF rejection, a method-security denial, and an error on a public endpoint keeping its status.
