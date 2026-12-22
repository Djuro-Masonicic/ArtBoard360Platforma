# Phase 1 ENV matrix

Only names, defaults and placeholders are documented. No real TEST or PROD
credentials were copied. `api.env.example`, `web.env.example`,
`migrator.env.example`, `bootstrap.env.example` and `compose.env.example` are
separate contracts, not interchangeable environment dumps.

Unless a row says **build**, API/Web/CLI values are **runtime**: changing them
requires recreating the affected container, not rebuilding its image. Public
`NEXT_PUBLIC_*` values require a **Web rebuild**. Compose limits, mounts and ports
require container recreation. Restart alone does not import a changed env_file.

Status notation: **R** required; **O** optional; **V** explicitly required only in
the new VPS profile; **S** secret; **P** public/non-secret. An acknowledged resource
name is not independent proof of resource ownership: verify target identity before
M9. Do not print an expanded production `docker compose config` into shared logs.

## Profile, database and workers

| Variable | Consumer / status | Default without VPS | VPS rule and missing/invalid behaviour |
|---|---|---|---|
| `NODE_ENV` | API, Web, CLIs / R,P | development in API | Compose forces production; VPS policy requires it; Web secure cookies follow this value |
| `APP_ENV` | API, migration/bootstrap / V,P | existing environment resolver | Explicit production required; sandbox payments remain disabled by existing business policy |
| `ARTBOARD_DEPLOYMENT_PROFILE` | API, Web, migration/bootstrap / V,P | unset: legacy operation | Exactly `vps`; **every other explicit value fails**, including empty, padded and differently cased strings. One shared parser; no new required variable on Railway/Vercel |
| `VPS_RESOURCE_ACKNOWLEDGEMENT` | API, migration/bootstrap / V,P | unset, ignored | Exactly `dedicated-production-resources`; fail before startup/CLI when missing |
| `DATABASE_URL` | API / R,S | no API fallback | Raw PostgreSQL URL, user artboard_app, DB artboard, explicit approved host, port 5432. No query parameters or fragments, including credentials/port/options overrides. Missing or target mismatch fails |
| `DIRECT_URL` | migrator / V,S; API legacy optional | API falls back to DATABASE_URL | Migrator requires it explicitly, username artboard_migrator; same approved target/CA; native engine URL is constructed internally. Not needed in Web or API production env |
| `BOOTSTRAP_DATABASE_URL` | bootstrap / V,S | unset | Required raw URL, username artboard_bootstrap, same exact host/port/database/CA; never falls back to runtime or migrator credentials |
| `VPS_DATABASE_HOST` | API, migration/bootstrap / V,P | ignored | Host must match raw URL. Production template is 172.29.10.1. Disposable tests explicitly use postgres |
| `PG_TLS_CA_FILE` | API, migration/bootstrap / V,P | ignored | Absolute readable PEM CA mount, `/run/artboard-certs/postgresql-ca.crt`; invalid/missing CA fails; never a private key |
| `ADMIN_AUTO_SEED` | API / V,P | true outside business production; false in business production | Explicit false required; production true forbidden. Startup must not create an administrator |
| `PROMOTION_WORKER_ENABLED` | API / V,P | true | Explicit true/false required; example false. False prevents queue claiming/polling, does not remove HTTP endpoints |
| `PORTFOLIO_RECOVERY_WORKER_ENABLED` | API / V,P | true | Explicit true/false required; example false. False prevents periodic reservation recovery |
| `UPLOAD_RECOVERY_WORKER_ENABLED` | API / O,P; exact VPS only | false/unset | R3 private staging collector/publication outbox; explicit true/false, malformed rejected; false initially, separate activation approval. No TEST requirement. |
| `WORKER_SHUTDOWN_TIMEOUT_MS` | API / O,P | 30000 | VPS integer 1..60000; legacy maximum 120000 preserved. Invalid fails. VPS leaves at least 15s before Compose 75s stop allowance; review other shutdown hooks too |
| `PORT` / `API_PORT` | API / O,P | first configured, then 4000 | Compose sets PORT=4000; numeric parser rejects NaN, existing parser otherwise unchanged |
| `NODE_OPTIONS` | API/Web runtime / O,P | inherited Node default | Compose heap caps 1536/768 MiB. Heap is only part of RSS; no guarantee against native-memory OOM |

`verifiedDatabaseConfig` uses pg `rejectUnauthorized:true` and explicit identity
checking against the URL hostname/IP. Migration config separately translates the
validated raw URL to native Prisma `sslmode=require`, `sslaccept=strict` and
`sslcert=<CA file>`. No raw URL parameters may silently replace the pg SSL object.
Do not introduce `NODE_TLS_REJECT_UNAUTHORIZED=0`, weak SSL modes or system-wide
certificate exceptions.

## Authentication, origins and storage

| Variable | Consumer / status | Existing default | VPS expectation / validation |
|---|---|---|---|
| `ADMIN_AUTH_SECRET` | API / R,S in production | development-only fallback | Distinct >=32-character non-placeholder secret; VPS rejects known development/placeholder wording; production missing fails |
| `ADMIN_AUTH_TOKEN_TTL_HOURS` | API / O,P | 12 | Existing numeric parsing; independent of fixed Web cookie TTL, which this phase does not change |
| `ADMIN_SEED_EMAIL` | legacy API / O,P | admin@artboard.local outside business production | Forbidden in VPS API; no production fallback; use bootstrap inputs instead |
| `ADMIN_SEED_PASSWORD` | legacy API / O,S | existing development fallback only | Forbidden in VPS API; no production fallback; never use for bootstrap |
| `ADMIN_SEED_NAME` | legacy API / O,P | ArtBoard Admin | Unused when automatic seed is disabled; avoid copying legacy seed configuration |
| `WEB_ORIGIN` | API / V,P | localhost:3000 | Explicit comma-separated HTTPS origins, no credentials/localhost. Existing CORS is retained; not authentication or a new proxy/CSRF policy |
| `SITE_BASE_URL` | API/Web runtime and Web build / V,P | API localhost:3000 | Explicit HTTPS URL; public origin build validator requires origin-only. Set final site origin, not `/artboard` as a basePath |
| `R2_ACCOUNT_ID` | API / R,P | none | Required by existing env parser; dedicated production account/bucket ownership must be independently confirmed |
| `R2_ACCESS_KEY_ID` | API / R,S | none | Dedicated limited production credential, never in Web/build arguments |
| `R2_SECRET_ACCESS_KEY` | API / R,S | none | Dedicated credential, never print; missing fails |
| `R2_BUCKET_NAME` | API / R,P | none | Dedicated public upload bucket; cannot equal private bucket; known current TEST names rejected |
| `R2_PRIVATE_PDF_BUCKET_NAME` | API / V,P | legacy optional | Required and distinct for VPS. Missing fails even though HTTP health does not contact R2 |
| `R2_PUBLIC_URL` | API / R,P | none | Required; correct approved production media endpoint is an operator gate. Existing hardcoded legacy aliases are unchanged |
| `ARTIST_COLLECTIONS_ENABLED` | API / O,P | true unless explicit false | Example true; existing semantics preserved |
| `PORTFOLIO_COLLECTIONS_ENABLED` | API / O,P | true unless explicit false | Example true; existing semantics preserved |
| `MAX_UPLOAD_FILE_SIZE_BYTES` / `MAX_IMAGE_FILE_SIZE_BYTES` | API / O,P | first configured, then 10485760 | Existing numeric parser; this phase does not lower image counts, quality or limits; R2 adds VPS multipart admission/budgets; see the upload operational contract below |
| `MAX_SIGNED_UPLOAD_EXPIRY_SECONDS` | API / O,P | 900 | Existing numeric parser; no storage policy change |
| `ARTISTS_CSV_PATH` / `TESTIMONIALS_CSV_PATH` / `FAQS_CSV_PATH` | existing import commands / O,P | unset | Not needed by normal production startup. Do not invoke imports or mount personal CSV data automatically |

## Email and payments: existing behaviour, not activation

| Variable | Consumer / status | Behaviour / production action |
|---|---|---|
| `RESEND_API_KEY` | API / O,S | Missing retains existing no-send path. Resend is the intended provider; real key/activation remain outside this local preparation; unset in initial template |
| `RESEND_FROM_EMAIL` | API / O,P | Common sender fallback. Explicit approved sender required before real sending; see PRODUCTION-OPERATOR.md |
| `RESEND_NOTIFICATIONS_FROM_EMAIL` | API / O,P | Existing purpose-specific sender override; falls back through existing mail service |
| `RESEND_PAYMENTS_FROM_EMAIL` | API / O,P | Existing payment sender override; not used to enable billing |
| `RESEND_ACCOUNTS_FROM_EMAIL` | API / O,P | Existing account sender override |
| `ADMIN_NOTIFICATION_EMAIL` | API / O,personal data | Exclusive validated CSV administrative/contact recipients; no hardcoded fallback; required on attempted admin notification |
| `EMAIL_TEST_RECIPIENT` | legacy API / O,personal data | Nonempty value forbidden on VPS; never copy TEST redirect |
| `PAYMENT_TEST_COPY_EMAIL` | legacy API / O,personal data | Nonempty value forbidden on VPS; never copy TEST payment recipient |
| `ALLSECURE_SANDBOX_ENABLED` | API / O,P | False for LIVE; explicit VPS sandbox exception documented in ALLSECURE-VPS-SANDBOX.md |
| `PREMIUM_RECURRING_ENABLED` | API / O,P | Exact true enables Premium in approved LIVE mode; initial template false; independent new-charge gate still applies |
| `BILLING_WORKER_ENABLED` | API/billing CLI / O,P | Initial false; explicit LIVE or approved VPS sandbox supports the designated billing CLI; no schedule installed |
| `PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED` | legacy billing / O,P | False unless true; VPS true rejected |
| `PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE` | legacy billing / O,P | False unless true; VPS true rejected |
| `MOCK_PAYMENTS_ENABLED` | legacy API / O,P | Retired; parser always false; do not rely on it to simulate production payments |
| `ALLSECURE_API_USERNAME` / `ALLSECURE_API_PASSWORD` | API / R for LIVE,S | LIVE merchant credentials, server runtime only |
| `ALLSECURE_API_KEY` / `ALLSECURE_SHARED_SECRET` | API / R for LIVE,S | LIVE gateway key and signing secret, never Web/build ENV |
| `ALLSECURE_API_ORIGIN` / `ALLSECURE_CALLBACK_URL` | API / R for LIVE,P | Exact LIVE origin https://asxgw.com and same-site public HTTPS webhook; see ALLSECURE-VPS-LIVE.md |
| `ALLSECURE_LIVE_ENABLED` | API / O,P | Exact true opts into LIVE only on explicit production VPS; default false |
| `ALLSECURE_VPS_LIVE_ACKNOWLEDGEMENT` | API / R for LIVE,P | Exact live-real-charges; remove sandbox acknowledgement |
| `ALLSECURE_PAYMENTS_ENABLED` | API / O,P | LIVE default false; true enables new charges/renewals; false preserves STATUS, callbacks, receipts and Deregister |

This phase never sends an email or creates a payment. A successful readiness check
means HTTP + database readiness, not deliverability, payment readiness or R2 health.
Administrative recipients come exclusively from validated ADMIN_NOTIFICATION_EMAIL;
there is no hardcoded recipient fallback in this candidate. Real deliverability
and provider activation remain separate gates.

## Web build/runtime and Compose inputs

| Variable | Consumer / status | Default / validation / change action |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Web **build**, browser / R,P | Derived from PUBLIC_API_ORIGIN. HTTPS origin-only, no credentials/path/query/hash. Rebuild to change; never http://api:4000 |
| `NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY` | Web **build**, browser / O,P | Empty accepted for disabled payments. Only provider-designated public key; rebuild to change |
| `ARTBOARD_BUILD_PROFILE` | Web **build** / P | Build harness sets vps to use current monorepo tracing root; unset on existing Vercel build |
| `INTERNAL_API_BASE_URL` | Web runtime / R,P | Compose http://api:4000; server-only; Web health uses this too |
| `API_BASE_URL` | Web runtime / O,P | Legacy server fallback after INTERNAL_API_BASE_URL; then publicEnv fallback; not necessary in new Compose |
| `NEXT_TELEMETRY_DISABLED` | build/Web runtime / O,P | New image/Compose sets 1 |
| `HOME` | image runtime / P | API /tmp/artboard-api, Web /tmp/artboard-web, migrator /tmp/artboard-migrator; writable tmpfs, no host home |
| `ARTBOARD_RELEASE` | Compose interpolation / R,P | Required immutable reviewed release identifier; no default. Image identity and source fingerprint must match its build receipt; a local commit does not authorize deployment |
| `ARTBOARD_CONFIG_DIR` | Compose interpolation / O,P | /etc/artboard/application. Files read by invoking Compose process, not made world-readable |
| `PUBLIC_API_ORIGIN` | Compose -> Web build / R,P | No default; missing fails Compose; HTTPS origin check in build |
| `PUBLIC_SITE_ORIGIN` | Compose -> Web build / R,P | No default; approved target https://artstudio360.me, origin only |
| `PUBLIC_ALLSECURE_INTEGRATION_KEY` | Compose -> Web build / O,P | Empty default; never private API credentials |
| `SMOKE_PROJECT` | isolated test overlay only / R,P | Unique `artboard-phase1-*` chosen by runner; not production ENV |
| `COMPOSE_PARALLEL_LIMIT` | test orchestrator / O,P | Runner sets 1; BuildKit can still execute independent build stages concurrently |

Web build explicitly rejects secret `DATABASE_URL`, `DIRECT_URL`, R2 secret,
Resend key and AllSecure password/secret in its environment. Its source allowlist
includes only required shared pure API helpers/configuration. No real upstream
API is used at build time: a localhost synthetic server exists only for the build.

## One-shot admin bootstrap

| Variable | Status | Rule |
|---|---|---|
| `ADMIN_BOOTSTRAP_CONFIRM` | V,P | Exactly create-initial-admin; no implicit bootstrapping |
| `ADMIN_BOOTSTRAP_EMAIL` | R,personal data | Valid email, normalized lowercase, <=254 characters |
| `ADMIN_BOOTSTRAP_NAME` | R,personal data | Trimmed 1..100 characters |
| `ADMIN_BOOTSTRAP_PASSWORD_FILE` | O,secret path | Alternative to stdin; readable regular file <=1024 bytes, Unix permissions no group/other access. Do not also pass --password-stdin |

Password is 12..256 characters, read from protected file or bounded non-TTY stdin
(1024 bytes, 15-second EOF deadline). POSIX file input rejects symlinks, group/other
access and non-regular files; reads are bounded through the checked descriptor.
No password ENV, CLI value argument, default or log. Compose command uses stdin.
Existing admin returns already-exists without resetting its password; existing
artist email is refused. CLI uses only database + existing password hashing helper,
not AppModule, R2, mail, payment or workers. Exit 0 on created/already-exists; 1 on
invalid input, permissions or DB error, with a generic safe message. Migration CLI
uses exit 2 for configuration failure and nonzero for failed migration.

`BILLING_CHECK_ONLY` is an optional legacy billing-CLI switch (exact `true` means
check-only). It is not a production schedule/worker enable flag. No production
billing CLI or scheduler invocation is authorized in this phase.

All VPS application DB adapters, including the three CSV import commands, use
`databasePoolConfig`. The legacy `apps/api/prisma.config.ts` rejects VPS and
invalid explicit profiles; use the dedicated migrator config instead. Demo seeding
is explicitly forbidden on VPS. Standalone TEST maintenance/billing/gift-export
tools retain their existing TEST-host guards and are not production entrypoints.

## Ownership and lifecycle

- Secret directories root-owned 0700; env/password files 0600. A separately reviewed
  controlled deploy group/0640 is possible if Compose is not run through the approved
  root context. Do not add users to docker group or chmod secrets to 0777.
- Public CA root-owned 0644 inside a protected parent, bind mounted read-only and
  readable by API/migrator UID 999. No server private key enters an app container.
- `/var/lib/artboard/api` belongs to 999:987, `/var/lib/artboard/web` to 997:986,
  each 0700. API temporary rendering data uses tmpfs; Web mount is only `.next/cache`.
- Real secret rotation is external to Git; recreate affected containers. Session
  secret rotation invalidates relevant signatures and requires a separate user plan.
- Templates deliberately fail with unchanged placeholders; copying an example is
  not permission to connect to production. No active TEST URLs/tokens are supplied.

## Browser-free production contract (current)

There is no production browser installation, browser selector or HTML fallback.
`CHROMIUM_SANDBOX_ENABLED`, `PLAYWRIGHT_BROWSERS_PATH` and
`PROMOTION_CHROME_EXECUTABLE` are **retired names**, not application inputs. Remove
them from new VPS configuration; they are mentioned only to identify obsolete
instructions. Native rendering has no new renderer-enable ENV flag. Development
Playwright tests use an operator-installed browser outside the final images.

Public targets for this release are `https://artstudio360.me`, public media
`https://media.artstudio360.me`, buckets `artboard-prod-public` and
`artboard-prod-private`. `SITE_BASE_URL` is origin-only; QR destinations include
`/artboard/umjetnik/<slug>`. Do not add `/artboard` to the base URL or duplicate it.
`PUBLIC_API_ORIGIN=https://artstudio360.me` uses the existing host reverse proxy;
the Web server uses `INTERNAL_API_BASE_URL=http://api:4000` on `artboard-prod`.
No additional public API hostname is required by this contract.

All optional parsing behavior above is the existing application behavior, not a
promise that arbitrary numeric values are safe. Leave upload size/expiry/token
TTL at the listed defaults initially. No browser/font/quality ENV tuning is
required. API/Web/migrator/bootstrap have no provider build secrets. R2 credentials
belong only in runtime API config; migrator/bootstrap receive DB access only.
Resend credentials remain absent initially, with **all** recipient redirects
absent. Payments, billing and the two background workers remain explicitly off.
There is no automatic seed/import or production data initialization on API start.

## Candidate additions

See [observability ENVIRONMENT](../../docs/observability/ENVIRONMENT.md) for all optional runtime flags, independent reader IDs/ingest secret, activation and mail changes. Role transition is proposed in [ROLE-SEPARATION](../../docs/observability/ROLE-SEPARATION.md). No production activation or frozen-receipt reuse.

## N3.7.R2 upload operational contract

R2 release `artboard-phase1-f6fba2c9e3` is locally built, **NO-GO for unrestricted
public launch**. Read the complete [upload review](../../docs/observability/UPLOAD-REVIEW.md)
and [launch decision](../../docs/observability/UPLOAD-LAUNCH-DECISION.md) before any
provider/native test. No deployed TEST configuration was changed.

- Compose now derives `ARTBOARD_DEPLOYMENT_PROFILE=vps` for **Web** as well as API.
  It is a runtime non-secret, parsed by the shared canonical parser. Do not add a
  new required TEST variable: unset retains original Railway/Vercel behavior;
  empty/padded/unknown explicit values fail closed. New Web helper is bundled
  with only the exact pure profile parser allowed into its build context.
- One admitted multipart request per API Node process, shared across all multipart
  endpoints; one body-processing request per Web Node process across route bundles.
  Excess receives503/Retry-After:2 before buffering. This is not an edge/global
  rate limiter, distributed semaphore or multi-process capacity proof.
- Existing10MiB default original file limit remains; full28-file submission
  envelope327,647,232 bytes includes32MiB text allowance and framing. Editor keeps
  64x1MiB/128,000-byte field/65parts; Guest33x1MiB and existing35MiB Web envelope.
  Set ingress budgets for actual routes rather than silently shrinking valid
  requests. Raised MAX_UPLOAD_FILE_SIZE_BYTES values need reviewed corresponding
  Web/edge envelopes; only listed defaults were qualified.
- API multipart parsing deadline120s; Web body/action deadline120s. No new ENV
  tuning switch. A full280MiB request needs roughly2.34MiB/s just for transfer
  inside120s, excluding overhead. Slow-client qualification is outstanding;
  disclose/approve operational timeout before public launch.
- Existing two source Put attempts now each use20s abort signals. Worst-case
  batch duration depends on preceding uploads; this is not a global atomic batch
  deadline or evidence from a real provider timeout.
- Source signature/size checks do not re-encode originals, impose new global
  pixel ceilings or guarantee a complete valid image/PDF. Source PDF attachment
  metadata does not provide private delivery. Compatibility signed PUT and
  reference-safe orphan cleanup remain open decisions, not new enabled controls.
- Keep `PROMOTION_WORKER_ENABLED=false`,
  `PORTFOLIO_RECOVERY_WORKER_ENABLED=false`, `BILLING_WORKER_ENABLED=false` and
  payment/provider activation OFF initially. Synthetic overlapping PNG test does
  not authorize public mixed workloads or production queue activation.
- No R2 bucket/object, secret, TLS/profile policy, UID/GID, capability, AppArmor,
  seccomp or existing image was changed by this qualification. CPU/memory/PID/tmpfs
  limits remain in the reviewed Compose contract; native-host acceptance is open.

## N3.7.R3 superseding upload delta

The R2 signature-only/public-original/signed-upload notes above are historical.
For NEW VPS uploads R3 now has private staging, full native image decoding/PDF
structure validation, owner-authenticated signed-upload completion, a separate
immutable private seal, admin-only original-PDF delivery and a durable fenced
cleanup/publication journal. Original limits/bytes/output quality are unchanged.
Validation is not antivirus/CDR; encrypted PDF operators remain opaque and the
same-UID child is not an OS sandbox. Historical public PDF keys need separately
authorized inventory/migration/deletion/CDN invalidation or evidence of absence.

Existing `R2_PRIVATE_PDF_BUCKET_NAME=artboard-prod-private` is reused; no bucket
or new mandatory credential. `UPLOAD_RECOVERY_WORKER_ENABLED=false` is the sole
new optional API flag; a ManagedWorker tick is30s only after explicit activation.
Default production workers remain false. Caller must operate/monitor cleanup and
publication recovery before opening public uploads; no provider was accessed.

Exactly one additive migration20261220170000_upload_quarantine and strict explicit
grants additions. Initial roles.sql must not be rerun on transitioned R1. R1 SQL
read compatibility does not make its missing private-original reader compatible.
See [R3 production/routing/Resend contract](N37-R3-PRODUCTION-CONTRACT.md),
[R3 upload decision](../../docs/observability/UPLOAD-LAUNCH-DECISION.md) and the
identity-bound native acceptance runbook. Local qualification permits preparation
of a verified transfer artifact; no deployment, migration, worker activation or
public-launch approval follows from it. Native/provider/ingress/security gates
remain. Shared Railway/Vercel TEST settings were not accessed or changed.
