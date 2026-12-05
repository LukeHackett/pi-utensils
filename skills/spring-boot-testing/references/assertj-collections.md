# AssertJ collections

Assertions for `List`, `Set`, `Map`, arrays and streams. For single values, strings, numbers, dates and exceptions, see [assertj-basics.md](assertj-basics.md).

```java
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.entry;
import static org.assertj.core.api.Assertions.tuple;
```

## Size and emptiness

```java
assertThat(orders).isNotEmpty();
assertThat(orders).isEmpty();
assertThat(orders).hasSize(3);
assertThat(orders).hasSizeGreaterThan(0);
assertThat(orders).hasSizeLessThanOrEqualTo(10);
```

## Containment

```java
assertThat(orders).contains(order1, order2);                                  // any order, extras allowed
assertThat(statuses).containsExactly("NEW", "PENDING", "COMPLETED");          // this order, no extras
assertThat(statuses).containsExactlyInAnyOrder("COMPLETED", "NEW", "PENDING"); // any order, no extras
assertThat(statuses).containsOnly("NEW", "PENDING");                          // only these, duplicates allowed
assertThat(statuses).containsAnyOf("NEW", "CANCELLED");                       // at least one
assertThat(statuses).doesNotContain("DELETED");
```

## Extracting fields

```java
assertThat(orders)
  .extracting(Order::getStatus)
  .containsExactly("NEW", "PENDING", "COMPLETED");

assertThat(orders)
  .extracting(Order::getId, Order::getStatus)
  .containsExactly(tuple(1L, "NEW"), tuple(2L, "PENDING"), tuple(3L, "COMPLETED"));
```

For records and domain types without a useful `equals()`, extract the fields that matter.

## Filtering

```java
assertThat(orders)
  .filteredOn(order -> order.getStatus().equals("PENDING"))
  .hasSize(2)
  .extracting(Order::getId)
  .containsExactlyInAnyOrder(1L, 3L);

assertThat(orders).filteredOn("status", "PENDING").hasSize(2);   // by property name
```

## Predicates

```java
assertThat(orders).allMatch(o -> o.getTotal().compareTo(BigDecimal.ZERO) > 0);
assertThat(orders).anyMatch(o -> o.getStatus().equals("COMPLETED"));
assertThat(orders).noneMatch(o -> o.getStatus().equals("DELETED"));

assertThat(orders).allSatisfy(o -> assertThat(o.getId()).isPositive());   // keeps the element's own failure message
```

## Different checks per element

```java
assertThat(orders).satisfiesExactly(
  first -> assertThat(first.getStatus()).isEqualTo("NEW"),
  second -> assertThat(second.getStatus()).isEqualTo("PENDING"),
  third -> {
    assertThat(third.getStatus()).isEqualTo("COMPLETED");
    assertThat(third.getTotal()).isGreaterThan(BigDecimal.ZERO);
  });
```

## Nested collections

```java
assertThat(orders)
  .flatExtracting(Order::getItems)             // flattens one level
  .extracting(OrderItem::getProduct)
  .contains("Laptop", "Mouse");
```

## Comparing by fields

Compare elements by field values instead of `equals()`:

```java
assertThat(orders)
  .usingRecursiveFieldByFieldElementComparator()
  .containsExactlyInAnyOrder(expected1, expected2);

assertThat(orders)
  .usingRecursiveFieldByFieldElementComparatorIgnoringFields("id", "createdAt")
  .containsExactly(expected1, expected2);
```

## Maps

```java
Map<String, Integer> stock = inventoryService.getStock();

assertThat(stock)
  .isNotEmpty()
  .hasSize(3)
  .containsKey("Laptop")
  .doesNotContainKey("Fax Machine")
  .containsEntry("Laptop", 10)
  .contains(entry("Laptop", 10), entry("Mouse", 50))        // these entries, extras allowed
  .containsAllEntriesOf(Map.of("Laptop", 10))
  .hasEntrySatisfying("Laptop", qty -> assertThat(qty).isGreaterThan(0));
```

There is no `containsEntries` method. Use `contains(entry(...), ...)`, `containsAllEntriesOf(map)`, `containsOnly(entry(...), ...)` or `containsExactly(entry(...), ...)`.

## Arrays and sets

```java
assertThat(roles).hasSize(2).contains("ADMIN").containsExactlyInAnyOrder("USER", "ADMIN");
assertThat(tags).contains("electronics", "sale").doesNotContain("expired");
```

## Sequenced collections (Java 21+)

On Java 21 and later, `List`, `Deque` and `LinkedHashSet` have `getFirst()`, `getLast()` and `reversed()`. On Java 17, use `get(0)` or AssertJ's `first()` and `last()`:

```java
assertThat(orders).first().extracting(Order::getStatus).isEqualTo("NEW");
assertThat(orders).last().extracting(Order::getStatus).isEqualTo("COMPLETED");
```

## Key points

1. `containsExactly` checks order. `containsExactlyInAnyOrder` does not.
2. `extracting` before a containment check avoids relying on `equals()`.
3. Combine `filteredOn` and `extracting` to assert on a subset.
4. `satisfiesExactly` is for elements that each need a different check.
5. `usingRecursiveFieldByFieldElementComparator` suits DTOs and records.
6. Assert the collection size before indexing into it.
