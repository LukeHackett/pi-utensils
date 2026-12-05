# Users, passwords and authentication events

Samples ran on Boot 4.1.1 / Security 7.1.1 with JDBC on H2.

## Beans Spring Security wires for you

Define a `UserDetailsService`, a `PasswordEncoder`, optionally a `UserDetailsPasswordService` and a `CompromisedPasswordChecker`, and Security assembles the `DaoAuthenticationProvider` for you (the global `AuthenticationManager`). With a resource-server or client starter on the classpath Boot supplies no default user, so these beans are always yours.

```java
@Configuration(proxyBeanMethods = false)
class UsersConfig {
    @Bean
    JdbcUserDetailsManager userDetailsService(DataSource dataSource) {
        var users = new JdbcUserDetailsManager(dataSource);
        users.setEnableUpdatePassword(true);   // off by default: without it, hashes are never upgraded on login
        return users;
    }

    @Bean
    PasswordEncoder passwordEncoder() { return PasswordEncoderFactories.createDelegatingPasswordEncoder(); }

    @Bean
    CompromisedPasswordChecker compromisedPasswordChecker() { return new HaveIBeenPwnedRestApiPasswordChecker(); }
}
```

Schema for `JdbcUserDetailsManager`: `spring.sql.init.schema-locations=classpath:org/springframework/security/core/userdetails/jdbc/users.ddl` for tests and demos; production schemas belong in your migration tool (Flyway/Liquibase).

## Password encoding

- `PasswordEncoderFactories.createDelegatingPasswordEncoder()` stores `{id}hash`, defaults to bcrypt and verifies older formats. With `setEnableUpdatePassword(true)` a successful login re-hashes passwords whose encoding is outdated (verified: a `{noop}` password became `{bcrypt}...` after one login).
- bcrypt truncates input at 72 bytes. Consider Argon2 (`Argon2PasswordEncoder`, needs Bouncy Castle `bcprov`) for long passphrases. Security 7 adds encoders backed by Password4j (`Argon2Password4jPasswordEncoder`, `BcryptPassword4jPasswordEncoder`, `ScryptPassword4jPasswordEncoder`, `Pbkdf2Password4jPasswordEncoder`, `BalloonHashingPassword4jPasswordEncoder`; class names checked, not run). Pick a cost of roughly 100-500 ms on production hardware.
- `User.withDefaultPasswordEncoder()` and `InMemoryUserDetailsManager` are for demos and tests only.
- Never log passwords, hashes or `Authentication` objects holding credentials.

## Breached passwords

A `CompromisedPasswordChecker` bean is applied by the default provider after successful authentication. Verified: a user whose password the checker flagged got 401. `HaveIBeenPwnedRestApiPasswordChecker` calls an external API, so decide what happens when it is slow or unreachable, and use the checker at registration and password change as well as login.

## Authentication events

Boot publishes events through `DefaultAuthenticationEventPublisher`. Listen with `@EventListener`:

```java
@Component
class AuthEvents {
    @EventListener void ok(AuthenticationSuccessEvent e) { log.info("login ok user={}", e.getAuthentication().getName()); }
    @EventListener void failed(AbstractAuthenticationFailureEvent e) {
        log.warn("login failed user={} reason={}", e.getAuthentication().getName(), e.getException().getClass().getSimpleName());
    }
}
```

Exceptions without a mapping publish no event. `CompromisedPasswordException` is one: the compromised-password login above produced no failure event until it was mapped:

```java
@Bean
AuthenticationEventPublisher authenticationEventPublisher(ApplicationEventPublisher publisher) {
    var events = new DefaultAuthenticationEventPublisher(publisher);
    var mappings = new Properties();
    mappings.put(CompromisedPasswordException.class.getName(), AuthenticationFailureBadCredentialsEvent.class.getName());
    events.setAdditionalExceptionMappings(mappings);
    return events;
}
```

Log the username and reason, not the submitted password.

## Brute force and enumeration

- Spring Security has no built-in rate limiter. Throttle login and token endpoints at the gateway or with a filter backed by a shared store (Bucket4j, Redis), keyed by account and by client address.
- Return the same message and status for unknown users and wrong passwords. Keep `hideUserNotFoundExceptions` at its default (`true`).
