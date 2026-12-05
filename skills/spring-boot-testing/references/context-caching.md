# Context caching

Starting a Spring context is the main cost in a Spring test suite. The TestContext Framework caches contexts and reuses them for test classes with the same configuration. Fewer distinct configurations means a faster suite.

## What makes up the cache key

A new context is created when any of these differ between test classes:

- `@ContextConfiguration` classes and initializers, and `@SpringBootTest(classes = ...)`
- `@SpringBootTest(properties = ...)`, `@TestPropertySource`, `@DynamicPropertySource` methods
- `@ActiveProfiles`
- `@MockitoBean`, `@MockitoSpyBean` and `@TestBean` definitions, including field names used as qualifiers
- `@Import` and `@TestConfiguration` classes
- The slice annotation and its attributes (for example different controllers in `@WebMvcTest`)

`@DirtiesContext` removes a context from the cache so the next test rebuilds it.

## Same key (context reused)

```java
@WebMvcTest(OrderController.class)
class OrderControllerGetTest {
  @MockitoBean OrderService orderService;
}

@WebMvcTest(OrderController.class)
class OrderControllerPostTest {
  @MockitoBean OrderService orderService;
}
```

Both classes share one context.

## Different key (new context)

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
  @MockitoBean OrderService orderService;
}

@WebMvcTest(OrderController.class)
class OrderControllerWithUsersTest {
  @MockitoBean OrderService orderService;
  @MockitoBean UserService userService;       // extra mock changes the key
}
```

## See what is happening

```properties
logging.level.org.springframework.test.context.cache=DEBUG
```

Put it in `src/test/resources/application.properties`. Each log line reports the cache `size`, `maxSize`, `hitCount` and `missCount`. A rising `missCount` means new contexts are being built.

## Increasing reuse

1. **Share mocks in a base class or class-level annotation.** Declare the mocks once and extend, so related test classes have the same set.
2. **Group properties.** `@SpringBootTest(properties = "a=1")` in one class and `"b=1"` in another are two contexts. Put shared properties in `application-test.properties` and activate one profile.
3. **Prefer slices.** A slice context is smaller, so even a cache miss is cheaper.
4. **Avoid `@DirtiesContext`.** Reset state instead: roll back with `@Transactional`, delete rows in `@AfterEach`, or reset mocks (done automatically for `@MockitoBean`).
5. **Do not mutate shared beans.** A test that changes a singleton's state affects later tests that reuse the context.
6. **Use one container per context.** Declare containers as Spring beans or with `@ImportTestcontainers`, so the container's lifecycle matches the cached context ([testcontainers.md](testcontainers.md)).

## Cache size and pausing

- The cache holds 32 contexts by default. The least recently used is evicted. Change it with the `spring.test.context.cache.maxSize` JVM system property or `spring.properties`.
- From Spring Framework 7.0.3 an inactive cached context is paused when a different context becomes active, and restarted when reused. Pausing stops the inactive context's lifecycle beans, such as message listener containers, so they do not keep running while another context is under test. Control it with `spring.test.context.cache.pause`: `on_context_switch` (default), `always` or `never`.

If a test relies on a background component of a context that is not active, set `spring.test.context.cache.pause=never` in `src/test/resources/spring.properties`.

## Parallel tests

A cached context is shared by all test classes that use it. Tests that run in parallel and mutate shared state in the same context interfere with each other. Keep parallel execution for tests that do not share mutable state.

## Key points

1. Count contexts in the debug log before and after a change.
2. Treat every new `@MockitoBean`, property or profile as a potential new context.
3. Keep slice and full-context tests in separate classes, and keep each group consistent.
4. Use `@DirtiesContext` only for tests that truly change the context itself.
