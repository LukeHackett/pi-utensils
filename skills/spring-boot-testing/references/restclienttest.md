# @RestClientTest

Tests code that calls HTTP APIs, without a network. Dependency: `spring-boot-starter-restclient-test`.

```java
import org.springframework.boot.restclient.test.autoconfigure.RestClientTest;
import org.springframework.test.web.client.MockRestServiceServer;
```

## What it configures

- A `RestClient.Builder` and `RestTemplateBuilder`, bound to a `MockRestServiceServer`.
- Jackson, Gson and Jsonb support.
- Only the beans you name in `@RestClientTest(...)`. Other `@Component` and `@ConfigurationProperties` beans are not scanned.

One `@RestClientTest` class can test `RestClient`-based clients or `RestTemplate`-based clients, not both. Naming both kinds of bean fails with `Unable to use auto-configured MockRestServiceServer since mock server customizers have been bound to both a RestTemplate and a RestClient`.

The class under test must build its client from the injected `RestClient.Builder` (or `RestTemplateBuilder`). If it creates its own `RestClient.create()` or `new RestTemplate()`, requests bypass the mock server and go to the network, and the test fails with `ResourceAccessException` or hits a real service.

```java
@Service
public class WeatherService {

  private final RestClient restClient;

  public WeatherService(RestClient.Builder builder) {
    this.restClient = builder.baseUrl("https://api.weather.com").build();
  }

  public Weather getCurrentWeather(String city) {
    return restClient.get().uri("/v1/current?city={city}", city).retrieve().body(Weather.class);
  }
}
```

## Basic test

Expectations must use the full URI, including the base URL.

```java
@RestClientTest(WeatherService.class)
class WeatherServiceTest {

  @Autowired
  WeatherService weatherService;

  @Autowired
  MockRestServiceServer server;

  @Test
  void shouldFetchWeather() {
    server.expect(requestTo("https://api.weather.com/v1/current?city=Berlin"))
      .andExpect(method(HttpMethod.GET))
      .andExpect(queryParam("city", "Berlin"))
      .andRespond(withSuccess("""
        {"temperature": 22, "condition": "Sunny"}
        """, MediaType.APPLICATION_JSON));

    var weather = weatherService.getCurrentWeather("Berlin");

    assertThat(weather).isEqualTo(new Weather(22, "Sunny"));
    server.verify();
  }
}
```

Set up all expectations before the first call. Adding one after a request has been made throws `IllegalStateException: Cannot add more expectations after actual requests are made`.

Static imports:

```java
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
```

## Request matching

```java
server.expect(requestTo("https://api.example.com/users/1"))
  .andExpect(method(HttpMethod.GET))
  .andExpect(header("Authorization", "Bearer token123"))
  .andRespond(withSuccess());

// Pattern
server.expect(requestTo(matchesPattern("https://api.example.com/users/\\d+")))
  .andRespond(withSuccess());

// Body (JSON compared leniently)
server.expect(requestTo("https://api.example.com/users"))
  .andExpect(method(HttpMethod.POST))
  .andExpect(content().contentType(MediaType.APPLICATION_JSON))
  .andExpect(content().json("{\"name\": \"John\"}"))
  .andRespond(withCreatedEntity(URI.create("/users/1")));

// Call count
server.expect(ExpectedCount.times(2), requestTo("https://api.example.com/data"))
  .andRespond(withSuccess());
```

## Responses

```java
withSuccess("{...}", MediaType.APPLICATION_JSON)
withSuccess(new ClassPathResource("user-response.json"), MediaType.APPLICATION_JSON)
withCreatedEntity(URI.create("/users/1"))
withResourceNotFound()
withServerError()
withStatus(HttpStatus.BAD_REQUEST).body("{\"error\": \"Invalid input\"}").contentType(MediaType.APPLICATION_JSON)
withException(new IOException("connection reset"))
```

## Error handling

```java
@Test
void shouldSurfaceServerErrors() {
  server.expect(requestTo("https://api.weather.com/v1/current?city=X"))
    .andRespond(withServerError());

  assertThatThrownBy(() -> weatherService.getCurrentWeather("X"))
    .isInstanceOf(HttpServerErrorException.class);
}
```

If the service translates errors into its own exception, assert that type instead.

## Verification

Call `server.verify()` at the end of a test to fail when an expected request never happened. Unexpected requests fail immediately.

Spring Boot resets the `MockRestServiceServer` after each test method, so a manual `server.reset()` in `@BeforeEach` is not needed.

## HTTP interface clients

A `@HttpExchange` interface created from a `RestClient` can be tested the same way. Build the proxy from the injected builder so it uses the mock server:

```java
@RestClientTest
class WeatherApiTest {

  @Autowired
  RestClient.Builder builder;

  @Autowired
  MockRestServiceServer server;

  @Test
  void shouldCallHttpInterface() {
    var client = builder.baseUrl("https://api.weather.com").build();
    var api = HttpServiceProxyFactory.builderFor(RestClientAdapter.create(client))
      .build()
      .createClient(WeatherApi.class);

    server.expect(requestTo("https://api.weather.com/v1/current?city=Berlin"))
      .andRespond(withSuccess("{\"temperature\":1,\"condition\":\"Cold\"}", MediaType.APPLICATION_JSON));

    assertThat(api.current("Berlin").condition()).isEqualTo("Cold");
  }
}
```

If the application registers HTTP interface clients as beans, import that configuration with `@Import` and make sure the clients are built from the injected `RestClient.Builder`.

## Legacy `RestTemplate`

If the code under test injects `RestTemplateBuilder`, the same `MockRestServiceServer` and matchers apply. A `RestTemplate` built with `rootUri(...)` is matched on the path relative to that root, for example `requestTo("/v1/current?city=Berlin")`, whereas a `RestClient` with `baseUrl(...)` is matched on the full URI. Prefer `RestClient` for new code.

## Key points

1. Build clients from the injected builder, or the mock server is bypassed.
2. Use full URIs in expectations.
3. Match only the request attributes that matter to the behaviour.
4. Test error responses and timeouts-as-exceptions (`withException`), not only success.
5. Verify the request body for `POST` and `PUT` calls.
