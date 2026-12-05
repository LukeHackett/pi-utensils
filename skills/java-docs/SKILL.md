---
name: java-docs
description: 'Use this skill when writing, reviewing or fixing Javadoc comments on Java classes, interfaces, records, enums and their members. It covers which members to document, the summary sentence, @param, @return and @throws tags, links and HTML, @since and @deprecated, code examples for the project JDK level, and checking the result with javadoc. Do not use it for inline `//` comments, or to document a whole codebase unless the user asks.'
license: MIT
metadata:
  author: Luke Hackett
  version: "1.0.0"
---

# Java Documentation (Javadoc) Best Practices

Javadoc describes an API to the people who call it. Most applications have little of it, so follow what the project already does and keep changes within the scope the user asked for.

## Before writing

- Read the implementation, the callers and the tests first. Document only behaviour you have verified. Never invent thresholds, thread-safety, nullability or exceptions. If unsure, leave the claim out or ask.
- Match the project's existing style: language, tag order, comment form (`/** */`, or `///` on JDK 23+). Do not rewrite existing comments.
- Check the JDK level (`maven.compiler.release`, the Gradle toolchain, `java -version`) before using newer features, and stay within it.

## What to document

- Document public and protected types and members. Document package-private and private members only if the project already does.
- Skip trivial getters and setters, `@Override` methods that add nothing (they inherit the parent's Javadoc), and test code. Use `{@inheritDoc}` only when an override adds text around the inherited text.
- Do not add `package-info.java` or `module-info.java` documentation unless asked.

## How to write it

- Start with one summary sentence that ends in a full stop. Javadoc copies it into summary tables. Begin method summaries with a verb ("Returns the...", "Creates a..."). Use a noun phrase for types and fields.
- Do not repeat the name. `/** Gets the name. */` on `getName()` says nothing. Describe what the caller needs to know that the signature does not: constraints, side effects, edge cases, ordering, ownership of passed-in objects.
- Put tags after the description, in this order: `@param`, `@return`, `@throws`, `@see`, `@since`, `@deprecated`.
  - `@param name description`: say what the value means and any constraints, not its type. For generics use `@param <T> description`. For a record, document the components with `@param` on the record itself.
  - `@return description`: omit it for `void` methods. Say what the value represents, including when it is empty or `null`, if the code shows that.
  - `@throws Type when...`: list checked exceptions and the unchecked ones the code deliberately throws, such as `IllegalArgumentException` or the `NullPointerException` from `Objects.requireNonNull`.
- Use `{@code x}` for code, literals and values. Use `{@link Type#member}` to refer to other API. Do not use `<code>`.
- Write HTML sparingly. Start a new paragraph with `<p>`, and use `<ul><li>` for lists. Do not self-close tags. Wrap `<`, `>` and `&` in `{@code}` or escape them.
- Leave out `@author` and `@version` unless the project already uses them. Do not put change history, dates, TODOs or commented-out code in Javadoc.

Example:

```java
/**
 * Returns the discounted price for the given order.
 *
 * <p>The discount is applied once per order, after tax. Orders below
 * {@link #MIN_DISCOUNTABLE} are returned unchanged.
 *
 * @param order the order to price, must not be {@code null}
 * @param code the promotion code, or {@code null} for no promotion
 * @return the price in pence, never negative
 * @throws IllegalArgumentException if {@code code} is not a known promotion
 */
public long discountedPrice(Order order, String code) { ... }
```

## Deprecation and versions

- Use `@since` only with the real version in which the API was introduced, which you can read from the project version or the git history.
- Pair `@Deprecated` with a `@deprecated` tag that gives the reason and the replacement: `@deprecated Use {@link #newThing()} instead.`

## Code examples in Javadoc

Add an example only when the usage is not obvious from the signature. Pick the form by JDK level:

- Any JDK: `<pre>{@code ... }</pre>`. Balance the braces, and write `&#64;` for an `@` at the start of a line.
- JDK 18 and later: `{@snippet : ... }`. For longer examples use `{@snippet file="Example.java" region="demo"}` with the file in `snippet-files/`. `javadoc` does not compile snippet files, so compile them in a test source set if they must stay correct.
- JDK 23 and later: Markdown doc comments with `///`. Use them only if the project already does or the user asks.

## Verify

- Run `mvn -q javadoc:javadoc` or `./gradlew javadoc`. For a single file, run `javadoc -Xdoclint:all -d target/javadoc-check <files>`.
- Fix every warning or error you introduced, such as a missing `@param`, bad HTML, an unresolved `{@link}` or an unknown tag.
- Report what you documented and the commands you ran. List any claims you could not verify from the code.
