# gradle-wrapper-upgrade

`gradle-wrapper-upgrade` upgrades the Gradle wrapper of an existing build, on Gradle 7.0 to 9.x. It comes from [gradle/gradle-skills](https://github.com/gradle/gradle-skills) and is included unmodified under the Apache-2.0 licence.

## Use it when

- You want to upgrade or bump the Gradle wrapper, `gradlew`, or the Gradle version of a build.
- You want to know how to do that.

## What it does

It works in one of two modes, depending on how you ask:

- "Upgrade the wrapper" performs the upgrade. It pins the target version and its checksum, takes a baseline of the build, runs the `wrapper` task twice, and verifies the result. If the build no longer configures, it rolls back and stops.
- "How do I upgrade the wrapper?" answers with commands you can copy and run, and does not run them.

## Not for

Adding a wrapper to a build that has none.

## More detail

See the [SKILL.md](../../../skills/gradle-wrapper-upgrade/SKILL.md) file.
