# @DataJpaTest

Tests JPA entities and Spring Data repositories without the web layer or services. Dependency: `spring-boot-starter-data-jpa-test`.

```java
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
```

## What is loaded

Entities, Spring Data JPA repositories, `DataSource`, `EntityManager`, `TestEntityManager`, `JdbcTemplate` and the transaction manager. Controllers, services and other `@Component` beans are not loaded. Use `@Import` for what you need, such as an auditing or custom repository configuration.

SQL is logged by default. Turn it off with `@DataJpaTest(showSql = false)`.

## Default: embedded database

If an embedded database (H2, HSQLDB, Derby) is on the test classpath, the slice replaces the `DataSource` with it. This is fast and fine for mapping and simple query tests, but it will not catch dialect, constraint or native-query differences.

```java
@DataJpaTest
class OrderRepositoryTest {

  @Autowired
  OrderRepository orders;

  @Autowired
  TestEntityManager em;

  @Test
  void shouldFindOrdersByStatus() {
    em.persist(new Order("PENDING"));
    em.persist(new Order("COMPLETED"));
    em.flush();

    assertThat(orders.findByStatus("PENDING"))
      .hasSize(1)
      .first().extracting(Order::getStatus).isEqualTo("PENDING");
  }
}
```

## Real database with Testcontainers

Use the production database engine when behaviour depends on it. With `@ServiceConnection`, no `@AutoConfigureTestDatabase` is needed: the slice leaves a `@ServiceConnection` database alone (the default is `Replace.NON_TEST`).

```java
@DataJpaTest
@Import(TestcontainersConfiguration.class)
class OrderRepositoryPostgresTest {

  @Autowired
  OrderRepository orders;
}
```

`TestcontainersConfiguration` declares the container as a bean. See [testcontainers.md](testcontainers.md) for the configuration class, the per-class alternative and the lifecycle trade-offs. Name the class `*IT` if you want it in Failsafe ([failsafe-integration-tests.md](failsafe-integration-tests.md)).

If the database is not wired through `@ServiceConnection`, a `@DynamicPropertySource` or a Testcontainers JDBC URL (for example a plain `spring.datasource.url` from a properties file), the slice still replaces it with an embedded one. Add `@AutoConfigureTestDatabase(replace = Replace.NONE)` (`org.springframework.boot.jdbc.test.autoconfigure`) to keep it.

Reserved words: an entity named `Order` maps to a table named `order`, which is a reserved word in SQL. Use `@Table(name = "orders")`.

## Transactions

Each test runs in a transaction that rolls back afterwards. Writes are often not sent to the database until flush, so call `em.flush()` after `persist` to run the SQL and trigger constraint violations before you query.

```java
@Test
@Rollback(false)                  // commit; rarely needed
void shouldPersist() { }

@Test
@Transactional(propagation = Propagation.NOT_SUPPORTED)   // no transaction
void shouldRunWithoutTransaction() { }
```

Use `@Transactional(propagation = NOT_SUPPORTED)` on the class to disable transactions for all tests, for example when testing `@Transactional` behaviour of your own code.

## Custom and derived queries

```java
@Query("select o from Order o where o.createdAt > :date and o.status = :status")
List<Order> findRecentByStatus(@Param("date") LocalDateTime date, @Param("status") String status);
```

```java
@Test
void shouldFindRecentOrders() {
  var old = new Order("PENDING");
  old.setCreatedAt(LocalDateTime.now().minusDays(10));
  var recent = new Order("PENDING");
  recent.setCreatedAt(LocalDateTime.now().minusHours(1));
  em.persist(old);
  em.persist(recent);
  em.flush();

  assertThat(orders.findRecentByStatus(LocalDateTime.now().minusDays(1), "PENDING"))
    .extracting(Order::getId)
    .containsExactly(recent.getId());
}
```

Native queries (needs the real database if it uses its dialect):

```java
@Query(value = "select coalesce(sum(total), 0) from orders where status = 'PENDING'", nativeQuery = true)
BigDecimal calculatePendingTotal();
```

```java
assertThat(orders.calculatePendingTotal()).isEqualByComparingTo("300");
```

Compare `BigDecimal` with `isEqualByComparingTo`. `isEqualTo(new BigDecimal("300.00"))` also checks scale and can fail on a correct value.

## Pagination

```java
@Test
void shouldReturnPagedResults() {
  for (int i = 0; i < 20; i++) {
    em.persist(new Order("PENDING"));
  }
  em.flush();

  var page = orders.findByStatus("PENDING", PageRequest.of(0, 10));

  assertThat(page.getContent()).hasSize(10);
  assertThat(page.getTotalElements()).isEqualTo(20);
}
```

## Lazy loading

Clear the persistence context so the entity is loaded from the database instead of the first-level cache:

```java
@Test
void shouldLazyLoadItems() {
  var order = new Order("PENDING");
  order.addItem(new OrderItem("Product", 2));
  em.persist(order);
  em.flush();
  em.clear();

  var found = orders.findById(order.getId()).orElseThrow();

  assertThat(found.getItems()).hasSize(1);
}
```

The test is transactional, so lazy loading works. A `LazyInitializationException` here means the test ran without a transaction.

## Cascades

```java
@Test
void shouldCascadeDelete() {
  var order = new Order("PENDING");
  order.addItem(new OrderItem("Product", 2));
  em.persist(order);
  em.flush();
  var itemId = order.getItems().get(0).getId();

  orders.delete(order);
  em.flush();

  assertThat(em.find(OrderItem.class, itemId)).isNull();
}
```

## SQL fixtures

```java
@DataJpaTest
@Sql("/seed-orders.sql")
class SeededOrderRepositoryTest { }
```

`@Sql` is `org.springframework.test.context.jdbc.Sql`. It runs in the test's transaction by default, so it is rolled back too.

## Generated test data

For entities with many fields, use [Instancio](instancio.md). Ignore generated ids.

## Key points

1. Use `TestEntityManager` to arrange data. Use the repository for the code under test.
2. Call `flush()` after `persist()`, and `clear()` when you want to reload from the database.
3. Use a real database for dialect, constraint, JSON and native-query behaviour.
4. Do not mock repositories in this slice.
5. Test negative cases: no result, constraint violation, empty page.
