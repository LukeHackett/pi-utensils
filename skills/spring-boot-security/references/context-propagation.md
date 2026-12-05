# SecurityContext propagation

`SecurityContextHolder` is thread-bound. Work that runs on another thread (`@Async`, executors, virtual threads started by Boot's executor) sees no authentication unless the context is copied. Verified on Boot 4.1.1: an `@Async` method returned `none` as the user name with no decorator, and `alice` with the one below, on platform threads and with `spring.threads.virtual.enabled=true`.

```java
@Configuration(proxyBeanMethods = false)
@EnableAsync
class AsyncConfig {
    /** Boot applies a single TaskDecorator bean to its auto-configured executors. */
    @Bean
    TaskDecorator securityContextTaskDecorator() {
        return DelegatingSecurityContextRunnable::new;   // captures the caller's context at submit time
    }
}
```

- `@EnableAsync` goes on its own `@Configuration` class, not the `@SpringBootApplication` class, so test slices still start (see `java-springboot`).
- Executors you create yourself need their own wrapping: `DelegatingSecurityContextAsyncTaskExecutor`, `DelegatingSecurityContextExecutorService` or `DelegatingSecurityContextRunnable`.
- Do not switch `SecurityContextHolder` to `MODE_INHERITABLETHREADLOCAL` for pools. Threads are reused, so a worker can keep a previous caller's identity.
- Scheduled jobs and message listeners have no caller. Give them an explicit identity (a service account, a system `Authentication` set for the duration of the call and cleared in `finally`) instead of relying on a leaked context.
- Reactive code uses the Reactor context instead: see [webflux](webflux.md).
- Do not forward the caller's inbound access token to other services; see [OIDC login and OAuth2 client](oidc-login-oauth2-client.md).
