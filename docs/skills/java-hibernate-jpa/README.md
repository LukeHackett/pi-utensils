# java-hibernate-jpa

`java-hibernate-jpa` helps Pi diagnose and fix Hibernate ORM and Jakarta Persistence problems in Java. It does not depend on a framework.

## Use it when

You are writing or reviewing JPA entities, mappings, and queries.

## What it does

- Detects the Hibernate version, persistence API, database, and schema tooling first.
- Gives a problem, anti-pattern, and fix for common issues: N+1 queries, lazy loading errors, identifier generation, `equals` and `hashCode` on entities, cascades, pagination, batching, locking, caching, and Lombok on entities.
- Notes the differences between Hibernate 6 and 7.
- Has reference guides for associations, the entity lifecycle, fetching, identifiers, queries, and transactions.

## Not for

Spring Data repository APIs (use [java-springboot](../java-springboot/README.md)), Quarkus Panache, MyBatis, or jOOQ.

## More detail

See the [SKILL.md](../../../skills/java-hibernate-jpa/SKILL.md) file.
