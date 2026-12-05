# AssertJ basics

Fluent assertions for readable tests. AssertJ is part of `spring-boot-starter-test`. For collections and maps, see [assertj-collections.md](assertj-collections.md).

```java
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.within;
```

## Objects and strings

```java
assertThat(order.getStatus()).isEqualTo("PENDING");
assertThat(order).isNotNull();
assertThat(order).isEqualTo(expectedOrder);

assertThat(order.getDescription())
  .startsWith("Test")
  .endsWith("Order")
  .contains("Test")
  .matches("[A-Za-z ]+")
  .isNotBlank();
```

## Numbers and `BigDecimal`

```java
assertThat(order.getQuantity())
  .isGreaterThan(0)
  .isLessThan(100)
  .isBetween(1, 99)
  .isPositive();

assertThat(order.getTotal()).isEqualByComparingTo("99.99");    // ignores scale
assertThat(order.getTotal()).isCloseTo(new BigDecimal("99.99"), within(new BigDecimal("0.01")));
```

`isEqualTo(new BigDecimal("99.99"))` also compares scale, so `99.990` fails. Use `isEqualByComparingTo` for money unless scale matters.

## Dates and times

```java
assertThat(order.getCreatedAt())
  .isBefore(LocalDateTime.now())
  .isAfter(LocalDateTime.of(2024, 1, 1, 0, 0))
  .isCloseTo(LocalDateTime.now(), within(5, ChronoUnit.SECONDS));
```

Prefer an injected `Clock` and exact values over `isCloseTo` with `now()`.

## Optional

```java
assertThat(orderService.findById(1L))
  .hasValueSatisfying(order -> assertThat(order.getId()).isEqualTo(1L));

assertThat(orderService.findById(999L)).isEmpty();
```

## Exceptions

```java
assertThatThrownBy(() -> service.findById(999L))
  .isInstanceOf(OrderNotFoundException.class)
  .hasMessage("Order 999 not found")
  .hasMessageContaining("999");

assertThatExceptionOfType(OrderProcessingException.class)
  .isThrownBy(() -> service.processOrder(invalidOrder))
  .withCauseInstanceOf(ValidationException.class);
```

To assert that code does not throw, use `assertThatCode(() -> ...).doesNotThrowAnyException()`.

## Several assertions on one object

`satisfies` runs the checks together and stops at the first failure:

```java
assertThat(order).satisfies(o -> {
  assertThat(o.getId()).isPositive();
  assertThat(o.getStatus()).isNotBlank();
});
```

Soft assertions collect every failure:

```java
SoftAssertions.assertSoftly(softly -> {
  softly.assertThat(order.getId()).isEqualTo(1L);
  softly.assertThat(order.getStatus()).isEqualTo("PENDING");
  softly.assertThat(order.getItems()).isNotEmpty();
});
```

## Extracting properties

```java
assertThat(order)
  .extracting(Order::getId, Order::getStatus)
  .containsExactly(1L, "PENDING");
```

## Comparing whole objects field by field

```java
assertThat(actual)
  .usingRecursiveComparison()
  .ignoringFields("id", "createdAt")
  .isEqualTo(expected);
```

## Custom assertions

For a domain type asserted in many tests, write a small assertion class:

```java
public class OrderAssert extends AbstractAssert<OrderAssert, Order> {

  private OrderAssert(Order actual) {
    super(actual, OrderAssert.class);
  }

  public static OrderAssert assertThatOrder(Order actual) {
    return new OrderAssert(actual);
  }

  public OrderAssert isPending() {
    isNotNull();
    if (!"PENDING".equals(actual.getStatus())) {
      failWithMessage("Expected order status to be PENDING but was %s", actual.getStatus());
    }
    return this;
  }
}
```

Name the static factory `assertThatOrder`, not `assertThat`, so it does not clash with `Assertions.assertThat` when both are imported.

## Spring-specific assertions

AssertJ integrates with Spring test types. For example `MockMvcTester` ([mockmvc-tester.md](mockmvc-tester.md)), `RestTestClientResponse` ([resttestclient.md](resttestclient.md)), `JacksonTester` content ([jsontest.md](jsontest.md)) and `assertThat(context)` with `ApplicationContextRunner` ([springboottest.md](springboottest.md)).

## Key points

1. Import `Assertions.assertThat` statically.
2. Put the actual value in `assertThat(...)`, the expected value in the assertion.
3. Prefer specific assertions (`isEmpty`, `hasSize`, `isEqualByComparingTo`) over `isTrue()` on a computed boolean.
4. Use `usingRecursiveComparison` for DTOs without `equals()`.
5. Messages from AssertJ are usually enough. Add `.as("description")` only when they are not.
