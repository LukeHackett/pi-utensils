# java-junit

`java-junit` helps Pi write, review, and fix Java tests with JUnit 6 (Jupiter), and with AssertJ and Mockito where the project uses them.

## Use it when

You are adding, changing, or fixing Java unit or integration tests.

## What it does

- Reads the existing tests first and copies their conventions.
- Covers test structure and naming, assertions, parameterized and nested tests, and Mockito annotations.
- Keeps tests deterministic, including time and randomness.
- Separates unit tests (`*Test`) from integration tests (`*IntegrationTest` or `*IT`).
- Does not skip or delete failing tests to make a build pass.

It assumes JUnit is already set up in the build.

## Not for

Configuring Maven or Gradle, or migrating between JUnit versions.

## More detail

See the [SKILL.md](../../../skills/java-junit/SKILL.md) file.
