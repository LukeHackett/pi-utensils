# @MockitoBean, @MockitoSpyBean and @TestBean

Replace beans in the Spring context for a test. These are Spring Framework annotations (bean override support) and work in any Spring test, including all Boot slices. `@MockBean` and `@SpyBean` no longer exist in Boot 4.

```java
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.context.bean.override.convention.TestBean;
```

## @MockitoBean

Creates a Mockito mock and registers it in the context, replacing the existing bean of that type. If no bean of that type exists, it creates one.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {

  @MockitoBean
  OrderService orderService;

  @MockitoBean
  UserService userService;
}
```

Use it where the context needs a bean the test does not want to run for real: a service behind a controller, a client for an external system. Do not use it for pure unit tests. Use Mockito's `@Mock` there ([mockito-unit-tests.md](mockito-unit-tests.md)).

### Stubbing and verifying

Static imports from `org.mockito.BDDMockito` and `org.mockito.Mockito`.

```java
given(orderService.findById(1L)).willReturn(new OrderResponse(1L, "PENDING", BigDecimal.TEN));
given(orderService.findById(999L)).willThrow(new OrderNotFoundException(999L));
given(orderService.create(argThat(req -> req.quantity() > 0))).willReturn(1L);

verify(orderService).findById(1L);
verify(orderService, never()).cancel(any());
verify(orderService, times(2)).findById(anyLong());
verifyNoInteractions(orderService);
```

Use argument matchers for all arguments of a call or for none. Mixing a raw value and `any()` fails.

### Reset

Mocks are reset after each test method by default. Change that with `reset`:

```java
@MockitoBean(reset = MockReset.AFTER)   // AFTER (default), BEFORE, NONE
OrderService orderService;
```

`MockReset` is `org.springframework.test.context.bean.override.mockito.MockReset`. Do not rely on stubbing from one test in the next.

### Choosing the bean

When the context has several beans of the type, select by name. The field name also counts as a qualifier.

```java
@MockitoBean(name = "primaryClock")
Clock mockPrimary;

@MockitoBean
Clock secondaryClock;        // replaces the bean named "secondaryClock"
```

Declare the mock at class level when you do not need a handle on it:

```java
@SpringBootTest
@MockitoBean(types = {OrderService.class, UserService.class})
class WiringTest { }
```

Set `enforceOverride = true` to fail when no bean exists to replace. This catches a mock that silently adds a new bean after a rename.

Other attributes: `answers`, `extraInterfaces`, `serializable`, `contextName` (for `@ContextHierarchy`).

## @MockitoSpyBean

Wraps the real bean in a Mockito spy so you can stub or verify some calls and keep the rest real. Prefer `doReturn(...).when(spy)` over `when(spy.method())`, which calls the real method.

```java
@SpringBootTest
class OrderServiceIntegrationTest {

  @MockitoSpyBean
  PaymentGatewayClient paymentClient;

  @Test
  void shouldProcessOrder() {
    doReturn(true).when(paymentClient).processPayment(any());
    // the rest of the application runs for real
    verify(paymentClient).processPayment(any());
  }
}
```

## @TestBean

Replaces a bean with an instance from a `static` factory method on the test class. Use it for hand-written fakes, which are often clearer than mocks.

```java
@SpringBootTest
class OrderServiceTest {

  @TestBean
  PaymentGatewayClient paymentClient;

  static PaymentGatewayClient paymentClient() {      // same name as the field, static, no arguments
    return new FakePaymentClient();
  }
}
```

Use `@TestBean(methodName = "createFake")` to name the factory method, or `@TestBean(name = "...")` to pick the bean.

## Prototype-scoped beans

Prototype-scoped beans can be replaced.

```java
@Component
@Scope("prototype")
class OrderProcessor { String process() { return "real"; } }

@SpringBootTest
class OrderServiceTest {

  @MockitoBean
  OrderProcessor orderProcessor;
}
```

## Context caching

Each distinct combination of overrides creates a new cached context. Declare the same mocks across a group of test classes, ideally in a shared base class or by class-level `@MockitoBean(types = ...)`, to let them share a context. Name fields consistently, because the field name is part of the qualifier and so part of the cache key. See [context-caching.md](context-caching.md).

## Common patterns

Mock a repository in a full-context service test:

```java
@SpringBootTest
class OrderServiceTest {

  @MockitoBean
  OrderRepository orderRepository;

  @Autowired
  OrderService orderService;

  @Test
  void shouldCreateOrder() {
    given(orderRepository.save(any(Order.class))).willAnswer(inv -> inv.getArgument(0));

    orderService.create(new OrderRequest("Laptop", 2));

    verify(orderRepository).save(any(Order.class));
  }
}
```

If the test only needs one service with a mocked repository, a plain Mockito unit test is faster ([mockito-unit-tests.md](mockito-unit-tests.md)).

## Key points

1. Use `@MockitoBean` only when a Spring context is involved.
2. Verify interactions that have side effects. Do not verify simple queries, because stubbing already proves they were used.
3. Prefer a fake (`@TestBean`) over a mock when the interaction is complex.
4. Mock external boundaries, not the code under test.
5. Keep the set of overrides small and consistent to preserve context reuse.
