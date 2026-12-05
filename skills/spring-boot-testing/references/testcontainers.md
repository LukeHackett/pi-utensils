# Testcontainers with Spring Boot

Run real databases and brokers in Docker for integration tests, and let Spring Boot connect to them with `@ServiceConnection`. This page covers the Spring Boot integration. For the generic container lifecycle, singleton and reuse rules, CI and Docker or Podman setup, use the `java-testcontainers` skill.

Spring Boot 4 uses Testcontainers 2.x. Snippets here were compile-checked against Boot 4.1.1 and Testcontainers 2.0.5. They were not run, because no Docker daemon was available.

## Dependencies

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-testcontainers</artifactId>
  <scope>test</scope>
</dependency>
<dependency>
  <groupId>org.testcontainers</groupId>
  <artifactId>testcontainers-postgresql</artifactId>
  <scope>test</scope>
</dependency>
<dependency>
  <groupId>org.testcontainers</groupId>
  <artifactId>testcontainers-junit-jupiter</artifactId>
  <scope>test</scope>
</dependency>
```

`testcontainers-junit-jupiter` is only needed for the `@Testcontainers` and `@Container` pattern below. Versions come from the Boot BOM.

Testcontainers 2.x module artifacts are named `testcontainers-<module>` and the container classes live in `org.testcontainers.<module>` and are not generic:

| Service | Artifact | Container class |
| --- | --- | --- |
| PostgreSQL | `testcontainers-postgresql` | `org.testcontainers.postgresql.PostgreSQLContainer` |
| MySQL | `testcontainers-mysql` | `org.testcontainers.mysql.MySQLContainer` |
| MariaDB | `testcontainers-mariadb` | `org.testcontainers.mariadb.MariaDBContainer` |
| SQL Server | `testcontainers-mssqlserver` | `org.testcontainers.mssqlserver.MSSQLServerContainer` |
| Oracle (free) | `testcontainers-oracle-free` | `org.testcontainers.oracle.OracleContainer` |
| MongoDB | `testcontainers-mongodb` | `org.testcontainers.mongodb.MongoDBContainer` |
| Kafka | `testcontainers-kafka` | `org.testcontainers.kafka.KafkaContainer` |
| RabbitMQ | `testcontainers-rabbitmq` | `org.testcontainers.rabbitmq.RabbitMQContainer` |
| Neo4j | `testcontainers-neo4j` | `org.testcontainers.neo4j.Neo4jContainer` |

Spring Boot also recognises Redis (by image name `redis`, or the `com.redis` containers), Elasticsearch, Cassandra, Couchbase, Pulsar, ActiveMQ and others. The full list is in the Boot reference: <https://docs.spring.io/spring-boot/reference/testing/testcontainers.html>.

## Recommended: containers as beans

Declare each container as a `@Bean` in a `@TestConfiguration`, annotated with `@ServiceConnection`. Spring manages its lifecycle: it starts before other beans and stops after them, once per cached context. This avoids a cached context outliving a container that the Testcontainers extension has already stopped.

```java
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {      // public: tests in other packages import it

  @Bean
  @ServiceConnection
  PostgreSQLContainer postgresContainer() {
    return new PostgreSQLContainer("postgres:18-alpine");
  }
}
```

```java
@DataJpaTest
@Import(TestcontainersConfiguration.class)
class OrderRepositoryIT { }

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class OrderFlowIT { }
```

`@ServiceConnection` creates the connection details bean (`JdbcConnectionDetails`, and others such as Flyway and R2DBC). It overrides `spring.datasource.*` properties, so no `@DynamicPropertySource` is needed.

With `@DataJpaTest`, do not add `@AutoConfigureTestDatabase(replace = NONE)`. A `@ServiceConnection` database is left in place by default.

### Several services

```java
@TestConfiguration(proxyBeanMethods = false)
class InfrastructureConfiguration {

  @Bean @ServiceConnection
  PostgreSQLContainer postgres() { return new PostgreSQLContainer("postgres:18-alpine"); }

  @Bean @ServiceConnection
  MongoDBContainer mongo() { return new MongoDBContainer("mongo:8"); }

  @Bean @ServiceConnection
  KafkaContainer kafka() { return new KafkaContainer("apache/kafka-native:3.8.1"); }

  @Bean @ServiceConnection(name = "redis")      // generic container: say which service it is
  GenericContainer<?> redis() {
    return new GenericContainer<>(DockerImageName.parse("redis:7")).withExposedPorts(6379);
  }
}
```

Use `@ServiceConnection(name = "...")` only for a `GenericContainer`, so Boot knows the service type. It does not select between two databases.

### Two databases of the same kind

`@ServiceConnection` configures Boot's single auto-configured datasource. For a second datasource, declare both containers as beans and register your own datasource properties with a `DynamicPropertyRegistrar` bean:

```java
@Bean
DynamicPropertyRegistrar databaseProperties(PostgreSQLContainer primary, PostgreSQLContainer analytics) {
  return registry -> {
    registry.add("app.primary.url", primary::getJdbcUrl);
    registry.add("app.analytics.url", analytics::getJdbcUrl);
  };
}
```

## Importing a container interface

If containers are declared as constants on an interface (shared with non-Spring tests), import them with `@ImportTestcontainers`:

```java
interface Containers {
  @Container
  @ServiceConnection
  PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18-alpine");
}

@DataJpaTest
@ImportTestcontainers(Containers.class)
class OrderRepositoryIT { }
```

`@Container` here is `org.testcontainers.junit.jupiter.Container`. `@ImportTestcontainers` is `org.springframework.boot.testcontainers.context.ImportTestcontainers`.

## Alternative: the JUnit extension

```java
@DataJpaTest
@Testcontainers
class OrderRepositoryIT {

  @Container
  @ServiceConnection
  static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");
}
```

This is the shortest form, but the extension stops the container after the test class, while Spring may keep the context in its cache and reuse it for another class. A later test then finds a context whose container is gone, and fails with connection errors. Avoid it when more than one test class can share the context. Prefer container beans.

## `@DynamicPropertySource`

Use it when there is no `@ServiceConnection` support for the service:

```java
@DynamicPropertySource
static void properties(DynamicPropertyRegistry registry) {
  registry.add("app.upstream.url", upstream::getUrl);
}
```

## Customising a container

```java
@Bean
@ServiceConnection
PostgreSQLContainer postgres() {
  return new PostgreSQLContainer("postgres:18-alpine")
    .withInitScript("schema.sql")
    .withDatabaseName("orders")
    .withUsername("tester")
    .withPassword("secret")
    .waitingFor(Wait.forLogMessage(".*database system is ready.*", 2));
}
```

Prefer migrations (Flyway or Liquibase) over init scripts so the test uses the same schema as production. Flyway runs automatically on startup with the container's connection, so a test does not need to call `flyway.migrate()`. In Boot 4, Flyway needs `spring-boot-starter-flyway` (and `spring-boot-starter-flyway-test` for tests).

Pin image versions to production, for example `postgres:18-alpine`. Do not use `latest`.

## Reuse across runs (local only)

Testcontainers can keep a container running between runs on a developer machine (`withReuse(true)` plus opt-in in `~/.testcontainers.properties`). The rules, caveats and a safe pattern are in the `java-testcontainers` skill. Do not enable reuse in CI.

## Running the application against the same containers

A main class in `src/test/java` starts the application with the test containers for local development:

```java
public class TestApplication {

  public static void main(String[] args) {
    SpringApplication.from(Application::main)
      .with(TestcontainersConfiguration.class)
      .run(args);
  }
}
```

## Running `*IT` classes

Maven runs `*IT` classes in Failsafe, not Surefire. See [failsafe-integration-tests.md](failsafe-integration-tests.md), or they will silently not run. Testcontainers tests need a running Docker-compatible daemon.

## Key points

1. Prefer container beans with `@ServiceConnection`.
2. One container per cached context. Keep the number of distinct contexts small ([context-caching.md](context-caching.md)).
3. Use the production database engine and version.
4. Keep containers out of unit tests and slices that do not need a database.
5. Do not use an in-memory database to stand in for behaviour you care about.
