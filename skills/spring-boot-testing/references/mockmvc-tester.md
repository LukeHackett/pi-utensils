# MockMvcTester

AssertJ-style web tests for Spring MVC. Part of Spring Framework (`org.springframework.test.web.servlet.assertj.MockMvcTester`). `@WebMvcTest` auto-configures it when AssertJ is on the classpath. In `@SpringBootTest`, add `@AutoConfigureMockMvc`.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {

  @Autowired
  MockMvcTester mvc;

  @MockitoBean
  OrderService orderService;
}
```

Wrap a request or a result in `assertThat(...)`. No checked exceptions are involved, so test methods do not declare `throws Exception` (unless a helper such as `JacksonTester.write` does).

## Recommended: convert the body to an object

```java
assertThat(mvc.get().uri("/orders/{id}", 1L))
  .hasStatusOk()
  .bodyJson()
  .convertTo(OrderResponse.class)
  .satisfies(order -> {
    assertThat(order.status()).isEqualTo("PENDING");
    assertThat(order.total()).isEqualByComparingTo("99.99");
  });
```

### Lists

`convertTo` takes a `Class` or an AssertJ `AssertFactory`. Use `InstanceOfAssertFactories.list` for collections:

```java
import static org.assertj.core.api.InstanceOfAssertFactories.list;

assertThat(mvc.get().uri("/orders"))
  .hasStatusOk()
  .bodyJson()
  .convertTo(list(OrderResponse.class))
  .hasSize(2)
  .extracting(OrderResponse::status)
  .containsExactly("PENDING", "COMPLETED");
```

There is no `TypeReference` overload. Do not import a Jackson `TypeReference`.

## JSON path (when conversion is not practical)

```java
assertThat(mvc.get().uri("/orders/1"))
  .hasStatusOk()
  .bodyJson()
  .extractingPath("$.status").asString().isEqualTo("PENDING");

assertThat(mvc.get().uri("/orders/1"))
  .bodyJson()
  .hasPath("$.id")
  .doesNotHavePath("$.error");
```

Compare whole documents with `isLenientlyEqualTo(String)` or `isStrictlyEqualTo(String)` (also accept a `Resource`). Plain text: `.bodyText().contains("PENDING")` or `.hasBodyTextEqualTo("...")`.

## Status

```java
.hasStatusOk()                       // 200
.hasStatus(HttpStatus.CREATED)       // 201
.hasStatus(404)                      // any code
.hasStatus2xxSuccessful()
.hasStatus4xxClientError()
.hasStatus5xxServerError()
```

There are no `hasStatusBadRequest()`, `hasStatusNotFound()`, `hasStatusUnauthorized()` or `hasStatusForbidden()` methods. Use `hasStatus(HttpStatus.BAD_REQUEST)` and so on.

## Content type and headers

```java
assertThat(mvc.get().uri("/orders/1"))
  .hasContentType(MediaType.APPLICATION_JSON)
  .hasContentTypeCompatibleWith(MediaType.APPLICATION_JSON)
  .hasHeader("X-Api-Version", "v1")       // exact value
  .containsHeader("X-Request-Id")         // present
  .doesNotContainHeader("X-Deprecated");
```

For more control, use `.headers()` (`HttpHeadersAssert`). It offers `hasValue`, `hasSingleValue`, `hasExactlyValues` and `hasHeaderSatisfying(name, values -> ...)`. Use `hasHeaderSatisfying` for a regex match, because Hamcrest matchers are not accepted.

```java
assertThat(mvc.get().uri("/orders/1"))
  .headers()
  .hasHeaderSatisfying("X-Request-Id", values -> assertThat(values).first().asString().matches("[a-z0-9-]+"));
```

## Requests

```java
// POST with a JSON body
mvc.post().uri("/orders")
  .contentType(MediaType.APPLICATION_JSON)
  .content("""
    {"product": "Laptop", "quantity": 2}
    """)

// Path and query parameters
mvc.get().uri("/orders/{id}", 1L)
mvc.get().uri("/orders?status={status}&page={page}", "PENDING", 0)

// Headers
mvc.get().uri("/orders/1").header("X-Api-Key", "secret")

// API version (Spring Framework 7 API versioning)
mvc.get().uri("/orders/1").apiVersion("1.1")
```

A request builder is also `assertThat`-able directly. Call `.exchange()` first when you want several `assertThat` calls against one response, or `.debug()` to print it:

```java
var result = mvc.get().uri("/orders/1").exchange();
assertThat(result).hasStatusOk();
assertThat(result).bodyJson().extractingPath("$.status").asString().isEqualTo("PENDING");
```

## Error responses

Handled errors are ordinary responses. If the application returns `ProblemDetail` (RFC 9457), convert to it:

```java
@Test
void shouldReturnProblemDetailWhenOrderMissing() {
  given(orderService.findById(999L)).willThrow(new OrderNotFoundException(999L));

  assertThat(mvc.get().uri("/orders/999"))
    .hasStatus(HttpStatus.NOT_FOUND)
    .bodyJson()
    .convertTo(ProblemDetail.class)
    .satisfies(problem -> assertThat(problem.getDetail()).isEqualTo("Order 999 not found"));
}
```

A `@Valid` failure returns `400` with no body unless the application adds an error format. Assert only the status in that case.

### Unhandled exceptions

`MockMvcTester` records an exception that no handler resolved instead of throwing it. The exception is wrapped in a `ServletException`, so assert on the cause.

```java
@Test
void shouldCaptureUnhandledException() {
  given(orderService.findById(5L)).willThrow(new IllegalStateException("boom"));

  assertThat(mvc.get().uri("/orders/5"))
    .failure()
    .hasCauseInstanceOf(IllegalStateException.class)
    .rootCause().hasMessage("boom");

  assertThat(mvc.get().uri("/orders/5")).hasFailed();   // or doesNotHaveFailed()
}
```

## Other result assertions

On the result of `assertThat(mvc...)`: `.cookies()`, `.request()`, `.handler()`, `.hasForwardedUrl(...)`, `.hasRedirectedUrl(...)`, `.hasErrorMessage(...)` and `.debug()`. For controllers that render views, `.model()`, `.viewName()`, `.hasViewName("...")` and `.flash()` apply. They fail on `@RestController` methods because there is no `ModelAndView`. Async requests: `mvc.get().uri(...).asyncExchange()`.

## Classic `MockMvc` matchers

To reuse existing `ResultMatcher` objects, use `.matches(status().isOk())`. See [mockmvc-classic.md](mockmvc-classic.md) for the Hamcrest style.

## Key points

1. Prefer `convertTo(...)` over `extractingPath(...)`. It is type-safe and refactor-friendly.
2. Use `satisfies(...)` for several assertions on one converted object.
3. Use `list(Type.class)` for collections.
4. Assert unhandled exceptions with `.failure()`.
5. Import `org.assertj.core.api.Assertions.assertThat` statically.
