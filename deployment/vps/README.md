# ArtBoard VPS — Phase 1 deployment

> **Historical implementation narrative.** Chromium installation, browser ENV,
> sandbox diagnostics and browser cancellation instructions below are obsolete
> for the approved native-only release. Use ENVIRONMENT.md,
> PRODUCTION-OPERATOR.md and NATIVE-GENERATOR-ACCEPTANCE.md for the current
> contract. Do not apply sandbox-review candidates or run sandbox-smoke against
> the browser-free image. Prior results/IDs are preserved as historical evidence.

**Current browser-free release:** start with
[RELEASE-ACCEPTANCE.md](RELEASE-ACCEPTANCE.md),
[SECURITY-REVIEW.md](SECURITY-REVIEW.md),
[PRODUCTION-OPERATOR.md](PRODUCTION-OPERATOR.md) and
[NATIVE-GENERATOR-ACCEPTANCE.md](NATIVE-GENERATOR-ACCEPTANCE.md).
The following Phase 1 narrative preserves its historical baseline; its earlier
domain/provider decisions are superseded by the integrated operator handoff.

This is an isolated production implementation, based on source commit
`e67816071aeaa48051ba2422a2761fab82c8d980`. It does not replace the Railway,
Vercel or development configuration. No VPS operation is authorized by this file.
See `FINAL-REVIEW.md` for the latest verification and remaining gates;
`IMPLEMENTATION-REPORT.md` preserves the earlier implementation evidence.
`CHROMIUM-SANDBOX.md` contains the offline later-VPS smoke commands and proposals;
`POSTGRES-TLS-HANDOFF.md` contains the administrator certificate contract.

## Architecture and scope

Host: PostgreSQL 18.7, later Nginx, existing monitoring/backup. Containers:
API (NestJS), Web (Next SSR/BFF), explicit one-shot migrator and admin bootstrap.
Only API/Web run in an ordinary `up`. The existing external bridge is
`artboard-prod`; the Compose file never creates PostgreSQL or Nginx.
Host bindings are exactly `127.0.0.1:4000` and `127.0.0.1:3000`.
The internal Web API origin is `http://api:4000`.

No AllSecure, email-provider, upload, snapshot or actual R2 migration changes.
Public payments remain disabled by the existing production gates. The old
one-off bulk QR gift script still has its TEST-specific inventory/configuration
guards; do not copy its private files into PROD or weaken them. Native QR
generators and both formats remain available and are exercised by the smoke.

## Files

| File | Purpose |
|---|---|
| api.Dockerfile / api.Dockerfile.dockerignore | Debian multi-stage API, migrator, bootstrap and disposable test targets; source allowlist |
| web.Dockerfile / web.Dockerfile.dockerignore | Full Next production build/runtime without introducing global basePath or standalone |
| compose.production.yml | Locked-down runtime services on the existing bridge |
| compose.env.example | Public build/release interpolation values |
| api.env.example / web.env.example | Runtime configuration placeholders, no credentials |
| migrator.env.example / bootstrap.env.example | Narrow one-shot configuration |
| prisma.config.ts / migration-url.cjs / migrate.cjs | Explicit Prisma engine TLS URL and redacted CLI output |
| healthcheck.cjs | Bounded local readiness HTTP probe |
| prune-runtime.cjs | Remove optional Prisma/TypeScript build tools from the runtime dependency stage only |
| validate-web-build.cjs | Public-origin validation, reject private build credentials |
| compose.smoke.yml | Disposable overlay: private internal network, no published ports |
| test/build-with-mock.cjs | No-secret Next build against a synthetic loopback API; runtime JS config generation |
| test/unit.cjs / test/signal-fixture.cjs | Policy, shutdown, TLS config, bootstrap and health checks |
| test/rendering.cjs | Real PDF/Canvas/Sharp/QR/legacy alias smoke, optional real sandboxed Generator |
| test/database.cjs | PostgreSQL/Prisma positive/negative TLS, all migrations, two clients, admin idempotency |
| test/tls-postgres.Dockerfile / .sh / init.sql | Disposable PostgreSQL only; runtime-generated test certificates |
| test/*.env.example | Dummy fixture settings, never production secrets |
| test/run-linux.cjs | Unique project orchestration, evidence and scoped cleanup |
| test/context-audit.cjs / test/verify-local.cjs | Source allowlist canaries and recorded local regression/typecheck runs |
| ENVIRONMENT.md | Complete configuration inventory and rebuild/restart rules |
| IMAGE-LOCK.json | Verified official image references |
| IMPLEMENTATION-REPORT.md | Final scope, evidence, failures, readiness and next steps |

Generated logs, images/ZIPs, keys and `.test-state` are not source. Test results
under `results/` and generated `runtime-next.config.cjs` are ignored.

## Images, dependencies and assets

Build from the **repository root**, with Linux amd64 selected:

```sh
docker build --platform linux/amd64 -f deployment/vps/api.Dockerfile --target api -t artboard-api:SOURCE_COMMIT .
docker build --platform linux/amd64 -f deployment/vps/api.Dockerfile --target migrator -t artboard-migrator:SOURCE_COMMIT .
docker build --platform linux/amd64 -f deployment/vps/api.Dockerfile --target bootstrap -t artboard-bootstrap:SOURCE_COMMIT .
docker build --platform linux/amd64 -f deployment/vps/web.Dockerfile --target web --build-arg NEXT_PUBLIC_API_BASE_URL=https://API_ORIGIN --build-arg SITE_BASE_URL=https://SITE_ORIGIN -t artboard-web:SOURCE_COMMIT .
```

Replace the public origins explicitly; do not pass any private credential as
ARG. The optional AllSecure **public** integration key is a public build value,
not the API password/shared secret. Domain selection remains a separate task.

Node base is the verified official `22.24.0-bookworm-slim` index at
`sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070`.
The disposable PostgreSQL base is official `18.7-bookworm` at
`sha256:d61945156bb80d74caf2b77220d826eca2c1bc4e28fc8d9a4b3b7addd490ad3d`.
These were read from the registry, not invented. No floating `latest` release tag.
Record image digests after the approved build. A dirty worktree build is not
identified uniquely by HEAD; do not treat the implementation's baseline hash as
the final release hash before a separately authorized commit.

The API base installs OpenSSL/CA packages before Prisma engine selection; the
migrator must not inherit a missing-libssl fallback. Every workspace manifest and
the existing lockfile enter `npm ci`. Both Prisma
clients are generated before TypeScript. Runtime dependencies are pruned with
`--omit=dev --omit=peer`; otherwise optional development peer tools retain Prisma
CLI/TypeScript despite a dev-only prune. `prune-runtime.cjs` removes these known
build-only directories/bins explicitly inside the Docker stage; runtime tests
check their absence. Migration images retain the CLI. Preserve
the nested API Sharp 0.35.3 as well as root Sharp 0.34.5 used by Next.

The API also needs Web Alcyone WOFF2 fonts, Web public ArtBoard SVG logos, API
TTF fonts, PDFKit data, PDF.js fonts/cmaps, native Canvas and all three renderer
workspace packages. Their relative paths are preserved under `/app`.
Shared renderer JSON catalog/logo/font metrics and Generator reference CSS are
explicitly included. Web actions/hooks are application source, not dev tools.
An API image containing only `dist` will not work.

Chromium is installed by the lockfile-selected Playwright CLI, with its matching
browser revision and OS libraries. The VPS renderer uses that executable and
`chromiumSandbox:true`. It never silently falls back to a host Chrome or
`--no-sandbox`. All existing generation still blocks browser network requests.

**Sandbox gate:** default seccomp/AppArmor/no-new-privileges may prevent user
namespace creation on a particular host. A successful download/build is not a
successful sandbox launch. If the sandbox test fails, leave the Generator worker
disabled and stop the launch review. Do not add SYS_ADMIN, privileged mode,
disable host protection or remove the sandbox. A reviewed narrow namespace/
seccomp/AppArmor policy or a separately isolated rendering service needs separate
approval; no host changes are implemented here.

Next uses its regular server build, preserving SSR/BFF. VPS-only
`ARTBOARD_BUILD_PROFILE=vps` restricts output tracing to this monorepo. TEST does
not need that variable. A build-time transpilation converts the existing
`next.config.ts` to a runtime CommonJS config so the production Web image does
not retain TypeScript merely to parse its config. No global basePath is added;
the existing artist QR rewrite remains unchanged.
Build-only Webpack cache is removed from the runtime image. Runtime Next cache
is a dedicated writable mount. Docker source allowlists exclude `.next`, local
results, node_modules, env files and keys; `test/context-audit.cjs` verifies this
with fake canaries and exported context file lists, without reading real secrets.

## Secrets, host users and files

Existing host users must not change: API UID/GID **999:987**, Web **997:986**.
The images use the same numeric identities. Passwords/DB URLs/API secrets never
enter build contexts, layers or history.

Host configuration directory: `/etc/artboard/application`, root:root **0700**.
ENV files: `api.env`, `web.env`, `migrator.env`, optional `bootstrap.env`,
root:root **0600**. Run Compose through controlled sudo/root tooling that can
read them. Do not add deploy to the Docker group or make the directory public.
Docker/root-privileged operators can inspect container environment variables:
runtime ENV is not a secret vault.

The CA is public verification material, not the server private key. Bind only
`/etc/artboard/application/tls/postgresql-ca.crt` into the container at
`/run/artboard-certs/postgresql-ca.crt:ro`. It must be readable by the runtime
UID through that mount (e.g. CA file 0644 inside root-only host directory).
Never mount the entire `/etc/artboard` tree or the server's TLS private key.

State directories already exist, with owner API/Web respectively and **0700**:
`/var/lib/artboard/api`, `/var/lib/artboard/web`. No chmod 777 or broad chown.
Web maps its state directory only to `/app/apps/web/.next/cache`.
API maps only `/var/lib/artboard/api`; current business artifacts are in R2,
not that volume. Temporary browser profiles, preview caches and render buffers
need not survive restarts. PostgreSQL, R2 originals/private artifacts and
protected configuration require their own backup; Docker image rollback does
not restore them. Next cache can be rebuilt and is not business data.

Root filesystem is read-only, all capabilities dropped, no-new-privileges set,
init enabled. Explicit size-limited `/tmp` tmpfs and Chromium shm are writable.
The source checkout and Docker socket are never mounted.

## PostgreSQL TLS and migrations

API `DATABASE_URL` and migrator `DIRECT_URL` are **raw URLs**, without SSL
parameters, UNIX socket/host query overrides or libpq compatibility switches.
They must identify the explicitly declared `VPS_DATABASE_HOST` (production
`172.29.10.1`), port 5432, database `artboard`, user `artboard_app`.
Known Railway hostnames are rejected in VPS mode. A disposable test host is
explicitly declared only in the isolated fixture.

API uses `pg` options with read CA, `rejectUnauthorized:true`, and explicit
`checkServerIdentity` against the URL hostname/IP. This avoids pg URL parsing
overwriting the JS TLS object. Both Prisma adapters use the same helper.
The native Prisma migrator has a distinct generated URL:
`sslmode=require&sslaccept=strict&sslcert=/run/artboard-certs/postgresql-ca.crt`.
Its positive/negative tests are independent of the pg adapter tests.
Never use no-verify, accept_invalid_certs, plaintext fallback or global Node TLS
validation disabling. An encrypted connection alone is not identity validation.

For the production gateway, provision a server certificate with **IP SAN
172.29.10.1** signed by the trusted CA; alternatively use a separately approved
internal DNS identity and matching SAN. This task creates no real CA or server
certificates. Fixture certificates are created only in disposable volumes.

There are 34 existing migrations, unchanged. The first needs `pgcrypto`.
Confirm host extension availability and DDL/schema/database ownership before
M9; runtime user must remain non-superuser. No migrate dev/reset/db push/seed.

Migrator is profile-gated and does not run on API startup. It loads an explicit
VPS Prisma config, never root dotenv, and imports neither AppModule nor R2/
email/payment modules. Exit **0** success, **1** migration/process error, **2**
invalid configuration. Log output redacts DB URLs/passwords.
After a migration failure, stop deployment; inspect migration status/logs and
`_prisma_migrations`. Do not automatically reset or mark a failed migration
resolved. Repair requires a concrete, reviewed plan.

## Admin bootstrap

Production startup does not create an admin. Staging/development retain legacy
seed defaults without new required variables; VPS rejects seed credentials and
`ADMIN_AUTO_SEED=true`. The narrow CLI needs no R2/mail/payment service:

```sh
# Future example, not a command executed by this implementation.
sudo sh -c 'cd /srv/artboard/releases/APPROVED_COMMIT && docker compose --env-file /etc/artboard/application/compose.env -f deployment/vps/compose.production.yml --profile bootstrap run --rm --no-deps -T admin-bootstrap < /etc/artboard/application/bootstrap-password'
```

The password input file is root:root 0600 outside Git; no password in command
arguments or Compose environment. stdin is bounded to 1024 bytes and trailing
newline is removed. Alternatively an appropriately protected readable
`ADMIN_BOOTSTRAP_PASSWORD_FILE` is supported; ordinary Compose bind mounts do
not magically remap a root-only file to UID 999, so stdin is preferred.

Explicit email/name/confirmation required; password 12–256 characters, valid
normalized email/name. Existing password hashing and AdminUser model are reused.
Existing admin returns success without password reset; an existing artist email
is refused rather than promoted. A unique-key race for an existing admin is
idempotent. Exit 0 created/already-exists, nonzero configuration/DB failure;
no detailed exception, password or credential logging.

## Workers and shutdown

`PROMOTION_WORKER_ENABLED` and `PORTFOLIO_RECOVERY_WORKER_ENABLED` must be
explicit true/false on VPS; start **false** for internal smoke. Legacy TEST
defaults remain true. Billing CLI/gates and calendar logic are unchanged.
There is no automatic production billing scheduler.

Managed workers are single flight **before** async readiness checks. Poll
intervals stay 2 s/60 s, DB leases/advisory locks stay intact. Shutdown stops
new claims and drains both workers before either Prisma client disconnects.
Default deadline 30 s, maximum 120 s; keep Compose stop grace (75 s default)
above the chosen deadline and a connection/cleanup margin.

On timeout: abort the Generator browser, stop starting further recovery owner
transactions, retain unfinished Generator lease for restart recovery, and fail
the drain. Database disconnect is withheld instead of falsely reporting safe
completion while active work can still use it. Docker's finite stop grace is
the final process boundary. R2 reads already in progress may take their bounded
network timeout to return; this is not an unlimited graceful-drain promise.
Heartbeat completion is awaited before a successful worker drain.

SIGTERM/SIGINT mark API readiness stopping immediately; ordinary Nest close also
stops workers. A fresh process starts with clean local state and existing DB
lease recovery. No raw job snapshots or secrets in worker lifecycle logs.

## Health and resource limits

| Endpoint | Meaning | Budget |
|---|---|---|
| API /health/live | Event loop/process running, 503 once stopping | No DB |
| API /health/ready | Read-only SELECT 1, generic ready/not-ready, 503 on failure/stop | HTTP wait <=2 s, deduplicated underlying query |
| Web /health/live | Route handler/process live | No upstream |
| Web /health/ready | API readiness through internal origin | <=2.5 s |

No-store responses, no credentials, stack traces, writes or side-effect jobs.
Docker probe budgets 3 s inside a 4 s health timeout; interval 20 s, start grace
40 s, 3 failed probes. None proves R2/email/payment/complete rendering health.
The API startup needs its DB; DB unavailability can prevent initial bootstrap,
and later failures return readiness 503. Liveness is not dependency readiness.

Compose non-Swarm limits: API 3 GiB/2 CPU/256 PID, Web 1.5 GiB/1.5 CPU/128 PID,
migrator 768 MiB/0.5 CPU/128 PID, bootstrap 256 MiB/0.5 CPU/64 PID.
`memswap_limit == mem_limit` explicitly prohibits container swap use.
The host can retain its 4 GiB swap for host processes; this does not remove
container native-memory/OOM risk. API heap 1536 MiB, Web heap 768 MiB, leaving
room for buffers/native modules; heap is not total RSS.

API shm 512 MiB and /tmp 768 MiB are ceilings, not free memory outside its
cgroup. Browser flags may use /tmp rather than shm. Measure process tree PID,
memory.current/peak, OOM events and CPU before real traffic. Do not run all
one-shot jobs alongside peak API traffic; build memory is separate from these
runtime limits. Node/Sharp/Canvas parallelism and bulk ZIP buffering remain
future capacity concerns. No upload quantity or quality was reduced.

## Isolated local verification

Never use the real .env or a shared database/bucket. From this worktree:

```sh
npm ci --no-audit --no-fund
npm run prisma:generate --workspace @artboard/api
npm run build --workspace @artboard/api
node deployment/vps/test/unit.cjs
node deployment/vps/test/rendering.cjs
node deployment/vps/test/context-audit.cjs
node deployment/vps/test/verify-local.cjs
node deployment/vps/test/run-linux.cjs
```

Linux runner checks engine access first. It uses a random project/release tag,
the verified PG18.7 image, test credentials, freshly generated short-lived CA/
server certificates and an **internal** isolated network. It publishes no host
ports and blocks external application egress. Official image/npm/browser
downloads occur only during build. No real user data enters the fixture.

It records commands/exits/full logs in ignored results, checks native rendering,
all migrations, pg and Prisma TLS failures, both clients, admin idempotency,
SSR/BFF/health, numeric IDs, read-only FS, tmpfs, limits, stop/restart and real
sandbox launch. It cleans only its own project containers/networks/volumes in
finally, never runs prune. Its uniquely tagged images/build cache remain for
inspection; remove only exact task-owned tags after review if desired.

To repeat only runtime tests on these already built, task-owned fixture images,
use `node deployment/vps/test/run-linux.cjs --image-release=artboard-phase1-58873a4c48`.
It still creates a new empty DB/network/volumes and repeats migrations/TLS; it does
not connect to the previous fixture or skip failed tests. The final image record
can be reproduced with `node deployment/vps/test/inspect-images.cjs artboard-phase1-58873a4c48`.
Do not use those local test tags as production release identifiers.

Current measured gate: native/render/runtime/DB tests pass, but Chromium launch
under the current Docker host protections fails with `No usable sandbox!`. The
runner intentionally exits nonzero; this must not be reported as a full pass.
Keep the Generator worker disabled pending a separately reviewed sandbox solution.

To validate production Compose without reading real env files:

```sh
docker compose --env-file deployment/vps/test/compose.env.example -f deployment/vps/compose.production.yml config --no-env-resolution --quiet
```

Use the same command plus compose.smoke overlay and SMOKE_PROJECT for fixture
syntax. Do not publish interpolated secret-bearing `compose config` output.
No test listed here should be interpreted as executed unless the report records
its actual exit/result. Runtime image secret/history inspection and representative
load tests are separate checks.

## Future M8/M9/M10 procedure — documentation only

1. **M8**: fetch only the approved committed implementation, create
   `/srv/artboard/releases/<commit>` without altering TEST or the production
   branch implicitly, and record a release manifest. Build/pull exact commit
   images, verify their digests, runtime dependencies and asset manifest.
2. Put real root-only ENV/CA files outside Git. Fill public Compose interpolation
   settings; verify target identities, domains, R2/email choices and worker
   flags. `docker compose ... config --quiet` must pass without publishing secrets.
3. Confirm the existing external bridge; do not create a replacement network or
   PostgreSQL container. Verify host runtime directory ownership/mode.
4. **M9**: take and verify a pre-migration DB/config backup and known restore
   path. Run `--profile migration run --rm --no-deps migrator`; require exit 0.
   Verify 34 migration records/schema and both clients. Never auto-reset.
5. Run the protected-stdin admin bootstrap explicitly; verify login later through
   the application without logging the password. Do not run it on every restart.
6. **M10**: `up -d api`, internal API health; then `up -d web`, internal Web
   readiness, SSR/BFF/auth, sample PDF/QR/Generator checks. Keep expensive workers
   disabled until sandbox and recovery tests pass; enable them explicitly and
   restart API only after review.
7. Confirm no real mail/payment side effects during initial smoke. Neither
   integration is activated here. No public DNS/Nginx/SSL cutover before the
   separate launch/security/capacity gates.

## Rollback and remaining gates

| Failure | Action |
|---|---|
| Image build | Keep current release running; retain logs and previous image |
| Startup/health | Stop only failed candidate, inspect generic logs/TLS/permissions, restore previous compatible image/env |
| Migration | Halt rollout; no automatic down/reset/resolve; diagnose schema/ownership/extension and backup recovery |
| Admin bootstrap | Keep app private; fix explicit input/DB issue, rerun idempotently; no password reset |
| Functional regression | Previous verified image/release if schema remains backward compatible |
| Worker | Disable worker flags, drain, restart; inspect leases, preserve stored results and quotas |
| TLS | Fix CA/SAN/target, never disable validation |
| Renderer | Keep worker disabled, restore compatible image/assets; do not bypass sandbox |

Image rollback does not undo database changes. Check old API/schema compatibility.
If restore is necessary, restore into a separate reviewed target and account for
data written since the backup. Preserve existing images, release directories and
state; never automatically delete original R2 objects or immutable snapshots.

Still separate public-launch gates: actual domain/API routing/Nginx/SSL, payment
PROD approval, selected email provider and fixed admin recipients, dedicated R2
data/assets/backup plan, proxy/CSRF review, and parallel upload/render load tests.
Existing hardcoded legacy R2 aliases are preserved, not migrated by changing ENV.
Readiness is not a claim that these integrations or capacity limits are proven.

References: [Playwright Docker](https://playwright.dev/docs/docker),
[pg TLS](https://node-postgres.com/features/ssl),
[Prisma PostgreSQL](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql).
