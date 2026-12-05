# @WebMvcTest

Tests Spring MVC controllers without a server or the rest of the application. Dependency: `spring-boot-starter-webmvc-test`.

```java
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
```

## Basic structure

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {

  @Autowired
  MockMvcTester mvc;

  @MockitoBean
  OrderService orderService;
}
```

Every bean the controller injects must be supplied, usually with `@MockitoBean`. A missing one fails the context with `NoSuchBeanDefinitionException`.

## What is loaded

Scanning is limited to `@Controller`, `@ControllerAdvice`, `@JacksonComponent`, `Converter`, `GenericConverter`, `Filter`, `HandlerInterceptor`, `WebMvcConfigurer`, `WebMvcRegistrations` and `HandlerMethodArgumentResolver` beans. Regular `@Component`, `@Service` and `@Configuration` classes are not loaded. `MockMvc` and `MockMvcTester` are auto-configured, and `RestTestClient` is available with `@AutoConfigureRestTestClient`.

To include a `@Configuration` class (for example a `SecurityFilterChain`), use `@Import`. Keep such classes small, so importing one does not drag in unrelated beans such as a `DataSource`.

## GET and JSON assertions

Prefer converting the body to a typed object. It survives renames and gives readable failures.

```java
@Test
void shouldReturnOrder() {
  given(orderService.findById(1L))
    .willReturn(new OrderResponse(1L, "PENDING", new BigDecimal("99.99")));

  assertThat(mvc.get().uri("/orders/{id}", 1L))
    .hasStatusOk()
    .hasContentType(MediaType.APPLICATION_JSON)
    .bodyJson()
    .convertTo(OrderResponse.class)
    .satisfies(order -> {
      assertThat(order.status()).isEqualTo("PENDING");
      assertThat(order.total()).isEqualByComparingTo("99.99");
    });
}
```

More assertions, lists, headers, failures and `ProblemDetail`: [mockmvc-tester.md](mockmvc-tester.md).

## POST with a request body

With a text block:

```java
@Test
void shouldCreateOrder() {
  given(orderService.create(any(OrderRequest.class))).willReturn(1L);

  assertThat(mvc.post().uri("/orders")
    .contentType(MediaType.APPLICATION_JSON)
    .content("""
      {"product": "Laptop", "quantity": 2}
      """))
    .hasStatus(HttpStatus.CREATED)
    .hasHeader("Location", "/orders/1");

  verify(orderService).create(new OrderRequest("Laptop", 2));
}
```

With `JacksonTester`, which needs `@AutoConfigureJsonTesters` in a `@WebMvcTest`:

```java
@WebMvcTest(OrderController.class)
@AutoConfigureJsonTesters
class OrderControllerTest {

  @Autowired
  JacksonTester<OrderRequest> json;

  @Test
  void shouldCreateOrderFromObject() throws Exception {
    given(orderService.create(any(OrderRequest.class))).willReturn(1L);

    assertThat(mvc.post().uri("/orders")
      .contentType(MediaType.APPLICATION_JSON)
      .content(json.write(new OrderRequest("Laptop", 2)).getJson()))
      .hasStatus(HttpStatus.CREATED);
  }
}
```

`@AutoConfigureJsonTesters` is `org.springframework.boot.test.autoconfigure.json.AutoConfigureJsonTesters`. Without it, the `JacksonTester` bean does not exist.

## Validation errors

By default a failed `@Valid` request body returns `400` with an empty body, so assert the status. Assert the body only when the application defines an error format, such as a `@ControllerAdvice` that returns `ProblemDetail`.

```java
@Test
void shouldRejectInvalidOrder() {
  assertThat(mvc.post().uri("/orders")
    .contentType(MediaType.APPLICATION_JSON)
    .content("""
      {"product": "", "quantity": -1}
      """))
    .hasStatus(HttpStatus.BAD_REQUEST);
  verifyNoInteractions(orderService);
}
```

## Query parameters and path variables

```java
assertThat(mvc.get().uri("/orders?status={status}", "PENDING")).hasStatusOk();
assertThat(mvc.get().uri("/orders/{id}", 123L)).hasStatusOk();
```

## Security

`@WebMvcTest` does not load your security configuration unless you import it. Add `spring-boot-starter-security-test` for `@WithMockUser` and `csrf()`. With Spring Security on the classpath and default settings:

- An anonymous request to a protected endpoint returns `401`.
- An anonymous or authenticated `POST`, `PUT` or `DELETE` without a CSRF token returns `403`. Add `.with(csrf())` to the request, or test against a stateless configuration that disables CSRF.

```java
@Test
@WithMockUser
void authenticatedDeleteNeedsCsrf() {
  assertThat(mvc.delete().uri("/orders/1").with(csrf()))
    .hasStatus(HttpStatus.NO_CONTENT);
}
```

`csrf()` is `SecurityMockMvcRequestPostProcessors.csrf()` from `org.springframework.security.test.web.servlet.request`. For full coverage of JWT, OIDC, method security and the denied paths, use the `spring-boot-security` skill's testing reference.

To skip security filters entirely, use `@AutoConfigureMockMvc(addFilters = false)`. That removes the thing you may want to test, so prefer testing with a user.

## Multiple controllers

```java
@WebMvcTest({OrderController.class, ProductController.class})
class WebLayerTest { }
```

## Exceptions

`MockMvcTester` does not throw when the controller does. Use `.failure()` for unhandled exceptions and assert handled ones through the response. See [mockmvc-tester.md](mockmvc-tester.md#unhandled-exceptions).

## Key points

1. Mock the controller's collaborators with `@MockitoBean`.
2. Assert HTTP semantics: status, headers, content type, body shape.
3. Verify service calls only when a side effect matters.
4. Keep business rules out of these tests. They belong in unit tests.
5. Do not reuse a `@WebMvcTest` class for several unrelated `@MockitoBean` sets. Each set creates a new context.
