# Test slices overview

Pick the narrowest test that still exercises what you want to verify. Boot 4 package names are in [boot-4-specifics.md](boot-4-specifics.md).

## Decision matrix

| Annotation | Use when | Loads | Starter (`spring-boot-starter-...-test`) |
| --- | --- | --- | --- |
| None (plain JUnit) | Pure business logic | Nothing | `test` |
| `@WebMvcTest` | Controllers, validation, serialization, filters | MVC infrastructure, `@Controller`, `@ControllerAdvice`, `Filter`, `Converter`, `WebMvcConfigurer`, Jackson components | `webmvc-test` |
| `@DataJpaTest` | Repository queries, entity mapping | Entities, Spring Data JPA repositories, `DataSource`, `TestEntityManager` | `data-jpa-test` |
| `@DataJdbcTest` | Spring Data JDBC repositories | Repositories, `JdbcTemplate`, `DataSource` | `data-jdbc-test` |
| `@JdbcTest` | `JdbcTemplate` code | `DataSource`, `JdbcTemplate` | `jdbc-test` |
| `@DataMongoTest` | MongoDB repositories | Repositories, Mongo | `data-mongodb-test` |
| `@DataRedisTest` | Redis repositories | Repositories, Redis | `data-redis-test` |
| `@RestClientTest` | Code calling HTTP APIs with `RestClient` or `RestTemplate` | `RestClient.Builder`, `MockRestServiceServer`, JSON support | `restclient-test` |
| `@JsonTest` | JSON serialization and deserialization | JSON mapper, `@JacksonComponent` beans, `JacksonTester` | `jackson-test` |
| `@WebFluxTest` | Reactive controllers | WebFlux infrastructure, `WebTestClient` | `webflux-test` |
| `@SpringBootTest` | Several layers together | Full application context | `test` |

All slices except `@SpringBootTest` skip regular `@Component` and `@ConfigurationProperties` beans. Use `@Import` or `@EnableConfigurationProperties` to add what you need.

Test code for each slice: [webmvctest.md](webmvctest.md), [datajpatest.md](datajpatest.md), [restclienttest.md](restclienttest.md), [jsontest.md](jsontest.md), [springboottest.md](springboottest.md), [mockito-unit-tests.md](mockito-unit-tests.md). For the other slices, follow the pattern of the closest one above and see <https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html>.

## Choosing

- **Plain unit test**: logic with no Spring behaviour. Construct the class directly and mock collaborators with Mockito.
- **`@WebMvcTest`**: request mapping, path and query binding, validation, status codes, headers, JSON shape, exception handlers, and filters or security rules you import.
- **`@DataJpaTest`**: derived and `@Query` methods, mappings, cascades, lazy loading, constraints. Prefer a real database through Testcontainers when the behaviour depends on the database.
- **`@RestClientTest`**: request URL, method, headers and body your client sends, and how it handles responses and errors.
- **`@JsonTest`**: custom serializers, `@JsonView`, naming, date formats.
- **`@SpringBootTest`**: wiring across layers, transactions that span services and repositories, and filters that need the whole context.

## Common mistakes

1. **`@SpringBootTest` for everything.** It slows the suite. Use a slice unless several layers must be wired.
2. **`@WebMvcTest` without mocking the controller's dependencies.** The context fails with `NoSuchBeanDefinitionException`. Add `@MockitoBean` for each service the controller injects.
3. **Mocking repositories in `@DataJpaTest`.** It defeats the purpose of the slice.
4. **Expecting a slice to include your `@Configuration` or `SecurityFilterChain` beans.** Slices exclude `@Configuration` classes from scanning. Add them with `@Import`.
5. **Putting broad scanning or feature configuration on the `@SpringBootApplication` class.** Every slice then picks it up. Move it to a separate `@Configuration` class and import it where needed.
6. **Autowiring `JacksonTester` in a non-`@JsonTest` test without `@AutoConfigureJsonTesters`.** The bean is missing.
7. **Combining slices in one class.** Each class uses one slice annotation.
8. **Every test class with its own `@MockitoBean` set or properties.** Each variation creates a new cached context. See [context-caching.md](context-caching.md).

## Modern Java in tests

Boot 4 requires Java 17. Records and text blocks are always available. `getFirst()`, `getLast()` and `reversed()` need Java 21. Check `java.version` before using them.

```java
record OrderRequest(String product, int quantity) {}

var json = """
  {"product": "Laptop", "quantity": 2}
  """;
```
