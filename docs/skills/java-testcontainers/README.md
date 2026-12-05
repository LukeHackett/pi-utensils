# java-testcontainers

`java-testcontainers` helps Pi write reliable integration tests that run real dependencies, such as databases and brokers, in Docker using Testcontainers 2.x. It does not depend on a framework.

## Use it when

You are adding or fixing Testcontainers tests.

## What it does

- Detects the existing Testcontainers version and test framework first.
- Covers the JUnit Jupiter lifecycle, singleton containers, and container reuse.
- Covers the common modules (PostgreSQL, MySQL, Kafka, MongoDB, LocalStack) and generic containers, plus wait strategies, networks, init scripts, and Docker Compose.
- Covers CI, Docker, and Podman setup and troubleshooting.

Testcontainers 2.x has no JUnit 4 support.

## Related skills

For Spring Boot projects, [spring-boot-testing](../spring-boot-testing/README.md) covers `@ServiceConnection` and test slices.

## More detail

See the [SKILL.md](../../../skills/java-testcontainers/SKILL.md) file.
