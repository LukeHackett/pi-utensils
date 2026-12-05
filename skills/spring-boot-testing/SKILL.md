---
name: spring-boot-testing
description: 'Write, review and fix tests in a Spring Boot 4 project (Spring Framework 7, JUnit 6, Jackson 3). Choose between plain unit tests and test slices (@WebMvcTest, @DataJpaTest, @RestClientTest, @JsonTest, @SpringBootTest), and use MockMvcTester, RestTestClient, @MockitoBean, Testcontainers with @ServiceConnection, Failsafe *IT tests, AssertJ, Instancio and context caching. Use when adding or changing tests, choosing a test type, or diagnosing a slow or failing Spring test suite.'
license: MIT
metadata:
  author: Luke Hackett
  version: "2.0.0"
---

# Spring Boot 4 Testing

Guidance for testing Spring Boot 4 applications: pick the narrowest test that gives confidence, then write it with the Boot 4 APIs. Examples assume Java 17 or later, Spring Framework 7, JUnit 6 and Jackson 3.

The test code in the references was checked by compiling and running equivalent tests against Spring Boot 4.1.1 on Java 17 in a small sample app (`Order`, `OrderService`, `OrderController`). Testcontainers examples were compile-checked only, because no Docker daemon was available. A few APIs exist only in newer Spring Framework releases (for example `expectBodyList` and `MockMvcTester.multipart()` in 7.1). The references use only what Boot 4.1 provides.

## Workflow

1. Read the build file. Confirm the Spring Boot 4.x version and note the build tool.
2. Read two or three existing tests in `src/test` and copy their conventions: class suffix, naming, assertion style, static imports.
3. Choose the narrowest test type using the table below. Add only the test starters that type needs (see [Dependencies](#dependencies)). Do not change versions.
4. Write the tests in this order: main scenario, other valid paths and edge cases, then errors and invalid input.
5. Run them. Unit and slice tests run with `./mvnw test` (or `./gradlew test`). Classes named `*IT` need `./mvnw verify` (see [failsafe-integration-tests.md](references/failsafe-integration-tests.md)).

## Boot 4 essentials

- Use `@MockitoBean` and `@MockitoSpyBean`. `@MockBean` and `@SpyBean` do not exist.
- Each technology has a `spring-boot-starter-<technology>-test` starter, and each one includes `spring-boot-starter-test`.
- Test annotations live in technology-specific packages, for example `org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest`. A wrong import is the most common failure when writing from memory. Check the package table.
- Jackson 3 (`tools.jackson`) is the default JSON library.
- Use `RestTestClient` for REST endpoint tests. `TestRestTemplate` is deprecated for removal (since 4.2.0, removal planned for 4.4.0).
- Testcontainers 2.x uses `testcontainers-<module>` artifacts and non-generic container classes.
- JUnit 6 is the default. Use `org.junit.jupiter.api` annotations.

Starters, the package table and pitfalls: [references/boot-4-specifics.md](references/boot-4-specifics.md).

## Which test?

| Scenario | Use | Reference |
| --- | --- | --- |
| Business logic with mockable collaborators | Plain JUnit and Mockito, no Spring | [mockito-unit-tests.md](references/mockito-unit-tests.md) |
| Controller, HTTP semantics, validation, JSON mapping | `@WebMvcTest` with `MockMvcTester` | [webmvctest.md](references/webmvctest.md), [mockmvc-tester.md](references/mockmvc-tester.md) |
| Repository and JPA queries | `@DataJpaTest` (real database via Testcontainers when behaviour matters) | [datajpatest.md](references/datajpatest.md) |
| HTTP client calling an external API | `@RestClientTest` with `MockRestServiceServer` | [restclienttest.md](references/restclienttest.md) |
| JSON serialization of a type | `@JsonTest` | [jsontest.md](references/jsontest.md) |
| Whole application, filters, transactions across layers | `@SpringBootTest` | [springboottest.md](references/springboottest.md) |
| Whole application over real HTTP | `@SpringBootTest(webEnvironment = RANDOM_PORT)` with `RestTestClient` | [resttestclient.md](references/resttestclient.md) |
| Security rules on endpoints | `@WebMvcTest` plus Spring Security test support | `spring-boot-security` skill (its testing reference) |
| Other slices (JDBC, Mongo, Redis, WebFlux) | See the table in [test-slices-overview.md](references/test-slices-overview.md) | |

```text
Testing a controller endpoint?          -> @WebMvcTest + MockMvcTester
Testing repository queries?             -> @DataJpaTest (+ Testcontainers for real DB behaviour)
Testing a service's business logic?     -> plain JUnit + Mockito (no Spring context)
Testing an external API client?         -> @RestClientTest + MockRestServiceServer
Testing JSON mapping of a type?         -> @JsonTest
Testing several layers together?        -> @SpringBootTest with minimal config
```

## Reference index

Tests by layer:

- [test-slices-overview.md](references/test-slices-overview.md): decision matrix, all slices, common mistakes
- [springboottest.md](references/springboottest.md): `@SpringBootTest`, web environments, test configuration, properties
- [webmvctest.md](references/webmvctest.md): controller slice
- [mockmvc-tester.md](references/mockmvc-tester.md): AssertJ-style `MockMvcTester`
- [mockmvc-classic.md](references/mockmvc-classic.md): Hamcrest-style `MockMvc` (still supported)
- [resttestclient.md](references/resttestclient.md): `RestTestClient`
- [restclienttest.md](references/restclienttest.md): REST client slice
- [jsontest.md](references/jsontest.md): JSON slice with Jackson 3
- [datajpatest.md](references/datajpatest.md): JPA slice
- [mockito-unit-tests.md](references/mockito-unit-tests.md): unit tests without Spring

Tools and infrastructure:

- [mockitobean.md](references/mockitobean.md): `@MockitoBean`, `@MockitoSpyBean`, `@TestBean`
- [testcontainers.md](references/testcontainers.md): `@ServiceConnection`, container beans, databases, brokers
- [failsafe-integration-tests.md](references/failsafe-integration-tests.md): why `*IT` classes may silently never run
- [instancio.md](references/instancio.md): generating test objects
- [assertj-basics.md](references/assertj-basics.md) and [assertj-collections.md](references/assertj-collections.md): assertions
- [context-caching.md](references/context-caching.md): keeping the suite fast
- [boot-4-specifics.md](references/boot-4-specifics.md): starters, packages, Jackson 3, test clients, pitfalls

Related skills: `java-junit` (JUnit, parameterized and nested tests, deterministic time), `java-testcontainers` (generic container lifecycle and CI), `spring-boot-security` (security testing), `java-springboot` (application code).

> **Maven pitfall:** Failsafe declared only in `<pluginManagement>` means `*IT` tests never run and the build still passes. Declare it in `<build><plugins>` with the `integration-test` and `verify` goals, and run `./mvnw verify`.

## Dependencies

Add the starter for the technology under test, with test scope. Each test starter already includes `spring-boot-starter-test` (JUnit, AssertJ, Mockito, Awaitility, JSONassert, JsonPath), so do not declare it as well.

| Testing | Maven artifact (`org.springframework.boot`) |
| --- | --- |
| `@WebMvcTest`, `MockMvcTester`, `RestTestClient` | `spring-boot-starter-webmvc-test` |
| `@DataJpaTest` | `spring-boot-starter-data-jpa-test` |
| `@RestClientTest` | `spring-boot-starter-restclient-test` |
| `@JsonTest` outside a web or REST client project | `spring-boot-starter-jackson-test` |
| Spring Security (`@WithMockUser`, `csrf()`) | `spring-boot-starter-security-test` |
| Bean Validation | `spring-boot-starter-validation-test` |
| Flyway | `spring-boot-starter-flyway-test` |
| `@ServiceConnection`, `@ImportTestcontainers` | `spring-boot-testcontainers` |
| `@DataJdbcTest`, `@DataMongoTest`, `@DataRedisTest`, `@WebFluxTest` | `spring-boot-starter-data-jdbc-test`, `-data-mongodb-test`, `-data-redis-test`, `-webflux-test` |

`spring-boot-starter-webmvc-test` already includes the `spring-boot-resttestclient` module. `spring-boot-starter-restclient-test` does not, so add `spring-boot-resttestclient` if a REST-client-only project needs `RestTestClient`.

Maven:

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-webmvc-test</artifactId>
  <scope>test</scope>
</dependency>
```

Gradle:

```groovy
testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
testImplementation 'org.springframework.boot:spring-boot-testcontainers'
testImplementation 'org.testcontainers:testcontainers-postgresql'
testImplementation 'org.testcontainers:testcontainers-junit-jupiter'
```

Testcontainers module versions are managed by the Boot BOM. Instancio is not, so give it a version. Official reference: <https://docs.spring.io/spring-boot/reference/testing/index.html>.

## Practices

- **Test pyramid.** Many fast unit tests, fewer slices, few full-context tests. Reach for `@SpringBootTest` only when several layers must work together.
- **AssertJ.** Prefer fluent AssertJ over Hamcrest in new tests. Prefer `MockMvcTester` and `RestTestClient` over the Hamcrest-style APIs.
- **Real database for query behaviour.** Use Testcontainers when SQL dialect, constraints or JSON columns matter. H2 is fine for simple mapping tests.
- **Name tests by behaviour.** `@DisplayName` is optional. Follow the project's convention first.
- **Test realistic scenarios.** Use data and flows that resemble production, and cover error paths as carefully as the happy path.
- **Share setup.** Extract helper methods for repeated object creation and mock stubbing.
- **Hard-to-test code.** If one method needs a long list of unrelated scenarios and heavy mocking, suggest extracting smaller units and ask the user before refactoring. If they decline, write the tests anyway.
- **Coverage.** Use the project's existing JaCoCo setup and thresholds. Do not chase a percentage. Prioritise business-critical paths, complex calculations, error handling and integration points, and assert on behaviour rather than just executing lines.
