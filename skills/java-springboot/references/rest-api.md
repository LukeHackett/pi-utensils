# REST API (Spring MVC)

Verified on Boot 4.1.1 (Framework 7.0). Security of endpoints: `spring-boot-security`. Test slices (`@WebMvcTest`, `MockMvcTester`, `@RestClientTest`): `spring-boot-testing`.

## Starters and packages

| Need | Use |
| --- | --- |
| Web starter | `spring-boot-starter-webmvc` (+ `spring-boot-starter-webmvc-test`) |
| `RestClient` auto-configuration | `spring-boot-starter-restclient` |
| `@WebMvcTest` | `org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest` (also `AutoConfigureMockMvc`) |
| Mock a bean | `@MockitoBean` (`org.springframework.test.context.bean.override.mockito`) |
| JSON | Jackson 3 `tools.jackson.databind.json.JsonMapper` bean |

Jackson 2 databind may still be on the classpath transitively (for example through Spring for Apache Kafka), which is not a reason to code against it.

## Controllers and validation

```java
public record CreateOrderRequest(@NotBlank String customer, @Positive BigDecimal total) {}

@RestController
@RequestMapping("/api/orders")
class OrderController {
    private final OrderService orders;
    OrderController(OrderService orders) { this.orders = orders; }

    @PostMapping
    ResponseEntity<OrderSummary> create(@Valid @RequestBody CreateOrderRequest req) {
        var created = orders.create(req);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }
}
```

- Nouns for resources, plural, HTTP verbs for actions; `201` + `Location` on create, `204` on delete, `404` via exception, not `null`. Build `Location` from the current request (`ServletUriComponentsBuilder`) so it does not duplicate the mapping path or ignore a context path.
- Request/response types are records, separate from entities. Bean Validation (`jakarta.validation.constraints.*`) goes on the record components. Put constraints directly on `@RequestParam`/`@PathVariable` parameters and omit class-level `@Validated`: built-in MVC method validation raises `HandlerMethodValidationException`. Class-level `@Validated` instead enables AOP validation, which raises `ConstraintViolationException` by default and needs its own error handler.
- Never accept unbounded input: cap `size` for pagination, limit request body size at the server/proxy.
- Return `Page<T>` only if exposing Spring Data's page JSON is acceptable; for a stable public contract return your own `record PageResponse<T>(List<T> content, long total, int page, int size)`. Pagination parameters and stable sorting: `data.md`.

## Errors: ProblemDetail (RFC 9457)

```java
@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException ex) {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        pd.setTitle("Order not found");
        return pd;
    }
}
```

- Extending `ResponseEntityExceptionHandler` turns Spring MVC's own exceptions (validation `MethodArgumentNotValidException` and `HandlerMethodValidationException`, malformed JSON, unsupported media type, invalid API version) into `application/problem+json` (verified: validation errors give status 400 problem details; the unknown-API-version error gives 400). Test invalid query/path parameters as well as invalid request bodies; class-level `@Validated` must not divert them to an unhandled AOP exception.
- Do not return exception messages that contain internals (SQL, class names) in `detail`; log them, return a stable message, and add a custom property (`pd.setProperty("code", "ORDER_NOT_FOUND")`) for clients.
- Test with `jsonPath("$.status")`, `jsonPath("$.title")` and `content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)`.

## Jackson 3

Boot 4 auto-configures a `JsonMapper` (`tools.jackson.databind.json.JsonMapper`). Inject it, not an `ObjectMapper`. Packages are `tools.jackson.core` and `tools.jackson.databind`; annotations such as `@JsonProperty` stay in `com.fasterxml.jackson.annotation`.

- Jackson exceptions are unchecked: `tools.jackson.core.JacksonException` needs no `throws` clause.
- Configure with `spring.jackson.*` properties, or with a `JsonMapperBuilderCustomizer` bean (`org.springframework.boot.jackson.autoconfigure`) when a property does not exist.
- Register custom serializers and deserializers with `@JacksonComponent` (`org.springframework.boot.jackson`), and mixins with `@JacksonMixin`. Do not add your own `ObjectMapper` bean.

```java
@JacksonComponent
public class MoneySerializer extends ValueSerializer<Money> {
    @Override
    public void serialize(Money value, JsonGenerator gen, SerializationContext context) throws JacksonException {
        gen.writeString(value.amount().toPlainString() + " " + value.currency());
    }
}

@Bean
JsonMapperBuilderCustomizer strictPrimitives() {
    return builder -> builder.enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES);
}
```

Verified on Boot 4.1.1: the component is picked up by the `JsonMapper` bean (`new Money(1.50, "GBP")` serializes to `"1.50 GBP"`) and the customizer bean compiles. Imports: `tools.jackson.core.JsonGenerator`, `tools.jackson.databind.ValueSerializer`, `tools.jackson.databind.SerializationContext`, `tools.jackson.databind.DeserializationFeature`.

## API versioning

Framework 7 has first-class API versioning.

```properties
spring.mvc.apiversion.use.header=X-API-Version
spring.mvc.apiversion.default=1
spring.mvc.apiversion.supported=1,2
```

```java
@GetMapping(value = "/{id}", version = "1")  OrderSummary getV1(@PathVariable Long id) { ... }
@GetMapping(value = "/{id}", version = "2")  OrderSummary getV2(@PathVariable Long id) { ... }
```

Alternatives to the header are `...use.path-segment`, `...use.query-parameter` and `...use.media-type-parameter`. Verified: a request without the header uses the default version, and an unsupported version (`3`) returns a `400` problem detail ("Invalid API version"). Version only when a breaking change is unavoidable; additive changes do not need a new version.

## Calling other services

### RestClient

Add `spring-boot-starter-restclient`. Inject the **builder** (`RestClient.Builder`), never create clients without it, so that observability and customizers apply (`spring-observability`). Set base URL and timeouts through properties/customizers, not per call. Prefer `RestClient` over `WebClient` unless you are reactive, and over `RestTemplate`, which is deprecated for removal from Framework 7.1 (Boot 4.1.1 manages Framework 7.0.9, before the deprecation).

```java
@Bean
RestClient ratesClient(RestClient.Builder builder) {
    return builder.baseUrl("https://rates.example.com").build();
}
// usage: ratesClient.get().uri("/rates/{c}", "EUR").retrieve().body(Rate.class);
```

`retrieve()` throws `RestClientResponseException` on 4xx/5xx; map to your own exceptions at the boundary.

### Retry and concurrency limits (Framework 7)

Framework 7 has retry and concurrency limiting built in (`org.springframework.resilience.annotation`), so a library such as Spring Retry is not needed for these cases.

```java
@Configuration(proxyBeanMethods = false)
@EnableResilientMethods
class ResilienceConfig {}

@Service
class RatesGateway {
    @Retryable(includes = RestClientException.class, maxRetries = 3, delay = 200, multiplier = 2)
    Rate fetch(String currency) { ... }

    @ConcurrencyLimit(10)
    Report heavyReport() { ... }
}
```

- Verified on Boot 4.1.1 through the injected bean: a method that threw `RestClientException` twice succeeded on the third call. A method that always failed was called 4 times (the first call plus `maxRetries = 3`) with waits of about 200, 400 and 800 ms, and the original `RestClientException` was then rethrown.
- `delay` is in `timeUnit` (milliseconds by default) and `multiplier` gives exponential back-off. The numeric attributes have `...String` variants that accept a property placeholder.
- Retry only idempotent operations and only the exceptions you list in `includes`. Do not retry `4xx` responses or validation failures.
- Both annotations are proxy-based: self-invocation, `private` and `final` methods bypass them.

### HTTP interfaces (`@HttpExchange`)

```java
@HttpExchange("/rates")
public interface RatesClient {
    record Rate(String currency, double value) {}

    @GetExchange("/{currency}")
    Rate get(@PathVariable String currency);
}
```

Register the interface with `@ImportHttpServices` and configure the URL in properties (verified):

```java
@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "rates", types = RatesClient.class)
class HttpClientsConfig {}
```

```properties
spring.http.serviceclient.rates.base-url=https://rates.example.com
```

Then inject `RatesClient` like any bean.

For a client that needs a hand-built `RestClient`, create the proxy yourself (`org.springframework.web.client.support.RestClientAdapter`):

```java
var client = HttpServiceProxyFactory.builderFor(RestClientAdapter.create(restClient)).build().createClient(RatesClient.class);
```

Tests: `MockRestServiceServer.bindTo(RestClient.Builder)` records and answers requests without a network (verified for both setups); use WireMock only for contract-style tests with real HTTP.

## OpenAPI (springdoc)

springdoc is not Spring-Boot-managed: pick the line that matches Boot 4 from the springdoc compatibility table and pin it. Verified: `org.springdoc:springdoc-openapi-starter-webmvc-ui` 3.1.1 on Boot 4.1.1 serves `/v3/api-docs` including controller paths. Expose Swagger UI (`/swagger-ui.html`) only in non-production profiles or behind authentication; allow the paths in `spring-boot-security`. Document with `@Operation`/`@ApiResponse` sparingly; the controller signature and validation annotations already feed the schema.

## Null-safety with JSpecify

Spring Framework 7 and Boot 4 annotate their APIs with JSpecify (`org.jspecify.annotations`): everything is non-null unless marked `@Nullable`. In your code:

- Add `@NullMarked` in `package-info.java` (verified to compile on Boot 4.1.1 where `org.jspecify:jspecify` is already on the classpath) and mark nullable parameters, returns and fields with `org.jspecify.annotations.Nullable`.
- Replace `org.springframework.lang.Nullable`/`NonNull` (deprecated in Framework 7) with JSpecify when touching those files.
- JSpecify is documentation for tools (IDE, NullAway, Error Prone) and does **not** validate at runtime. For request validation keep using `jakarta.validation.constraints.NotNull`/`@NotBlank`. Optional: add NullAway to the build only if the project asks for it.
