# Environment, CI, troubleshooting

## Docker availability

Testcontainers needs a Docker-API-compatible daemon. Check with `docker info`.

- Docker Desktop, Rancher Desktop, Colima, OrbStack, and Podman (Docker-compatible socket) work. When the socket is non-standard, set `DOCKER_HOST` (e.g. `unix:///run/user/1000/podman/podman.sock`); with rootless Podman, `TESTCONTAINERS_RYUK_DISABLED=true` may be needed if the Ryuk sidecar cannot mount the socket (then clean up containers yourself).
- Settings can live in `~/.testcontainers.properties` (`docker.host=...`) or `TESTCONTAINERS_*` environment variables.
- Colima on macOS: `DOCKER_HOST=unix://$HOME/.colima/default/docker.sock` and `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`.
- Without Docker, tests fail with "Could not find a valid Docker environment". Fix the environment, or gate optional local runs with `@Testcontainers(disabledWithoutDocker = true)`.

## CI

- GitHub Actions `ubuntu-*` runners ship Docker; no setup needed. Self-hosted runners must expose the socket to the job user.
- Docker-in-Docker CI (GitLab, containerized Jenkins agents): mount the host socket or use a DinD service and set `DOCKER_HOST`; set `TESTCONTAINERS_HOST_OVERRIDE` if the daemon host is not localhost.
- Cache images between runs and avoid Docker Hub rate limits with a registry mirror (`hub.image.name.prefix` in properties or `TESTCONTAINERS_HUB_IMAGE_NAME_PREFIX`).
- Private registries: `docker login` (credential helpers in `~/.docker/config.json` are honoured).
- Do not enable container reuse in CI.
- Print container logs on failure and keep timeouts generous (2 minutes for heavy images).
- Separate unit and integration phases (`maven-failsafe-plugin` with `*IT`, or a Gradle `integrationTest` task).

## Performance checklist

1. Singleton containers across classes (see `lifecycle-and-reuse.md`).
2. Small images (`-alpine`, slim) pinned by tag; pre-pull in CI.
3. `withTmpFs` for database data dirs.
4. Truncate/rollback instead of restarting.
5. Start independent containers in parallel (`Startables.deepStart(a, b, c).join()`, `org.testcontainers.lifecycle.Startables`).
6. Avoid heavyweight services if a lighter equivalent preserves the behavior under test.

## Common errors

| Symptom | Likely cause / fix |
| --- | --- |
| `Could not find a valid Docker environment` | Daemon down or wrong socket; set `DOCKER_HOST`. |
| Container startup timeout | Wrong wait strategy, image crash (read `getLogs()`), low resources; raise timeout. |
| Connection refused right after start | Port open but app not ready; use HTTP/log/healthcheck wait. |
| Works for first class, fails for next | `@Container` on a singleton stopped after first class; remove the annotation. |
| Container cannot reach another | Mapped port used inside a network; use alias + internal port. |
| Maven: `'dependencies.dependency.version' for org.testcontainers:postgresql:jar is missing` (or the Gradle equivalent) | Old artifact name. 2.x artifacts are prefixed `testcontainers-` (`testcontainers-postgresql`) and are managed by `testcontainers-bom`. |
| Deprecation warnings on `org.testcontainers.containers.PostgreSQLContainer` | Old generic class, still present in the module jars. Import the per-module class (`org.testcontainers.postgresql.PostgreSQLContainer`) and drop the `<?>`. |
| Ryuk errors | Rootless/Podman socket mount; see Docker availability. |

## Surefire fork hangs after the tests

Symptom: `The exit has elapsed 30 seconds after System.exit(0)` or `going to kill self fork JVM`. A JVM shutdown hook hangs after the tests. This message is not specific to Testcontainers.

It was not reproduced with Testcontainers 2.0.5 and Surefire 3.5.x on Docker Desktop, with a static `@Container`, `@ServiceConnection` and a Spring-managed container bean (all exited within a second). Docker Desktop, Ryuk and Testcontainers 2.x are therefore not the cause by themselves.

1. During the 30 seconds, run `jstack <fork pid>` (or `jcmd <fork pid> Thread.print`) and find the blocked shutdown-hook thread.
2. The usual cause is an application or Spring context hook that closes a pool or client against a container that is already gone, or a hook the project registered itself.
3. Close such resources before the container stops. To fail faster, lower `-Dsurefire.exitTimeout=<seconds>`.

Docs: <https://java.testcontainers.org/>; releases: <https://github.com/testcontainers/testcontainers-java/releases>
