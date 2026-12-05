# Classic MockMvc (Hamcrest style)

`MockMvc` with `perform(...)` and `andExpect(...)` is still supported in Spring Boot 4. Use it when the project's existing tests use it, or when you need `ResultMatcher` and `ResultHandler` objects. For new tests, prefer [mockmvc-tester.md](mockmvc-tester.md).

## Setup

```java
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(OrderController.class)
class OrderControllerTest {

  @Autowired
  MockMvc mvc;

  @MockitoBean
  OrderService orderService;
}
```

In a `@SpringBootTest`, add `@AutoConfigureMockMvc` (`org.springframework.boot.webmvc.test.autoconfigure`).

## Static imports

```java
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.test.web.servlet.result.MockMvcResultHandlers.*;
import static org.hamcrest.Matchers.*;
```

## GET

```java
@Test
void shouldReturnOrder() throws Exception {
  given(orderService.findById(1L))
    .willReturn(new OrderResponse(1L, "PENDING", new BigDecimal("99.99")));

  mvc.perform(get("/orders/{id}", 1L))
    .andExpect(status().isOk())
    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
    .andExpect(jsonPath("$.id").value(1))
    .andExpect(jsonPath("$.status").value("PENDING"));
}
```

## POST, PUT, DELETE

```java
mvc.perform(post("/orders")
    .contentType(MediaType.APPLICATION_JSON)
    .content("""
      {"product": "Laptop", "quantity": 2}
      """))
  .andExpect(status().isCreated())
  .andExpect(header().string("Location", "/orders/1"));

mvc.perform(delete("/orders/{id}", 1L))
  .andExpect(status().isNoContent());
```

## Status, JSON path, content, header matchers

```java
.andExpect(status().isOk())
.andExpect(status().is(422))

.andExpect(jsonPath("$.id").exists())
.andExpect(jsonPath("$.deletedAt").doesNotExist())
.andExpect(jsonPath("$.items", hasSize(3)))
.andExpect(jsonPath("$.customer.address.city").value("Berlin"))
.andExpect(jsonPath("$.total", greaterThan(0.0)))

.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
.andExpect(content().json("{\"status\":\"PENDING\"}"))

.andExpect(header().string("Location", "/orders/1"))
.andExpect(header().exists("X-Request-Id"))
.andExpect(header().doesNotExist("X-Deprecated"))
```

## Capturing the result

```java
MvcResult result = mvc.perform(post("/orders")
    .contentType(MediaType.APPLICATION_JSON)
    .content("{\"product\": \"Laptop\", \"quantity\": 1}"))
  .andExpect(status().isCreated())
  .andReturn();

assertThat(result.getResponse().getHeader("Location")).isEqualTo("/orders/42");
```

Use `.andDo(print())` while debugging and remove it before committing. `@AutoConfigureMockMvc` already prints only on failure by default (`printOnlyOnFailure = true`).

## Mapping to MockMvcTester

| Classic | `MockMvcTester` |
| --- | --- |
| `MockMvc mvc` | `MockMvcTester mvc` |
| `mvc.perform(get("/orders/1"))` | `mvc.get().uri("/orders/1")` |
| `.andExpect(status().isOk())` | `.hasStatusOk()` |
| `.andExpect(jsonPath("$.status").value("X"))` | `.bodyJson().extractingPath("$.status").asString().isEqualTo("X")`, or `convertTo(Type.class)` |
| `.andExpect(header().string("Location", v))` | `.hasHeader("Location", v)` |
| Hamcrest matchers | AssertJ |
| `throws Exception` on every test | none |

An existing `ResultMatcher` can be reused in the new style with `assertThat(mvc.get().uri("/orders/1")).matches(status().isOk())`.

## Key points

1. Every test method declares `throws Exception` because `perform` throws checked exceptions.
2. Unhandled controller exceptions are rethrown from `perform` wrapped in a `ServletException`. `MockMvcTester` captures them instead.
3. Do not mix `MockMvc` and `MockMvcTester` styles in one class without a reason. Both can be injected in the same slice.
