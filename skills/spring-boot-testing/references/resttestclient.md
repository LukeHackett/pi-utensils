# RestTestClient

A fluent client for testing REST endpoints, from Spring Framework 7 (`org.springframework.test.web.servlet.client.RestTestClient`). It replaces `TestRestTemplate`, which is deprecated for removal (since Boot 4.2.0, removal planned for 4.4.0). It is built on `RestClient` and is not reactive.

## Setup

`spring-boot-starter-webmvc-test` includes it. Otherwise add `spring-boot-resttestclient`. Add `@AutoConfigureRestTestClient` (`org.springframework.boot.resttestclient.autoconfigure`) to inject it.

### Real HTTP server

```java
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
class OrderIntegrationTest {

  @Autowired
  RestTestClient restClient;
}
```

Relative URIs resolve against the running server. The client and server use separate threads and transactions, so a `@Transactional` test method does not roll back what the server did. See [springboottest.md](springboottest.md).

### Mock environment (no server)

With the default `webEnvironment = MOCK`, the same annotation gives a client backed by MockMvc. Requests are handled in-process, so it is faster. Anything that depends on the servlet container itself, such as custom error pages, cannot be tested this way.

```java
@SpringBootTest
@AutoConfigureRestTestClient
class OrderMockEnvironmentTest {

  @Autowired
  RestTestClient restClient;
}
```

In a `@WebMvcTest`, add `@AutoConfigureRestTestClient` to get a MockMvc-backed client for the slice.

### Standalone, without a Spring context

```java
var client = RestTestClient.bindToController(new OrderController(orderService)).build();
```

Also `bindToApplicationContext(...)`, `bindToRouterFunction(...)`, `bindTo(mockMvc)` and `bindToServer()`.

## Requests and assertions

```java
@Test
void shouldGetOrder() {
  restClient.get().uri("/orders/{id}", 1L)
    .exchange()
    .expectStatus().isOk()
    .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
    .expectBody(OrderResponse.class)
    .value(order -> assertThat(order.status()).isEqualTo("PENDING"));
}

@Test
void shouldCreateOrder() {
  restClient.post().uri("/orders")
    .contentType(MediaType.APPLICATION_JSON)
    .body(new OrderRequest("Laptop", 2))
    .exchange()
    .expectStatus().isCreated()
    .expectHeader().location("/orders/1");
}

@Test
void shouldReturnNotFound() {
  restClient.get().uri("/orders/9").exchange()
    .expectStatus().isNotFound();
}
```

### Status

`isOk()`, `isCreated()`, `isNoContent()`, `isBadRequest()`, `isNotFound()`, `is2xxSuccessful()`, `is4xxClientError()`, `is5xxServerError()` and `isEqualTo(int)`. Chain only one status check per `expectStatus()` call. Call `expectStatus()` again for a second.

### Body

```java
// Typed
.expectBody(OrderResponse.class).value(order -> ...)
.expectBody(OrderResponse.class).isEqualTo(expected)

// Collections
.expectBody(new ParameterizedTypeReference<List<OrderResponse>>() {})
.value(orders -> assertThat(orders).hasSize(2))

// JSON path
.expectBody().jsonPath("$.status").isEqualTo("PENDING")

// Whole JSON document
.expectBody().json("{\"status\":\"PENDING\"}")
```

### Several assertions on one response

```java
restClient.get().uri("/orders").exchange().expectAll(
  spec -> spec.expectStatus().isOk(),
  spec -> spec.expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_JSON));
```

`exchangeSuccessfully()` instead of `exchange()` asserts a 2xx status first.

### AssertJ style

```java
var spec = restClient.get().uri("/orders/1").exchange();

assertThat(RestTestClientResponse.from(spec))
  .hasStatusOk()
  .bodyJson().extractingPath("$.status").asString().isEqualTo("PENDING");
```

`RestTestClientResponse` is `org.springframework.test.web.servlet.client.assertj.RestTestClientResponse`.

## Request configuration

```java
restClient.get()
  .uri(uriBuilder -> uriBuilder.path("/orders").queryParam("status", "PENDING").queryParam("page", 0).build())
  .header("X-Api-Key", "secret")
  .accept(MediaType.APPLICATION_JSON)
  .exchange();

// Spring Framework 7 API versioning
restClient.get().uri("/orders/1").apiVersion("1.1").exchange();
```

To customise the auto-configured client (default headers, base settings), declare a `RestTestClientBuilderCustomizer` bean.

## Choosing between clients

| Need | Use |
| --- | --- |
| Controller behaviour with mocked services | `@WebMvcTest` with [MockMvcTester](mockmvc-tester.md) |
| Full application, real HTTP, filters, serialization over the wire | `RestTestClient` with `RANDOM_PORT` |
| Full application, in-process | `MockMvcTester` or `RestTestClient` with the default mock environment |
| Reactive (WebFlux) application | `WebTestClient` with `@AutoConfigureWebTestClient` |

## Replacing `TestRestTemplate` in existing tests

Before:

```java
ResponseEntity<Order> response = restTemplate.getForEntity("/orders/1", Order.class);
assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
assertThat(response.getBody().getId()).isEqualTo(1L);
```

After:

```java
restClient.get().uri("/orders/1").exchange()
  .expectStatus().isOk()
  .expectBody(Order.class)
  .value(order -> assertThat(order.getId()).isEqualTo(1L));
```

Replace `@AutoConfigureTestRestTemplate` with `@AutoConfigureRestTestClient`.

## Key points

1. Use `RANDOM_PORT` for real HTTP and the default mock environment for speed.
2. Assert status first, then headers, then the body.
3. Test error responses as well as successes.
4. Do not rely on `@Transactional` rollback with a real server.
5. Mock external collaborators with `@MockitoBean` to keep full-context tests focused.
