# @JsonTest

Tests that a type serializes to and from the JSON you expect. Spring Boot 4 uses Jackson 3 by default (`tools.jackson`). Dependency: `spring-boot-starter-jackson-test` (also included by `spring-boot-starter-webmvc-test` and `spring-boot-starter-restclient-test`).

```java
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import org.springframework.boot.test.json.JacksonTester;
```

## What it configures

The JSON mapper (`tools.jackson.databind.json.JsonMapper`), `@JacksonComponent` beans, Jackson `JacksonModule` beans, and the tester helpers. Jackson 2, Gson and Jsonb are supported through their own testers (`GsonTester`, `JsonbTester`). Jackson 2 is deprecated.

## Test

```java
@JsonTest
class OrderJsonTest {

  @Autowired
  JacksonTester<OrderResponse> json;

  @Test
  void shouldSerialize() throws Exception {
    var content = json.write(new OrderResponse(1L, "PENDING", new BigDecimal("9.99")));

    assertThat(content).hasJsonPathNumberValue("$.id");
    assertThat(content).extractingJsonPathStringValue("$.status").isEqualTo("PENDING");
  }

  @Test
  void shouldDeserialize() throws Exception {
    var order = json.parseObject("""
      {"id": 1, "status": "PENDING", "total": 9.99}
      """);

    assertThat(order.status()).isEqualTo("PENDING");
    assertThat(order.total()).isEqualByComparingTo("9.99");
  }
}
```

`JacksonTester.write` and `parseObject` declare `IOException`, so the test methods declare `throws Exception`.

Compare against a file with `assertThat(content).isEqualToJson("expected-order.json")`, which resolves relative to the test class. Use `assertThat(content).isStrictlyEqualToJson(...)` to require exact structure.

For a number at a JSON path, `isEqualTo` may fail on the numeric type. Use `satisfies`:

```java
assertThat(content).extractingJsonPathNumberValue("$.total")
  .satisfies(total -> assertThat(total.doubleValue()).isCloseTo(9.99, within(0.001)));
```

## Using the testers without Spring

Outside `@JsonTest`, build the tester by hand and call `initFields`:

```java
class OrderJsonUnitTest {

  private JacksonTester<OrderResponse> json;

  @BeforeEach
  void setUp() {
    JacksonTester.initFields(this, JsonMapper.builder().build());
  }
}
```

`JsonMapper` is `tools.jackson.databind.json.JsonMapper`.

## Testers in other slices

`JacksonTester` is not available in `@WebMvcTest` or `@SpringBootTest` unless you add `@AutoConfigureJsonTesters` (`org.springframework.boot.test.autoconfigure.json`). Without it, `@Autowired JacksonTester<...>` fails with `No qualifying bean`.

## Custom serializers

A class annotated with `@JacksonComponent` (`org.springframework.boot.jackson.JacksonComponent`) is picked up by `@JsonTest` and `@WebMvcTest`. Other custom modules need `@Import`.

## Jackson 3 notes

- The package root is `tools.jackson`, not `com.fasterxml.jackson`. Jackson annotations such as `@JsonProperty` remain in `com.fasterxml.jackson.annotation`.
- `@JsonComponent` became `@JacksonComponent`.
- `ObjectMapper` became `JsonMapper`. `@JsonTest` injects the Jackson 3 `JsonMapper`.
- Jackson 3 exceptions are unchecked.

## Key points

1. Test custom serializers, `@JsonView`, naming strategies and date formats here.
2. Do not test plain getters. Test the contract with clients.
3. Prefer a stored JSON file for large documents.
4. For controller responses, assert on the response with [MockMvcTester](mockmvc-tester.md) instead.
