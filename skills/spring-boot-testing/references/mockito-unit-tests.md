# Unit tests without Spring

Business logic should be tested without a Spring context. Construct the class directly and mock its collaborators with Mockito. These tests run in milliseconds. The `spring-boot-starter-test` bundle (included in every test starter) provides JUnit, Mockito and AssertJ.

For general JUnit, AssertJ, Mockito, parameterized and nested test guidance, use the `java-junit` skill. This page covers the pattern that matters for Spring code.

## Constructor injection makes this easy

```java
@Service
public class OrderService {

  private final OrderRepository repository;

  public OrderService(OrderRepository repository) {
    this.repository = repository;
  }
}
```

## Test with MockitoExtension

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

  @Mock
  OrderRepository repository;

  @InjectMocks
  OrderService service;

  @Captor
  ArgumentCaptor<Order> orderCaptor;

  @Test
  void shouldCreatePendingOrder() {
    given(repository.save(any(Order.class))).willAnswer(inv -> inv.getArgument(0));

    service.create(new OrderRequest("Laptop", 2));

    verify(repository).save(orderCaptor.capture());
    assertThat(orderCaptor.getValue().getStatus()).isEqualTo("PENDING");
  }

  @Test
  void shouldThrowWhenOrderMissing() {
    given(repository.findById(9L)).willReturn(Optional.empty());

    assertThatThrownBy(() -> service.findById(9L))
      .isInstanceOf(OrderNotFoundException.class)
      .hasMessage("Order 9 not found");

    verify(repository, never()).save(any());
  }
}
```

Imports: `org.mockito.junit.jupiter.MockitoExtension`, `org.mockito.Mock`, `org.mockito.InjectMocks`, `org.mockito.Captor`, `org.mockito.ArgumentCaptor`, and static imports from `org.mockito.BDDMockito` and `org.assertj.core.api.Assertions`.

`MockitoExtension` uses strict stubs. A stub that the test never uses fails the test with `UnnecessaryStubbingException`. Remove the unused stub rather than relaxing strictness.

## Mockito or Spring?

| Situation | Use |
| --- | --- |
| Logic in one class, collaborators mockable | `@ExtendWith(MockitoExtension.class)` and `@Mock` |
| Need Spring behaviour (proxies, `@Transactional`, validation, wiring) | A slice or `@SpringBootTest` with `@MockitoBean` |
| Need real SQL | `@DataJpaTest` ([datajpatest.md](datajpatest.md)) |

`@Mock` is Mockito's. `@MockitoBean` is Spring's and replaces a bean in a context. Do not use `@MockitoBean` in a test without a Spring context.

## Time and randomness

Inject a `Clock` instead of calling `Instant.now()` or `LocalDateTime.now()` in production code. Tests then use `Clock.fixed(...)`.

## Key points

1. No Spring annotation on the test class means no context is started.
2. Test one behaviour per test method and name it by the behaviour.
3. Verify side effects. Assert results for queries.
4. If one method needs many mocks and many scenarios, consider splitting it. Suggest the extraction to the user before changing production code.
