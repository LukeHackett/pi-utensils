# Core practices: errors, nulls, immutability, concurrency, review

Snippets in this file compiled with `-Xlint:all -Werror` on JDK 21 and 25. Minimum Java versions are noted where a snippet needs more than 8. Follow the project's existing conventions first; apply these when the project has none, or when writing new code.

## Exceptions

```java
// Keep the cause; add context the stack trace does not have.
try {
    return repository.load(id);
} catch (IOException e) {
    throw new UncheckedIOException("cannot load order " + id, e);
}

// try-with-resources closes in reverse order, and keeps the primary exception.
try (var in = Files.newBufferedReader(path); var out = Files.newBufferedWriter(target)) {
    in.transferTo(out);
}
```

- Catch the narrowest type you can handle. Never `catch (Throwable)`; `catch (Exception)` only at a boundary (main, request handler, thread entry point).
- Never swallow an exception. An empty `catch` is a bug. If ignoring is correct, name the variable `ignored` and say why in a comment.
- Always pass the original exception as the cause when wrapping. Do not call `e.printStackTrace()`; log it (see `quality-and-packaging.md`) or rethrow it.
- Handle an exception once. Either log it where it is handled or rethrow it, not both.
- Unchecked exceptions (`IllegalArgumentException`, `IllegalStateException`) for programming errors and violated preconditions. Checked exceptions for recoverable conditions the caller can act on. Do not add a checked exception to a public method as a side effect (public API change: ask first).
- Do not use exceptions for normal control flow. Do not return `null` or an error code to signal failure when an exception, `Optional` or a result type expresses it.
- When catching `InterruptedException` and not rethrowing it, restore the flag with `Thread.currentThread().interrupt()`.
- Messages say what failed and with which value (`"port must be 1-65535, was " + port`). Do not put secrets or personal data in them.

## Null handling

```java
public Order(String id, List<String> lines) {   // List.copyOf needs 10+
    this.id = Objects.requireNonNull(id, "id");     // fail fast at the boundary
    this.lines = List.copyOf(lines);                 // also rejects null elements
}

Optional<Customer> find(String id);                  // absence is a normal result
```

- Validate arguments at public entry points with `Objects.requireNonNull(x, "name")`. Do not scatter null checks through private code.
- Return `Optional<T>` for "may be absent" results. Do not use `Optional` for fields, method parameters or collection elements, and never return `null` from a method that returns `Optional`, `List`, `Set`, `Map` or an array. Return an empty collection.
- Do not call `Optional.get()` without `isPresent()`; prefer `orElse`, `orElseGet`, `orElseThrow` or `map`.
- Compare with the known non-null on the left (`"x".equals(s)`) or use `Objects.equals(a, b)`.
- Honour the project's nullness annotations (JSpecify, Checker Framework, Jakarta, JetBrains) if present. Do not introduce a new annotation library.

## Immutability

```java
public final class Money {
    private final BigDecimal amount;
    private final String currency;

    public Money(BigDecimal amount, String currency) {
        this.amount = Objects.requireNonNull(amount, "amount");
        this.currency = Objects.requireNonNull(currency, "currency");
    }

    public Money plus(Money other) {                 // returns a new value
        return new Money(amount.add(other.amount), currency);
    }
}
```

- Default to `final` fields and `final` classes (or records on 16+) for value types. Add a setter only when a caller needs one.
- Copy mutable inputs and outputs: `List.copyOf` (10+), `Collections.unmodifiableList(new ArrayList<>(src))` on 8. Do not expose internal arrays or collections directly.
- `Collections.unmodifiableList(list)` is a read-only view, not a copy; changes to the original still show through.
- Use `java.time`, not `Date`/`Calendar`, in new code. Use `BigDecimal` (constructed from a `String`, not a `double`) or integer minor units for money.
- Use immutable value objects for map keys and set elements. Override `equals` and `hashCode` together, or use a record.
- Do not make a class immutable if the project's frameworks need mutability (JPA entities, some serialisation libraries). Follow the framework skill.

## Concurrency basics

```java
// Needs 19+: ExecutorService is AutoCloseable and close() waits for tasks. On 8, call shutdown() and awaitTermination().
try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
    List<Future<Integer>> results = new ArrayList<>();
    for (int i = 0; i < 10; i++) {
        int n = i;
        results.add(pool.submit(() -> n * n));
    }
    for (Future<Integer> f : results) {
        f.get();                                     // rethrows task failure as ExecutionException
    }
}

// Shared counters and caches
AtomicInteger hits = new AtomicInteger();
ConcurrentMap<String, String> cache = new ConcurrentHashMap<>();
cache.computeIfAbsent("k", k -> k.toUpperCase());    // atomic, no check-then-act race
```

- Prefer not sharing mutable state. Pass immutable data between threads; confine mutable data to one thread.
- Use `java.util.concurrent` (`ExecutorService`, `ConcurrentHashMap`, `AtomicInteger`, `CountDownLatch`, `Semaphore`, `CompletableFuture`) instead of raw `Thread`, `wait`/`notify` or hand-written locks.
- Check-then-act on a shared collection is a race (`if (!map.containsKey(k)) map.put(k, v)`). Use `putIfAbsent`, `computeIfAbsent` or `merge` on a concurrent map.
- A synchronised or concurrent collection does not make a sequence of calls atomic. Hold one lock around the whole compound action.
- Hold locks briefly, never call unknown or blocking code while holding one, and always take multiple locks in the same order. For a `ReentrantLock`, call `lock.lock()` before the `try` and `lock.unlock()` in `finally`.
- Create executors you own with a bound (fixed pool or semaphore) and shut them down. Do not use `Executors.newCachedThreadPool()` for unbounded input. Name threads (`ThreadFactory`) so dumps are readable.
- Do not use `Thread.stop` or `Thread.suspend`, and do not call `System.exit` from library code.
- Non-volatile fields shared between threads without a lock are a data race. Use `volatile` for a simple flag, `Atomic*` for counters, or a lock for anything compound.
- For blocking I/O at scale on 21+, use virtual threads (see `modern-java.md`). `parallelStream()` is for CPU-bound, side-effect-free work on large inputs; it shares the common pool, so do not run blocking calls in it.
- Test concurrent code with deterministic tools (latches, `Awaitility`-style polling if the project has it). Do not use `Thread.sleep` to wait for another thread.

## Java code review checklist

Use when asked to review Java code. Report findings with file, line and a suggested fix; do not apply unrelated changes.

1. **Behaviour.** Does it do what the change claims? Edge cases: empty input, null, duplicates, very large input, time zones, character encoding, `int` overflow.
2. **Errors.** Swallowed, logged-and-rethrown or lost-cause exceptions. Resources not closed. `InterruptedException` ignored.
3. **Nulls and contracts.** Public methods that return `null` for collections, `Optional.get()` without a check, missing argument validation at the boundary.
4. **Immutability and state.** Exposed internal collections, mutable static fields, shared mutable state without synchronisation, check-then-act races.
5. **API and compatibility.** Changed public signatures, serialised or wire formats, and checked exceptions. These need the user's agreement.
6. **Language level.** Anything newer than the project's configured release, or preview APIs.
7. **Dependencies and build.** New runtime dependencies, versions changed as a side effect, test or lint rules weakened.
8. **Security.** String-built SQL, shell commands or paths from untrusted input, unsafe deserialisation (`ObjectInputStream` on untrusted data), `Random` for secrets (use `SecureRandom`), secrets in code or logs. Use the `security-review` skill for a full audit.
9. **Tests.** New behaviour and bug fixes have tests. No deleted, disabled or loosened tests. Use `java-junit` conventions.
10. **Readability.** Names say what things are, methods do one thing, comments explain why, and the diff does not mix formatting changes with logic.
