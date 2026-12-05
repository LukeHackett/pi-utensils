# spring-boot-testing

`spring-boot-testing` helps Pi write, review, and fix tests in a Spring Boot 4 project (Spring Framework 7, JUnit 6, Jackson 3).

## Use it when

- You are adding or changing tests, or choosing which type of test to write.
- A Spring test suite is slow or failing and you want it diagnosed.

## What it does

- Picks the narrowest test that gives confidence: a plain unit test, a test slice (`@WebMvcTest`, `@DataJpaTest`, `@RestClientTest`, `@JsonTest`), or `@SpringBootTest`.
- Shows the Boot 4 APIs, including `MockMvcTester`, `RestTestClient`, `@MockitoBean`, and Testcontainers with `@ServiceConnection`.
- Covers Failsafe `*IT` tests, AssertJ, Instancio, and Spring context caching.
- Has one reference guide for each kind of test.

## Related skills

[java-junit](../java-junit/README.md), [java-testcontainers](../java-testcontainers/README.md), and [spring-boot-security](../spring-boot-security/README.md).

## More detail

See the [SKILL.md](../../../skills/spring-boot-testing/SKILL.md) file.
