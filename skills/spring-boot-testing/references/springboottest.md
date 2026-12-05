# @SpringBootTest

Loads the full application context. Use it when several layers must work together. Slower than a slice, so keep the number of distinct configurations small (see [context-caching.md](context-caching.md)).

```java
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
```

## Web environment

| `webEnvironment` | Server | Use for |
| --- | --- | --- |
| `MOCK` (default) | None. A mock servlet environment. | `MockMvc`, `MockMvcTester`, `RestTestClient` in-process |
| `RANDOM_PORT` | Real embedded server on a random port | Real HTTP, filters, serialization over the wire |
| `DEFINED_PORT` | Real server on the configured port | Rarely. Risks port clashes. |
| `NONE` | No web environment | Services, repositories, messaging |

A `@SpringBootTest` does not provide a test client by itself. Add `@AutoConfigureMockMvc`, `@AutoConfigureRestTestClient` or `@AutoConfigureWebTestClient` for the client you want (see [boot-4-specifics.md](boot-4-specifics.md)).

```java
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
class OrderIntegrationTest {

  @LocalServerPort
  int port;

  @Autowired
  RestTestClient restClient;
}
```

`@LocalServerPort` is `org.springframework.boot.test.web.server.LocalServerPort`. A `RestTestClient` already resolves relative URIs against the running server, so the port is only needed for other clients.

With `MockMvcTester` against the whole application:

```java
@SpringBootTest
@AutoConfigureMockMvc
class OrderFlowTest {

  @Autowired
  MockMvcTester mvc;
}
```

## Finding the configuration

`@SpringBootTest` searches upward from the test package for a `@SpringBootApplication` or `@SpringBootConfiguration` class. A nested `@TestConfiguration` class adds beans to the application configuration instead of replacing it:

```java
@SpringBootTest
class ClockTest {

  @TestConfiguration(proxyBeanMethods = false)
  static class FixedClock {
    @Bean
    Clock clock() {
      return Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
    }
  }
}
```

A top-level `@TestConfiguration` is shared with `@Import(MyTestConfig.class)`. A nested `@Configuration` (not `@TestConfiguration`) replaces the application configuration, which is rarely what you want.

## Properties and profiles

```java
@SpringBootTest(properties = "app.feature=on")     // part of the context cache key
@ActiveProfiles("test")
@TestPropertySource(locations = "classpath:test.properties")

@DynamicPropertySource
static void props(DynamicPropertyRegistry registry) {
  registry.add("app.upstream.url", () -> upstreamServer.baseUrl());   // static method, evaluated lazily
}
```

Prefer `@ServiceConnection` over `@DynamicPropertySource` for containers. See [testcontainers.md](testcontainers.md).

`@SpringBootTest(args = "--app.test=one")` passes application arguments.

## Replacing beans

`@MockitoBean`, `@MockitoSpyBean` and `@TestBean` replace beans in the context. See [mockitobean.md](mockitobean.md). Each distinct set creates a new cached context.

## Transactions

A `@Transactional` test method rolls back at the end of the test. With `RANDOM_PORT` or `DEFINED_PORT`, the HTTP client and the server run on different threads and in separate transactions, so the server's changes are not rolled back. Clean up explicitly in such tests, for example with `@Sql` scripts or repository `deleteAll()` in `@AfterEach`.

## SQL fixtures

```java
@Test
@Sql("/seed-orders.sql")
void shouldReadSeededOrders() { }
```

`@Sql` (`org.springframework.test.context.jdbc.Sql`) runs the script before the test. Use `@Sql(scripts = "/cleanup.sql", executionPhase = AFTER_TEST_METHOD)` to clean up.

## Asynchronous behaviour

`spring-boot-starter-test` includes Awaitility. Poll instead of sleeping:

```java
await().atMost(Duration.ofSeconds(5)).untilAsserted(() ->
  assertThat(orderRepository.findByStatus("SHIPPED")).hasSize(1));
```

## Captured output

```java
@ExtendWith(OutputCaptureExtension.class)
class LoggingTest {

  @Test
  void shouldLogOnStartup(CapturedOutput output) {
    assertThat(output).contains("Order service started");
  }
}
```

`OutputCaptureExtension` and `CapturedOutput` are in `org.springframework.boot.test.system`.

## Testing auto-configuration

For your own auto-configuration, `ApplicationContextRunner` starts a small context without Spring Boot's full startup:

```java
import org.springframework.boot.autoconfigure.AutoConfigurations;

new ApplicationContextRunner()
  .withConfiguration(AutoConfigurations.of(MyAutoConfiguration.class))
  .withPropertyValues("my.feature.enabled=true")
  .run(context -> assertThat(context).hasSingleBean(MyService.class));
```

`ApplicationContextRunner` is `org.springframework.boot.test.context.runner.ApplicationContextRunner`.

## Key points

1. Use a slice when one layer is enough.
2. Choose the web environment deliberately. `MOCK` is the default and starts no server.
3. Mock only true external boundaries in full-context tests.
4. Do not depend on `@Transactional` rollback with a real server.
5. Use Awaitility rather than `Thread.sleep`.
6. Keep property and mock-bean variations to a minimum to preserve context reuse.
