# Spring Boot 4 specifics

Starters, package names and behaviours specific to Boot 4 tests. Use it when a class cannot be found, an import does not resolve, or a context fails to start.

## Test starters

Spring Boot 4 splits test support into one module and one starter per technology:

- Module: `spring-boot-<technology>-test`, root package `org.springframework.boot.<technology>.test`.
- Starter: `spring-boot-starter-<technology>-test`. Every test starter includes `spring-boot-starter-test`, so declare the starters for what you test and nothing else.

A missing starter shows up as a missing class or a missing bean, not as a clear error. For example, `@WithMockUser` needs `spring-boot-starter-security-test` to take effect.

## Annotation and class packages

Verified against the Boot 4.1 API docs.

| Type | Boot 4 package |
| --- | --- |
| `@WebMvcTest`, `@AutoConfigureMockMvc` | `org.springframework.boot.webmvc.test.autoconfigure` |
| `@DataJpaTest` | `org.springframework.boot.data.jpa.test.autoconfigure` |
| `@DataJdbcTest` | `org.springframework.boot.data.jdbc.test.autoconfigure` |
| `@DataMongoTest` | `org.springframework.boot.data.mongodb.test.autoconfigure` |
| `@DataRedisTest` | `org.springframework.boot.data.redis.test.autoconfigure` |
| `@WebFluxTest` | `org.springframework.boot.webflux.test.autoconfigure` |
| `@RestClientTest` | `org.springframework.boot.restclient.test.autoconfigure` |
| `@AutoConfigureRestTestClient`, `@AutoConfigureTestRestTemplate` | `org.springframework.boot.resttestclient.autoconfigure` |
| `@AutoConfigureWebTestClient` | `org.springframework.boot.webtestclient.autoconfigure` |
| `@AutoConfigureTestDatabase` | `org.springframework.boot.jdbc.test.autoconfigure` |
| `TestEntityManager`, `@AutoConfigureTestEntityManager` | `org.springframework.boot.jpa.test.autoconfigure` |
| `@JsonTest`, `@AutoConfigureJsonTesters` | `org.springframework.boot.test.autoconfigure.json` (unchanged) |
| `JacksonTester` | `org.springframework.boot.test.json` (unchanged) |
| `@SpringBootTest`, `@TestConfiguration`, `@LocalServerPort` | `org.springframework.boot.test.context` and `org.springframework.boot.test.web.server` |
| `@ServiceConnection` | `org.springframework.boot.testcontainers.service.connection` |
| `@ImportTestcontainers` | `org.springframework.boot.testcontainers.context` |
| `@MockitoBean`, `@MockitoSpyBean` | `org.springframework.test.context.bean.override.mockito` (Spring Framework) |
| `@TestBean` | `org.springframework.test.context.bean.override.convention` (Spring Framework) |
| `MockMvcTester` | `org.springframework.test.web.servlet.assertj` (Spring Framework) |
| `RestTestClient` | `org.springframework.test.web.servlet.client` (Spring Framework) |
| `MockRestServiceServer` | `org.springframework.test.web.client` (Spring Framework) |

## Mock beans

`@MockBean` and `@SpyBean` do not exist. Use `@MockitoBean` and `@MockitoSpyBean`, which come from Spring Framework and work in every Spring test, not only Boot slices. See [mockitobean.md](mockitobean.md).

## Jackson 3

Boot 4 defaults to Jackson 3. The package root is `tools.jackson` (`JsonMapper`, `JacksonModule`), and `@JacksonComponent` replaces `@JsonComponent`. Jackson 2 (`com.fasterxml.jackson`) is deprecated and lives in separate `jackson2` modules.

- Do not import `com.fasterxml.jackson.core.type.TypeReference` in new tests. `MockMvcTester` converts with `convertTo(Class)` or `convertTo(InstanceOfAssertFactories.list(Type.class))`, so no type reference is needed.
- `@JsonTest` and `JacksonTester` still work. See [jsontest.md](jsontest.md).

## Test clients in `@SpringBootTest` need an annotation

Add the annotation for the client you want:

| You want | Annotation | Notes |
| --- | --- | --- |
| `MockMvc`, `MockMvcTester` | `@AutoConfigureMockMvc` | Included by `@WebMvcTest` |
| `RestTestClient` | `@AutoConfigureRestTestClient` | Mock environment: backed by MockMvc. `RANDOM_PORT`: real HTTP |
| `WebTestClient` | `@AutoConfigureWebTestClient` | Needs WebFlux on the classpath |
| `TestRestTemplate` | `@AutoConfigureTestRestTemplate` | Deprecated for removal since 4.2.0 |

## `RestTestClient` replaces `TestRestTemplate`

See [resttestclient.md](resttestclient.md). It is built on `RestClient`, not on reactive types.

## Extension context scope

The `SpringExtension` uses a test-method scoped extension context by default. Most tests are unaffected. If injection into `@Nested` test classes misbehaves, switch to a test-class scoped context on the top-level class:

```java
@SpringExtensionConfig(useTestClassScopedExtensionContext = true)
@SpringBootTest
class OrderTest { }
```

The annotation is `org.springframework.test.context.junit.jupiter.SpringExtensionConfig`. `@TestInstance(Lifecycle.PER_CLASS)` already selects the test-class scope.

## JUnit 6

JUnit 6 is the default. `@Test`, `@BeforeEach`, `@ParameterizedTest` and the other `org.junit.jupiter.api` annotations are unchanged. `@SpringBootTest` and the slice annotations already register `SpringExtension`, so `@ExtendWith(SpringExtension.class)` is unnecessary. JUnit 4 runners (`SpringRunner`, `@RunWith`) are deprecated. Do not use them.

## Prototype beans can be mocked

`@MockitoBean` and `@MockitoSpyBean` can replace prototype-scoped beans (Spring Framework 7).

## Context pausing

From Spring Framework 7.0.3 the TestContext cache pauses inactive cached contexts when a test class switches to a different context, and restarts them when reused. See [context-caching.md](context-caching.md).

## API versioning

`MockMvcTester` requests and `RestTestClient` requests accept `.apiVersion("1.1")` for applications using Spring Framework 7 API versioning.

## Java baseline

Boot 4 requires Java 17 and supports later versions. Check the project's `java.version` before using `List.getFirst()`, `reversed()` (Java 21), pattern matching in `switch` (21), or `BigDecimal.TWO` (19). Text blocks and records (Java 15 and 16) are always available.

## Troubleshooting

1. **Class or annotation not found:** check the package table above, then add the matching `spring-boot-starter-<technology>-test` starter.
2. **`NoSuchBeanDefinitionException` in a slice:** add `@MockitoBean` for the missing collaborator, or `@Import` the `@Configuration` class that defines it.
3. **No `MockMvc`, `RestTestClient` or `WebTestClient` bean in `@SpringBootTest`:** add the matching `@AutoConfigure...` annotation.
4. **`@Autowired JacksonTester` fails outside `@JsonTest`:** add `@AutoConfigureJsonTesters`.
5. **`@WithMockUser` has no effect:** add `spring-boot-starter-security-test`.
6. **`@Nested` tests fail to inject:** see the extension context scope above.
7. **Compile error on `getFirst()` or `reversed()`:** the project is on Java 17. Use `get(0)` or AssertJ `first()`.
