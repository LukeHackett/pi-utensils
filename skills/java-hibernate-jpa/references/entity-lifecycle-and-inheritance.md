# Entity lifecycle and inheritance

## Entity states

| State | Meaning | How an entity gets there |
| --- | --- | --- |
| Transient (new) | Not associated with a persistence context; no database row | `new Order()` |
| Managed (persistent) | Tracked by the persistence context; changes are flushed automatically | `persist`, `find`, a query result, the return value of `merge` |
| Detached | Has an id and a row, but the context that tracked it is closed, cleared or has evicted it | Transaction or session ends, `clear()`, `detach()` |
| Removed | Managed entity scheduled for deletion at flush | `remove` |

## Operations

| Operation | Effect | Pitfall |
| --- | --- | --- |
| `persist(e)` | Transient -> managed. The same instance becomes managed. | On a detached entity it throws (`detached entity passed to persist`). With `IDENTITY` ids the INSERT runs immediately. |
| `merge(e)` | Copies the state of a detached (or transient) `e` onto a managed instance and **returns that instance**. The argument stays detached. | Use the returned instance, never the argument. It overwrites managed state with whatever `e` holds, including stale or null fields. |
| `remove(e)` | Managed -> removed. The DELETE runs at flush. | On a detached entity it throws; `find` or `merge` it first. Cascades follow the mapping. |
| `find(T.class, id)` | Returns a managed entity, or `null` when the row is missing. Hits the first-level cache before the database. | Loads the entity immediately, and eager associations with it. |
| `getReference(T.class, id)` | Returns an id-only proxy without a SELECT. | Throws `EntityNotFoundException` on first access if the row is missing. Access after the session closes fails. |
| `refresh(e)` | Reloads state from the database and discards unflushed changes. | Overwrites in-memory changes. |
| `detach(e)` / `clear()` | Stops tracking one entity or all entities. | Pending unflushed changes to them are lost. |
| `flush()` | Writes pending changes to the database inside the current transaction. | It does not commit. |

## Dirty checking and flush

- A managed entity is compared with the snapshot taken at load time. Changed state is written at flush, so no `save`/`update` call is needed (see `locking-transactions-caching.md`).
- Flush happens at commit, before a query that touches changed tables (`FlushModeType.AUTO`), and on explicit `flush()`.
- Setting a field on a **detached** entity does nothing until you `merge` it, or reload the entity and copy the allowed fields onto it.
- Prefer: load the managed entity inside the transaction, change it, let flush write it. Use `merge` for detached state you cannot avoid, and see the cascade pitfalls in `associations-and-cascade.md`.

```java
@Transactional                                   // or an explicit transaction
void rename(long id, String name) {
    Customer c = em.find(Customer.class, id);    // managed
    c.setName(name);                             // dirty checking writes it at commit
}
```

## Inheritance strategies

```java
@Entity
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "kind")
abstract class Payment {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE) Long id;
}

@Entity @DiscriminatorValue("CARD")
class CardPayment extends Payment { String last4; }
```

| Strategy | Tables | Polymorphic query | Constraints | Use when |
| --- | --- | --- | --- | --- |
| `SINGLE_TABLE` (default) | One table, discriminator column | One SELECT, no joins | Subclass columns must be nullable; use check constraints for per-type rules | Small hierarchy, mostly polymorphic reads |
| `JOINED` | One table per class, joined by id | Joins every subclass table | `NOT NULL` works on subclass columns | Normalised schema matters; hierarchy is shallow |
| `TABLE_PER_CLASS` | One table per concrete class | `UNION` over all tables | Cannot use `IDENTITY` ids; optional in the specification | Avoid |
| `@MappedSuperclass` (not an entity) | Columns copied into each subclass table | Not queryable, and cannot be the target of an association | Normal | Sharing fields (id, audit columns) only |

- Prefer `SINGLE_TABLE` or `JOINED`; prefer `@MappedSuperclass` when you only want to reuse fields.
- Keep hierarchies shallow. Prefer composition (an `@Embeddable` or an association) when subclasses differ only by data.
- Declare the id, `@Version` and `@Inheritance` once on the root entity.
- Set the discriminator column and values explicitly so renaming a class does not change stored data.
- A query on the base type (`select p from Payment p`) loads every subtype. Subclass-specific lazy associations still cost one query each, so check statement counts (N+1 applies per subtype).

### Polymorphic proxies

A lazy `@ManyToOne` to a base type is a proxy of the **base class**, not of the real subclass. `instanceof CardPayment` and a cast to `CardPayment` fail on the proxy even when the row is a card payment.

Fixes, best first:

1. Avoid needing the subtype: put the behaviour in a base-class method (polymorphism) or use a visitor.
2. Fetch the association in the query (`join fetch`), so the real subclass instance is loaded and not a proxy.
3. Unwrap the proxy: `Payment real = (Payment) Hibernate.unproxy(payment);`, then `instanceof`. This initialises the proxy (one SELECT). The result is the underlying entity, not the proxy, so `==` against the proxy is false.
4. Do not compare `getClass()`; see the proxy-safe `equals` in `identifiers-and-entity-design.md`.
