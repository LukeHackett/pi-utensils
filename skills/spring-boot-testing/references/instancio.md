# Instancio

Generates populated test objects with random values, so a test sets only the fields it cares about. Useful for DTOs, records and entities with many properties. For two or three fields, a constructor or builder is simpler.

## Dependency

Instancio is not managed by Spring Boot, so declare a version. Check for the latest release.

```xml
<dependency>
  <groupId>org.instancio</groupId>
  <artifactId>instancio-junit</artifactId>
  <version>6.2.2</version>
  <scope>test</scope>
</dependency>
```

```groovy
testImplementation 'org.instancio:instancio-junit:6.2.2'
```

`instancio-junit` brings `InstancioExtension`, `@Seed` and `@WithSettings`.

## Basic usage

```java
var response = Instancio.create(OrderResponse.class);                 // every field populated
var responses = Instancio.ofList(OrderResponse.class).size(5).create();
```

## Customising values

```java
var order = Instancio.of(OrderResponse.class)
  .set(field(OrderResponse::status), "PENDING")                           // fixed value
  .supply(field(OrderResponse::total), () -> new BigDecimal("99.99"))     // computed per object
  .generate(field(OrderResponse::id), gen -> gen.longs().min(1L).max(100L))   // constrained random
  .create();
```

`field(...)` is `org.instancio.Select.field`. `all(Type.class)` selects every field of a type.

## Entities and persistence

Random values include random ids and versions. Saving such an entity with Spring Data calls `merge`, which fails or misbehaves (an `ObjectOptimisticLockingFailureException` for an unknown id). Ignore generated fields, and ignore associations you do not need.

```java
var orders = Instancio.ofList(Order.class)
  .size(10)
  .ignore(field(Order::getId))                    // let the database generate it
  .ignore(all(OrderItem.class))                   // skip the child association
  .set(field(Order::getStatus), "PENDING")
  .create();

orderRepository.saveAll(orders);
```

Also ignore fields the database or framework sets, such as `createdAt`, `updatedAt` and `@Version`, when the test persists the object.

## In a controller test

```java
@Test
void shouldReturnOrder() {
  var order = Instancio.of(OrderResponse.class)
    .set(field(OrderResponse::id), 1L)
    .create();
  given(orderService.findById(1L)).willReturn(order);

  assertThat(mvc.get().uri("/orders/1"))
    .hasStatusOk()
    .bodyJson()
    .convertTo(OrderResponse.class)
    .isEqualTo(order);
}
```

## Reproducible data

Random data makes a failing test hard to repeat. Add the extension and Instancio reports the seed of a failed test. Pin it with `@Seed` to reproduce:

```java
@ExtendWith(InstancioExtension.class)
class OrderTest {

  @Test
  @Seed(12345)
  void shouldCalculateTotal() { }
}
```

Or set the seed on one object: `Instancio.of(Order.class).withSeed(12345L).create()`.

## Settings

```java
@ExtendWith(InstancioExtension.class)
class OrderTest {

  @WithSettings
  static final Settings SETTINGS = Settings.create()
    .set(Keys.COLLECTION_MIN_SIZE, 1)
    .set(Keys.COLLECTION_MAX_SIZE, 3);
}
```

## Single values

The generators API produces one value. Call `.get()` on the result:

```java
String email = Instancio.gen().net().email().get();
String phone = Instancio.gen().text().pattern("+1-#d#d#d-#d#d#d-#d#d#d#d").get();
var past = Instancio.gen().temporal().localDateTime().past().get();
int quantity = Instancio.gen().ints().range(1, 10).get();
```

In a text pattern, `#d` is a digit, `#a` alphanumeric, `#c` lower case letter and `#C` upper case letter. A bare `#` is not valid.

## Key points

1. Use it where an object has many properties and most do not matter to the test.
2. Set the fields the test depends on. Leave the rest random.
3. Ignore ids, versions and audit fields before persisting.
4. Add `InstancioExtension` so failures report a seed.
5. Do not use random data where the exact value matters to the assertion. Set it explicitly.
