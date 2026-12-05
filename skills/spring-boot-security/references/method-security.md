# Method security

Enable with `@EnableMethodSecurity` on a `@Configuration` class (Boot does not add it; it replaces `@EnableGlobalMethodSecurity`). `@PreAuthorize`, `@PostAuthorize`, `@PreFilter`, `@PostFilter` are on by default; `@Secured` and JSR-250 need `securedEnabled = true` / `jsr250Enabled = true`. Samples ran on Boot 4.1.1.

```java
@Service
class DocumentService {
    @PreAuthorize("hasRole('ADMIN') or #owner == authentication.name")
    List<Document> findByOwner(String owner) { ... }

    @PreAuthorize("hasAuthority('SCOPE_documents.write')")
    void save(Document d) { ... }

    @PostAuthorize("returnObject.owner == authentication.name")
    Document load(Long id) { ... }
}
```

Guidance:

- `hasRole('ADMIN')` checks authority `ROLE_ADMIN`; `hasAuthority('SCOPE_x')` checks the exact string. JWT scopes become `SCOPE_` authorities by default.
- Put annotations on service-layer methods (or controllers), never on private methods or on self-invoked calls: they rely on proxies and are bypassed.
- A denied call throws `AccessDeniedException` from inside the controller. A catch-all `@ExceptionHandler(Exception.class)` turns that into a 500: see [filter chains and errors](filter-chains-and-errors.md).
- Method security complements, not replaces, URL rules: keep a deny-by-default filter chain.
- Meta-annotations keep rules readable (verified): `@Target(METHOD) @Retention(RUNTIME) @PreAuthorize("hasRole('ADMIN')") @interface IsAdmin {}`.

## Custom authorization bean

```java
@Component("noteAuth")
public class NoteAuthorization {                 // the class and the method must be public
    public boolean canEdit(long id, Authentication authentication) { ... }
}
// @PreAuthorize("@noteAuth.canEdit(#id, authentication)")
```

Verified: with a package-private class or method the expression fails at call time with `EL1004E: Method call ... cannot be found`, not at startup. Keep the logic in plain Java and unit-test the bean.

## Role hierarchy

Publish a `RoleHierarchy` bean. Method security and `authorizeHttpRequests` both use it (verified for `@PreAuthorize("hasRole('USER')")` and `requestMatchers(...).hasRole("USER")` with an ADMIN caller).

```java
@Bean
static RoleHierarchy roleHierarchy() {   // static: it must exist before method security is set up
    return RoleHierarchyImpl.withDefaultRolePrefix()
        .role("ADMIN").implies("STAFF")
        .role("STAFF").implies("USER")
        .build();
}
```

## Securing returned objects

`@AuthorizeReturnObject` proxies the returned object so that annotations on its methods are enforced, and `@HandleAuthorizationDenied` replaces the exception with a fallback value. Verified with a non-final class (a field is masked for non-admins, visible to admins):

```java
@Service
class AccountService {
    @AuthorizeReturnObject
    Account find(String owner) { ... }
}

class Account {
    @PreAuthorize("hasRole('ADMIN')")
    @HandleAuthorizationDenied(handlerClass = Mask.class)
    public String getIban() { ... }
}

@Component
class Mask implements MethodAuthorizationDeniedHandler {
    @Override
    public Object handleDeniedInvocation(MethodInvocation invocation, AuthorizationResult result) { return "****"; }
}
```

## Spring Data queries

Add `spring-security-data` and publish the extension. Boot does not do this for you.

```java
@Bean
SecurityEvaluationContextExtension securityEvaluationContextExtension() { return new SecurityEvaluationContextExtension(); }

interface NoteRepository extends JpaRepository<Note, Long> {
    @Query("select n from Note n where n.owner = ?#{authentication.name}")
    List<Note> findMine();
}
```

Verified in a test running as `alice`: only alice's rows came back. Still enforce authorization in the service layer; a query filter is not an access rule for single-entity lookups by id.

## Testing

Use `@WithMockUser(roles = "ADMIN")` (see [testing](testing-security.md)). A missing proxy shows up as a denied call that unexpectedly succeeds; test the denied path through the injected bean, not `new`.
