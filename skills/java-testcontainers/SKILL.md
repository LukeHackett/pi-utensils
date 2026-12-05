---
name: java-testcontainers
description: 'Write reliable integration tests in plain Java with Testcontainers 2.x: JUnit Jupiter lifecycle, singleton containers, reuse, common modules (PostgreSQL, MySQL, Kafka, MongoDB, LocalStack), generic containers, wait strategies, networks, init scripts, Docker Compose, CI and Docker/Podman setup. Use when adding or fixing Testcontainers tests. Framework-neutral.'
license: MIT
metadata:
  author: Luke Hackett
  version: "1.0.0"
---

# Java Testcontainers (2.x)

Run real dependencies (databases, brokers, caches) in Docker for integration tests. This skill is framework-neutral. If the project uses Spring Boot and the `spring-boot-testing` skill is installed, use it for `@ServiceConnection`, `@DynamicPropertySource` and test slices. For Quarkus, use Quarkus Dev Services (see the Quarkus documentation) instead of hand-wired containers.

Snippets in this skill and its references compile against Testcontainers 2.0.5 with JUnit 6.0.3. They were not run against a Docker daemon. The JUnit extension was checked to load under JUnit 6.0.3 and skip cleanly when Docker is missing.

## Workflow

1. Detect the existing version (`pom.xml` / `build.gradle`) and test framework (JUnit Jupiter). Testcontainers 2.x has no JUnit 4 support.
2. Pick the smallest container that matches production (same DB engine and major version; never H2 as a stand-in for behavior you care about).
3. Choose a lifecycle (table below), configure waiting, wire connection details into the code under test.
4. Run locally and in CI; check Docker availability and speed.

## Testcontainers 2.x essentials

- Artifacts are all prefixed `testcontainers-`: `org.testcontainers:testcontainers-junit-jupiter`, `testcontainers-postgresql`, `testcontainers-mysql`, `testcontainers-kafka`, etc. Core stays `org.testcontainers:testcontainers`.
- Module container classes live in per-module packages, e.g. `org.testcontainers.postgresql.PostgreSQLContainer`. Core classes (`GenericContainer`, `Network`, `wait.strategy.*`) remain under `org.testcontainers.containers`.
- Module container classes are not generic: `PostgreSQLContainer`, not `PostgreSQLContainer<?>`.
- The old generic classes (for example `org.testcontainers.containers.PostgreSQLContainer<?>`) still exist in the 2.0.5 module jars but are deprecated. Use the new package in new code.
- Use a BOM to keep versions aligned: `org.testcontainers:testcontainers-bom:2.0.5`. Version numbers in this skill are examples: reuse the versions the project already has, and for a new project look up the current release on Maven Central.
- Docker Compose: use `ComposeContainer` (Compose v2); `DockerComposeContainer` is deprecated.

```xml
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.testcontainers</groupId>
      <artifactId>testcontainers-bom</artifactId>
      <version>2.0.5</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
<dependencies>
  <dependency>
    <groupId>org.testcontainers</groupId>
    <artifactId>testcontainers-junit-jupiter</artifactId>
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.testcontainers</groupId>
    <artifactId>testcontainers-postgresql</artifactId>
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.postgresql</groupId>
    <artifactId>postgresql</artifactId>
    <version>42.7.15</version>
    <scope>test</scope>
  </dependency>
</dependencies>
```

Gradle: `testImplementation platform("org.testcontainers:testcontainers-bom:2.0.5")`, then the same Testcontainers artifacts without versions, plus `testRuntimeOnly "org.postgresql:postgresql:42.7.15"`. The Testcontainers module does not bundle the JDBC driver; skip the explicit driver when the project already depends on one (e.g. via Spring Boot's BOM).

## Minimal test

```java
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class CustomerStoreIT {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Test
    void connects() throws Exception {
        try (var c = java.sql.DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())) {
            org.junit.jupiter.api.Assertions.assertTrue(c.isValid(2));
        }
    }
}
```

Always pin the image tag (never `latest`); match the production major version. Other modules (MySQL, Kafka, MongoDB, LocalStack) and Redis: `references/containers-and-waiting.md`.

## Lifecycle decision

| Need | Pattern |
| --- | --- |
| One container per test class | `static @Container` field |
| Fresh container per test method (slow, strong isolation) | non-static `@Container` field |
| One container for the whole test run (fastest) | singleton holder, see `references/lifecycle-and-reuse.md` |
| Keep containers between local runs | `withReuse(true)` + opt-in property, local only |

Prefer sharing a container and isolating **data** (truncate/rollback, unique schema or DB per test) over restarting containers.

## Checklist

- [ ] Image tag pinned and matches production.
- [ ] Wait strategy meaningful (module defaults are usually fine; custom for `GenericContainer`).
- [ ] No fixed host ports; use `getMappedPort`/`getHost`.
- [ ] Containers shared across classes where possible (singleton).
- [ ] Integration tests named `*IT` and run by Failsafe (Maven) or a separate Gradle test task, so unit tests stay fast. Failsafe's defaults do not match `*IntegrationTest`; if the project uses that suffix, set Failsafe `<includes>` for it (see the Failsafe integration tests reference in the `spring-boot-testing` skill).
- [ ] No secrets or real credentials in test containers.
- [ ] CI runner has Docker; log output is captured on failure.

## Related skills (use when installed)

- `java-junit`: test structure and naming, including unit versus integration test suffixes.
- `spring-boot-testing`: `@ServiceConnection`, `@DynamicPropertySource`, test slices, Failsafe setup.
- `java-springboot`: dev-time Testcontainers with `spring-boot:test-run`.
- `java-hibernate-jpa`: testing persistence code against a real database.

## References

- `references/lifecycle-and-reuse.md`: per-class/per-method, singleton pattern, reuse, parallel runs, data isolation.
- `references/containers-and-waiting.md`: modules vs `GenericContainer`, common modules, wait strategies, env/config, init scripts, copy files, networks, multi-container setups, Docker Compose.
- `references/environment-ci-troubleshooting.md`: Docker/Podman/Colima setup, CI, private registries, performance, common errors, Surefire fork hangs.

Official docs: <https://java.testcontainers.org/>. Release notes: <https://github.com/testcontainers/testcontainers-java/releases>.
