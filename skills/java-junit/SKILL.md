---
name: java-junit
description: 'Use this skill when writing, reviewing, refactoring or fixing Java tests with JUnit 6 (Jupiter), and with AssertJ and Mockito where the project uses them. It covers test structure and naming, assertions, parameterized and nested tests, Mockito annotations, deterministic time and randomness, unit versus integration test naming (*Test, and *IntegrationTest or *IT), and guardrails against skipping or deleting failing tests. It assumes JUnit is already set up in the build. Do not use it to configure Maven or Gradle, or to migrate between JUnit versions.'
license: MIT
metadata:
  author: Luke Hackett
  version: "1.0.0"
---

# Java Testing with JUnit 6, AssertJ and Mockito

Guidance for fast, deterministic Java tests. JUnit 6 (Jupiter) is already set up in the build; do not add or change dependencies, plugins or build configuration.

## First: detect, don't impose

1. Read the existing tests in `src/test/java` and copy their conventions: class suffix (`*Test` or `*Tests`), method naming, assertion library, static imports, mocking style.
2. Check `pom.xml` or `build.gradle*` only to see which libraries are present (AssertJ, Mockito). Do not introduce AssertJ or Mockito into a project that lacks them without asking.
3. Only when the project has no tests to copy, fall back to `<ClassName>Test` and method names such as `place_should_saveAndNotify_when_itemValid`.

## JUnit 6 notes

JUnit 6 needs Java 17 or later, uses one version number for Platform, Jupiter and Vintage, and keeps the `org.junit.jupiter.api.*` packages. Things to know when writing tests:

- `MethodOrderer.Alphanumeric` no longer exists. Prefer tests that do not depend on order. Use `MethodOrderer.DisplayName` or `@Order` only when order is part of the scenario.
- `@Nested` classes run in a deterministic but intentionally non-obvious order, so do not rely on it. `@TestMethodOrder` and `@TestClassOrder` on an outer class are inherited by its `@Nested` classes.
- `@CsvSource` and `@CsvFileSource` use FastCSV: no characters are allowed after a closing quote, header-related attributes such as `ignoreLeadingAndTrailingWhitespace` also apply to the header row, and `@CsvFileSource(lineSeparator)` is gone.
- Parameterized `String` to `Locale` conversion expects BCP 47 tags (`en-GB`), not `en_GB`.

Prefer the newer features when the version in use has them (check the version in the build):

- `@ParameterizedClass` runs a whole test class once per set of arguments.
- `@TempDir` for files and directories. From 6.1 it has a configurable deletion strategy.
- From 6.1, the built-in `@DefaultLocale`, `@DefaultTimeZone` and `@SetSystemProperty` extensions. On 6.0.x, set and restore these in try/finally.
- `assertInstanceOf`, `assertThrowsExactly` and `@Timeout`.

Read the release notes for the version in use (<https://docs.junit.org/current/release-notes/>) before relying on a newer API.

## Writing tests

- Follow arrange, act, assert, and test one behavior per test. Do not put loops or conditionals in a test; use `@ParameterizedTest` for multiple inputs.
- Test classes and methods can be package-private. Do not make them `public` unless the project does.
- Set up per-test state in `@BeforeEach`, never in shared mutable fields. Never use `static` mutable state shared across tests.
- When Mockito is available, declare collaborators with `@Mock` and the class under test with `@InjectMocks`. Mockito creates them fresh for each test, so they replace the `@BeforeEach` setup.
- Use `@TempDir` for files instead of writing to fixed paths.
- Use `@DisplayName` only if the project does.

## Assertions

Match the project's library. If the project uses AssertJ, prefer it for collections, strings and exceptions. The patterns (soft assertions, `assertThatThrownBy`, `extracting`, `containsExactly`, `usingRecursiveComparison`) are in `references/assertj-and-mockito.md`.

Plain Jupiter, with the expected value first:

```java
assertEquals(expected, actual, () -> "total for order " + order.id());   // lazy message

var ex = assertThrowsExactly(IllegalArgumentException.class, () -> orders.place(""));
assertEquals("item must not be blank", ex.getMessage());

assertAll("address",                                                     // reports every failure
    () -> assertEquals("London", address.city()),
    () -> assertEquals("N1 9GU", address.postcode()));
```

- Assert on outcomes and state, not on how many times internals were called.
- Compare values; avoid bare `assertNotNull`.
- Never catch `AssertionError` or `Exception` to make a test pass.
- Every test must assert something observable. Never add assertion-free tests to raise a coverage number.

## Mocking (Mockito)

- Mock **collaborators across a boundary** (repository, HTTP client, clock, message sender). Do **not** mock value objects, records, collections, `String`, or the class under test; use real instances or simple fakes.
- Prefer a hand-written fake over a mock when the interaction is stateful.
- Use the Mockito annotations, not `Mockito.mock(...)` or `MockitoAnnotations.openMocks(...)`: `@ExtendWith(MockitoExtension.class)` on the class, then `@Mock`, `@InjectMocks`, `@Captor` and, rarely, `@Spy`.
- `@InjectMocks` passes `null` for any constructor parameter it has no mock or spy for. If the class under test also takes something you should not mock, such as a `Clock`, construct it explicitly in `@BeforeEach` instead.
- Strict stubs are the default with `MockitoExtension`, so an unused stub fails the test (`UnnecessaryStubbingException`). Fix the test. Relax with `@MockitoSettings(strictness = Strictness.LENIENT)` only for a justified shared setup.
- Avoid `mockStatic` and `mockConstruction`; wrap the static call behind an interface.
- On JDK 21 or later, Mockito may print a dynamic-agent warning. Leave the build as it is and mention the warning to the user instead of editing build files.

## Determinism

- Time: inject `java.time.Clock` (`Clock.fixed(...)`) and call `Instant.now(clock)`. Avoid `Instant.now()` and `LocalDate.now()` in code under test.
- Randomness: inject a `Random` or `RandomGenerator` with a fixed seed. Log the seed if it is generated.
- Do not depend on default locale, time zone, file encoding, network, or wall-clock sleeps. Set them explicitly, using the JUnit 6.1 extensions listed above where available.
- Injecting a `Clock` or `Random` changes production code. A small change like this is fine if behavior stays the same and you say so in your report. Anything larger falls under guardrail 2.

## Unit vs integration tests

| | Unit test | Integration test |
| --- | --- | --- |
| Class name | Project's unit suffix, `<ClassName>Test` by default | `*IntegrationTest` if the project already uses it, otherwise `*IT` |
| Speed | Milliseconds, no I/O | May use Docker, a database or the network |

Pick the integration test suffix by looking at the project, not by preference:

1. Search for existing integration tests: `find . -name '*IntegrationTest.java' -not -path '*/build/*' -not -path '*/target/*'`.
2. If any `*IntegrationTest.java` file exists, name new integration tests `*IntegrationTest.java`, even if `*IT.java` files exist too.
3. If none exist, name new integration tests `*IT.java`.

Put a new integration test next to the existing ones (same source set and package layout). If there are none, mirror the package of the class under test in `src/test/java`.

Do not change build configuration so the new name is picked up. If the project has integration tests, the build already handles its suffix. If you cannot tell whether a build runs the chosen suffix, say so in your report.

## Agent guardrails

1. **Never** delete, comment out, `@Disabled`, weaken (looser assertion, wider tolerance, swallowed exception) or skip a failing test to get green. Find the cause.
2. Decide which side is wrong, the test or the production code. If the fix changes **production behavior**, stop and ask the user first. If the test encodes an obviously stale expectation, say so and propose the change.
3. Do not add `-DskipTests`, `-Dmaven.test.skip`, `-x test` or `failIfNoTests=false` to make a build pass.
4. Do not mock the class under test or assert on mock internals to "prove" correctness.
5. Run the narrowest test first, then the full build. Prefer the project wrapper (`./mvnw`, `./gradlew`) when present.
   - Unit test, Maven: `mvn -q -Dtest=OrdersTest test` (one method: `-Dtest='OrdersTest#place_should_saveAndNotify_when_itemValid'`).
   - Unit test, Gradle: `./gradlew test --tests 'demo.OrdersTest'`.
   - Integration test: these do not run under the unit test commands above. With Maven they run in Failsafe, which takes `-Dit.test=OrdersIT` and runs with `mvn verify`. With Gradle, find the project's integration test task in the build file or with `./gradlew tasks --all`, and pass `--tests` to it.
   - Full build: `mvn verify` or `./gradlew check`.
6. Flaky test: reproduce by rerunning, then remove the nondeterminism (time, order, shared state, async waits). Do not add retries.
7. New code gets new tests beside the existing ones, in the same style: happy path, boundaries, error cases.

## References

- `references/assertj-and-mockito.md`: AssertJ patterns, Mockito strictness and captors, when not to mock, parameterized and nested tests.
