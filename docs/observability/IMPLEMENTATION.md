# Application Logs MVP — local implementation

Branch: `feat/observability-analytics`. Worktree: `.data/observability-analytics`.
Base: `e37fa9c2ed434714bccc0376fd6da44ab000dd59`.

This is an isolated development change, not part of the frozen integration
release. Phase A was preserved in local checkpoint
`8656e8676b47658fcc0d67c0a8b996db4fa44136`; subsequent analytics/report work is
uncommitted. No merge, push, deployment, production database connection,
provider request, real ENV read or application image build was performed.
The five final Docker images and their receipts are not changed. Source changes
here require their own future build/review/acceptance; the old receipt cannot be
used to assert this branch's identity.

## Implemented

Additional email-routing/privacy acceptance corrections are described in
[EMAIL-SECURITY.md](EMAIL-SECURITY.md), with the updated runtime/TEST compatibility
contract in [ENVIRONMENT.md](ENVIRONMENT.md). Administrative destinations have no
hardcoded fallback; SDK failures and all legacy mail diagnostics are sanitized
with capture ON and OFF. The new fixed mail-operation metadata requires the
additive `20261220210000_email_diagnostics_allowlist` migration before DB capture.
Temporary-password, auth-key rotation and sensitive-link tracking risks remain
explicitly documented; no authentication or delivery-grant redesign is included.

- Fixed event catalog, metadata allowlist, safe error-code classification and
  bounded JSON output. No raw exception messages/stacks, request bodies, headers,
  query strings, email/phone, card fragments, filenames, object keys or URLs.
  Existing converted console sites still emit redacted messages with capture OFF.
- API-generated request UUID before guards/body parsing. The API never trusts a
  browser-supplied request ID. Final `finish`/`close` status is recorded; exception
  filter avoids a second HTTP error event. Auth guards attach verified actor IDs.
- Generator worker uses the existing job ID as durable correlation, with an
  independent ALS scope per attempt. No snapshot, operationKey, hash, lease,
  heartbeat sequencing, quota, renderer version or finalization policy changes.
- Generator attempts/failures/heartbeats/completion, QR outcomes, Portfolio final
  export and image failures, storage errors, auth login and email API results.
  A completed finalization remains completed if logging fails.
- Bounded error queue: 256 waiting records / 1 MiB serialized; one writer, up to
  25 records per flush, one-second scheduling, 30-second cooldown after failure.
  Failed batches and queued events are dropped with visible accounting; there
  is no unbounded retry. Up to 25 records can additionally be in the active batch.
  A 30-second-rate-limited stdout diagnostic reports DB/drop problems without
  feeding itself into the error queue. `written` counts processed batches' rows,
  not a certified unique business-success count.
- Real PostgreSQL statement/lock limits and Prisma transaction/acquisition
  limits. No detached `Promise.race` writer. Shutdown waits for business-worker
  drain, then closes the error queue before the primary Prisma disconnect.
  It flushes at most one remaining batch, drops the rest and does not claim
  crash durability. A pathological driver/connection stall still needs a native
  shutdown test; these settings do not prove a universal two-second wall-clock
  bound for every possible network failure.
- Additive `ApplicationError` and `AuditLog` models/migration, bounded JSON checks,
  indexes, TIMESTAMPTZ, and database rejection of audit UPDATE/DELETE/TRUNCATE.
  Both generated Prisma clients were regenerated locally.
- Transactional audit of log reads (including selected UTC range), submission
  reviews, revision requests and opportunity updates. A failed audit aborts the
  corresponding operation/read when DB observability is enabled. This differs
  deliberately from best-effort operational logging. It does not instrument every
  admin mutation yet. No billing/AllSecure implementation changes.
- Optional hourly retention deletes at most 1,000 error records older than 30
  days. It never deletes audit or business records. This is bounded cleanup, not
  a guarantee of immediate deletion at the 30-day boundary under sustained load.
- Private admin list/summary/detail endpoints with explicit reader capability,
  UUID/date/enum validation, maximum 31-day range, keyset pagination and a
  per-process 30-reads/minute limit. Timestamp cursors preserve PG microseconds.
- `/admin/application-logs` in the existing admin workspace: filters, older-page
  navigation, safe detail view, Crna Gora time display, mobile CSS, and distinct
  denied/unavailable/empty states. No raw export/delete/log-stream feature.
- Web/BFF safe diagnostics in shared `apiFetch` and Generator/QR proxy handlers;
  validated API request IDs reach proxy responses/ApiError. Real cookie-clearing
  logout actions record `cookie_cleared`, not JWT revocation. BFF events remain
  server stdout events, not remotely ingested rows in ApplicationError.

## Not implemented / not claimed

This section records the original Logs MVP boundary. The later analytics MVP,
updated tests and remaining limits are documented in ANALYTICS.md and
RELEASE-READINESS.md; those reports supersede the original analytics exclusion.

User/Feature Analytics, DAU/WAU/MAU, visitor tracking, client error ingestion,
Resend delivery/bounce webhooks, payment/billing telemetry, reliable activity
outbox, a distributed rate limiter, full Nginx-to-worker tracing and every Web
fetch path remain later phases. Admin success counters are not reconstructed
from log-row counts. No new dependency or always-on service is introduced.

Renderer package contents, dimensions, fonts and source images are unchanged.
No real PostgreSQL/R2/Resend/AllSecure operation is exercised. This branch's
local tests are not native VPS release acceptance or a current CVE scan.

## Configuration and local activation boundary

All variables are optional **runtime** variables; no `NEXT_PUBLIC_*` observability
secret or build input is introduced. No real ENV file was created or changed.

| Variable | Default | Meaning |
|---|---|---|
| `OBSERVABILITY_ENABLED` | `false` | API capture/HTTP events and Web server diagnostics |
| `OBSERVABILITY_DB_ENABLED` | `false` | Error queue and transactional audit; requires ENABLED |
| `OBSERVABILITY_AUDIT_ENABLED` | `false` | Independent transactional audit; restricted non-owner DB role required |
| `OBSERVABILITY_ADMIN_ENABLED` | `false` | Protected read endpoints; requires DB_ENABLED and AUDIT_ENABLED |
| `OBSERVABILITY_READER_ADMIN_IDS` | empty / deny | Exact comma-separated existing admin UUIDs, no whitespace or email addresses |
| `OBSERVABILITY_RETENTION_ENABLED` | `false` | Bounded error retention job; requires DB_ENABLED |
| `APP_RELEASE_SHA` | `unknown` | Optional full lowercase 40-character source SHA |

Enable the flags only against a separately prepared, disposable application TEST
database after applying the new migration. Existing TEST defaults work without
these tables. An enabled reader without migrated/accessible tables gets 503,
never an empty successful history. All admins must authenticate as before; being
an admin alone does not grant log access. The navigation item can be visible to
admins who lack the capability, but its page/API remains denied.

An activation example (values only, **not a command run by this task**):

```dotenv
OBSERVABILITY_ENABLED=true
OBSERVABILITY_DB_ENABLED=true
OBSERVABILITY_AUDIT_ENABLED=true
OBSERVABILITY_ADMIN_ENABLED=true
OBSERVABILITY_READER_ADMIN_IDS=<APPROVED_DISPOSABLE_TEST_ADMIN_UUID>
OBSERVABILITY_RETENTION_ENABLED=true
```

Restart the isolated API/Web processes after configuring those variables. Open
`/admin/application-logs` on that isolated Web server. The running main/integration
application will not acquire this feature automatically.

See HARDENING.md and ROLE-SEPARATION.md for the updated startup guard, fixed purge
function and outstanding production ownership/tooling gate. The original evidence
below predates the hardening checkpoint and does not certify production readiness.

For any future production application, the table owner/migrator must be separate
from the application role. Explicitly review grants: ApplicationError needs
SELECT/INSERT (DELETE only for the approved retention executor), AuditLog needs
SELECT/INSERT, never application UPDATE/DELETE/TRUNCATE. The migration revokes
those three privileges from `artboard_app` when that role already exists, even
when broad default privileges were configured. Other role names require explicit
review. The migration's trigger
is an additional guard, not a superuser/owner security boundary. This task does
not apply production grants or change the existing deployment profiles/TLS rules.

## Verification commands (PowerShell, isolated worktree only)

No dotenv command is used. The tests install synthetic configuration in memory.
Do not substitute a real DATABASE_URL or load the main worktree's ENV.

```powershell
Set-Location 'C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\observability-analytics'
if ((git branch --show-current) -ne 'feat/observability-analytics') { throw 'Wrong branch' }
node apps/api/test/observability.test.cjs
if ($LASTEXITCODE) { throw 'API/queue/auth/privacy regression failed' }
node apps/api/test/observability.web.test.cjs
if ($LASTEXITCODE) { throw 'Admin SSR/Web diagnostic regression failed' }
node apps/api/test/observability.postgres.cjs
if ($LASTEXITCODE) { throw 'Disposable PostgreSQL regression failed' }
npm run build --workspace @artboard/api
if ($LASTEXITCODE) { throw 'API typecheck failed' }
node node_modules/typescript/bin/tsc --noEmit --incremental false -p apps/web/tsconfig.json
if ($LASTEXITCODE) { throw 'Web typecheck failed' }
node apps/api/test/observability.rendering.cjs
if ($LASTEXITCODE) { throw 'QR/Guest renderer regression failed' }
```

The PostgreSQL test requires an already installed `postgres:18-alpine` image.
It refuses a pull, uses a unique ownership label, network none, UID/GID 70:70,
cap-drop ALL, NNP, read-only root, bounded tmpfs/memory/PIDs and no published port.
It removes only its own exact container ID after checking ownership. It never
deletes/prunes images or touches another network, volume or database.

Additional existing regressions run locally: `deployment/vps/test/unit.cjs`,
`promotion-svg-all`, `promotion-native-only`, `promotion-svg-feedback`,
`promotion-shop-crop`, `promotion-crop`, `portfolio-collection-continuation`,
`portfolio-paged-preview` under `apps/api/test` (suffix `.test.cjs`).

## Evidence and limits

- API build and Web typecheck pass; both Prisma clients generate successfully.
- New API suite: 21 tests pass (HTTP guards, spoofed IDs, final status, abort,
  safe catalog, hostile Error getters, ALS isolation, backpressure, queue/cooldown,
  audit context, telemetry failure after fenced READY, mocked email semantics).
- New Web suite: 4 SSR/helper tests pass, including HTML escaping and state/range
  handling. No interactive browser/mobile visual inspection is claimed.
- Real disposable PG18 migration/constraints/grants/rollback/retention test passes.
  Existing fixture business data survives. These are SQL tests; a real full-app
  Prisma queue/read outage test and backup/restore exercise remain separate.
- Existing lifecycle/TLS/profile suite: 21 pass, 1 Linux signal test skipped on
  Windows. No change to its assertion or native acceptance instructions.
- Existing native Generator regression: 7 all-variant tests pass; another 9
  native-only, 5 feedback, 4 Shop crop, 7 crop tests pass. PDF collection
  continuation 3 pass; paged-preview 7 pass. No renderer package is edited.
- Independent local rendering smoke: 12 QR cards, both QR formats decoded, Guest
  snapshot unchanged, Guest PDF/live preview pass, zero external fetches/writes.
- The *production-image* `deployment/vps/test/rendering.cjs` was also attempted
  locally and fails its browser-package-absence assertion because the monorepo
  intentionally installs Web development Playwright dependencies. The assertion
  is kept intact; this is not reported as a production image pass. The independent
  local smoke above tests application rendering, not production package absence.
- RSS/CPU/WAL/restore cost and OFF/ON p95 under concurrent native rendering are
  not certified by these functional tests. Benchmark them before release. Queue
  limits are verified, but no claim of <5% overhead is made.

Generated outputs/test logs remain ignored local artifacts, never source files.
Before enabling this feature in any shared environment, review migration grants,
full-app DB behavior, real reader UUIDs, retention/backups, load, and Web visual
behavior there. Native acceptance of the frozen integration release continues
independently and has priority if it finds an application bug.

## Rollback

Disable ADMIN, RETENTION and DB flags, then ENABLED, and restart only the future
authorized isolated service. Converted legacy log sites remain safely redacted.
No DROP, audit deletion, business rollback or production image replacement is
needed. The previous application can run with the additive tables left present.
Changing privileges or deleting retained evidence requires separate review.
