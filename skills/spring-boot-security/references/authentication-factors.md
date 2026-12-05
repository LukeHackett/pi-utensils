# MFA, one-time-token login and passkeys

New in Spring Security 6.4/7.0 and present in 7.1.1. Ask before adding any of them: each changes the login journey and needs a delivery channel or relying-party identity. Context startup and the redirect behaviour below were verified on Boot 4.1.1; the actual token delivery and passkey registration ceremony were not run.

## Multi-factor authentication

```java
@Configuration(proxyBeanMethods = false)
@EnableMultiFactorAuthentication(authorities = { FactorGrantedAuthority.PASSWORD_AUTHORITY, FactorGrantedAuthority.OTT_AUTHORITY })
class MfaConfig { ... }
```

Each successful login mechanism adds a `FACTOR_*` authority to the `Authentication` (`FACTOR_PASSWORD`, `FACTOR_OTT`, `FACTOR_WEBAUTHN`, `FACTOR_BEARER`, `FACTOR_X509`, `FACTOR_AUTHORIZATION_CODE`, `FACTOR_SAML_RESPONSE`, `FACTOR_CAS`). `@EnableMultiFactorAuthentication(authorities = ...)` makes the authorization rules require all listed factors. Verified: a user holding only `FACTOR_PASSWORD` was redirected to `/login?factor.type=ott&factor.reason=missing`; a user holding both got 200.

- Bearer-token APIs get `FACTOR_BEARER` automatically. Do not require a factor that the API client cannot provide.
- Tests: `@WithMockUser(authorities = {"FACTOR_PASSWORD", "FACTOR_OTT"})`.

## One-time-token login

```java
http.oneTimeTokenLogin(ott -> ott.tokenGenerationSuccessHandler(ottHandler));

@Bean
OneTimeTokenGenerationSuccessHandler ottHandler() {
    return new RedirectOneTimeTokenGenerationSuccessHandler("/ott/sent");   // real handler: send the token by email or SMS
}
```

The handler is where the token leaves the system. Deliver it out of band, never in the HTTP response, and never log it. The default token service is in-memory and single-instance: use a JDBC-backed `OneTimeTokenService` for multiple instances. Security 7.2 makes account-status checks for one-time tokens opt-in (see "What's New in 7.2").

## Passkeys (WebAuthn)

```java
http.formLogin(Customizer.withDefaults())
    .webAuthn(w -> w.rpName("Demo").rpId("example.com").allowedOrigins("https://example.com"));
```

- Add `org.springframework.security:spring-security-webauthn`. Without it the chain fails at startup with `NoClassDefFoundError: ...WebAuthnRelyingPartyOperations`.
- A `UserDetailsService` bean is required (startup fails with `No qualifying bean of type UserDetailsService` otherwise; Boot supplies none when an OAuth2 starter is present).
- `rpId` is the registrable domain and `allowedOrigins` must be the exact HTTPS origins (localhost is the only HTTP exception). Wrong values make registration fail in the browser with no server error.
- The default credential and user-entity repositories are in-memory. Use the JDBC implementations for anything beyond a demo.
