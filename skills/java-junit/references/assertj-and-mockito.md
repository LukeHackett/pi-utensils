# AssertJ and Mockito patterns

Snippets assume JUnit 6, AssertJ 3.x and Mockito 5. Type and method names such as `Orders`, `Repo` and `place` are illustrative.

## AssertJ

Use only if the project already depends on `org.assertj:assertj-core` (or the user agrees). Import statically from `org.assertj.core.api.Assertions`.

```java
// collections
assertThat(people).hasSize(2).extracting(Person::name).containsExactly("Ann", "Bob");
assertThat(people).extracting(Person::name, Person::age)
    .containsExactlyInAnyOrder(tuple("Bob", 25), tuple("Ann", 30));
assertThat(people).filteredOn(p -> p.age() > 26).singleElement();
assertThat(people).allSatisfy(p -> assertThat(p.age()).isPositive());
assertThat(Map.of("k", 1)).containsOnly(entry("k", 1));

// object graphs (records and POJOs without equals)
assertThat(actual).usingRecursiveComparison().isEqualTo(expected);

// exceptions
assertThatThrownBy(() -> Integer.parseInt("x"))
    .isInstanceOf(NumberFormatException.class)
    .hasMessageContaining("\"x\"");
assertThatExceptionOfType(IllegalStateException.class)
    .isThrownBy(() -> service.run())
    .withMessage("boom")
    .withCauseInstanceOf(RuntimeException.class);
assertThatCode(() -> parse("1")).doesNotThrowAnyException();

// optionals
assertThat(Optional.of("x")).contains("x");
assertThat(Optional.empty()).isEmpty();
```

Prefer `containsExactly` (order matters) or `containsExactlyInAnyOrder` over `contains`, which passes with extra elements. `extracting` gives readable diffs on failure.

### Soft assertions (report all failures)

```java
SoftAssertions.assertSoftly(s -> {
    s.assertThat(result.status()).isEqualTo(200);
    s.assertThat(result.body()).contains("ok");
});
```

or per class with the JUnit extension (bundled in `assertj-core`):

```java
@ExtendWith(SoftAssertionsExtension.class)
class ResultTest {
    @InjectSoftAssertions SoftAssertions softly;   // org.assertj.core.api.junit.jupiter
    @Test void t() { softly.assertThat(1).isEqualTo(1); }
}
```

Jupiter equivalent: `assertAll(() -> ..., () -> ...)`.

Stay on AssertJ 3.x unless the project already uses 4.

## Mockito

Uses `org.mockito:mockito-junit-jupiter`, which the project must already have. Use the annotations (`@Mock`, `@InjectMocks`, `@Captor`, `@Spy`) with `@ExtendWith(MockitoExtension.class)`.

```java
@ExtendWith(MockitoExtension.class)
class OrdersTest {
    @Mock Orders.Repo repo;
    @Mock Orders.Notifier notifier;
    @Captor ArgumentCaptor<String> message;
    @InjectMocks Orders orders;

    @Test
    void place_should_saveAndNotify() {
        var result = orders.place("book");

        verify(repo).save(result);
        verify(notifier).send(message.capture());
        assertThat(message.getValue()).startsWith("placed book");
    }

    @Test
    void require_should_throw_when_missing() {
        when(repo.find(7L)).thenReturn(Optional.empty());

        assertThrows(NoSuchElementException.class, () -> orders.require(7L));
    }
}
```

- **Constructor injection**: `@InjectMocks` picks the biggest constructor and passes `null` for parameters it has no mock or spy for. If the class under test also takes a `Clock` or another real object, build it in `@BeforeEach` instead.
- **Strictness**: `MockitoExtension` uses strict stubs. A stub that is never used fails the test with `UnnecessaryStubbingException`. Argument mismatches on a stubbed method are also reported (`PotentialStubbingProblem`). Opt out per class or nested class with `@MockitoSettings(strictness = Strictness.LENIENT)`, or per stub with `lenient().when(...)`.
- **Stubbing**: `when(x.m()).thenReturn(v)`. For `void` methods or to throw, use `doThrow(...).when(x).m()`. Prefer returning values over verifying calls.
- **Verification**: verify side effects that are the behavior (a message sent, an entity saved). Use `verify(x, never()).m()` for "must not happen". Avoid `verifyNoMoreInteractions` as a default, because it couples tests to implementation.
- **Captors**: `@Captor ArgumentCaptor<T>` or `ArgumentCaptor.forClass(T.class)`. Assert on `getValue()` or `getAllValues()`.
- **Argument matchers**: if one argument uses a matcher (`any()`, `eq()`), all must.
- **Do not mock**: records and value objects, collections, `String`, types you own that are simple data, the class under test, or `java.time.Clock` (use `Clock.fixed`). Prefer an in-memory fake repository over a mock when the test would otherwise stub several calls.
- **Mock only what you own at the boundary**: wrap third-party types in your own interface and mock that.

## Parameterized and nested tests

```java
@ParameterizedTest
@NullAndEmptySource
@ValueSource(strings = {" ", "\t"})
void rejectsBlank(String item) { ... }

@ParameterizedTest(name = "sign({0}) = {1}")
@CsvSource({"-5,-1", "0,0", "9,1"})
void sign(int in, int out) { ... }

@ParameterizedTest
@MethodSource("pairs")
void viaMethodSource(int in, int out) { ... }
static Stream<Arguments> pairs() { return Stream.of(Arguments.of(-2, -1), Arguments.of(2, 1)); }
```

`@Nested` classes see the outer class's mocks and `@BeforeEach`.
