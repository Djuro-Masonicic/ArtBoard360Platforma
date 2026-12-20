> Native-only update: see [GENERATOR-NATIVE-ONLY.md](GENERATOR-NATIVE-ONLY.md).
> The current reviewed images remove the production browser renderer. The exact
> release image identities, fingerprint, local tests and residual CVEs are in
> [RELEASE-ACCEPTANCE.md](RELEASE-ACCEPTANCE.md) and
> [SECURITY-REVIEW.md](SECURITY-REVIEW.md). Earlier Phase 1 Chromium reports are
> historical. Native Netcup acceptance is still required; no worker activation
> or deployment is implied.

# Integrated VPS operator handoff

Local preparation, not deployment approval. Use this handoff with ENVIRONMENT.md
(the complete variable/default/secret matrix), POSTGRES-TLS-HANDOFF.md and
NATIVE-GENERATOR-ACCEPTANCE.md. Earlier Phase 1 reports describe historical
evidence; INTEGRATION-REVIEW.md records the corrected integrated source.

No command in this document has been executed on the VPS. Keep the existing
public HTTPS maintenance response **503** throughout initial deployment. Do not
change Nginx, DNS, UFW, PostgreSQL, backups or production security policies here.

## Configuration inventory

All five real files below live outside Git in `/etc/artboard/application`,
root:root, mode 0600, parent 0700. Example files contain placeholders only.
Never copy a root development `.env` or a TEST private file. Do not print expanded
Compose configuration, URLs with passwords, provider responses or environment
dumps to evidence. The CA certificate is public trust material, not a secret.

| File | Required contents | Optional contents / initial settings |
|---|---|---|
| compose.env | `ARTBOARD_RELEASE=<approved immutable release>`, `ARTBOARD_CONFIG_DIR=/etc/artboard/application`, `PUBLIC_API_ORIGIN=https://artstudio360.me`, `PUBLIC_SITE_ORIGIN=https://artstudio360.me` | `PUBLIC_ALLSECURE_INTEGRATION_KEY=` (public key only; empty while payments disabled) |
| api.env | NODE_ENV/APP_ENV production; ARTBOARD_DEPLOYMENT_PROFILE **vps**; VPS_RESOURCE_ACKNOWLEDGEMENT dedicated-production-resources; VPS_DATABASE_HOST 172.29.10.1; DATABASE_URL raw approved URL; PG_TLS_CA_FILE mounted CA; strong distinct ADMIN_AUTH_SECRET; ADMIN_AUTO_SEED false; both managed worker flags false; WEB_ORIGIN and SITE_BASE_URL; five R2 public-storage variables plus private PDF bucket | All optional API variables and defaults are enumerated in ENVIRONMENT.md. PORT is forced 4000. WORKER_SHUTDOWN_TIMEOUT_MS 30000. Both collection feature flags true. All billing/sandbox flags false. No mail key or recipient redirects initially |
| web.env | NODE_ENV production; INTERNAL_API_BASE_URL http://api:4000; SITE_BASE_URL https://artstudio360.me | NEXT_TELEMETRY_DISABLED 1; do not set API_BASE_URL fallback or any provider/DB secret |
| migrator.env | NODE_ENV/APP_ENV production; ARTBOARD_DEPLOYMENT_PROFILE vps; VPS_RESOURCE_ACKNOWLEDGEMENT dedicated-production-resources; VPS_DATABASE_HOST 172.29.10.1; **DIRECT_URL** raw approved URL; PG_TLS_CA_FILE | Dedicated artboard_migrator URL; file is never reused for bootstrap. No R2, mail, payments or application session secret needed |
| bootstrap.env | Self-contained NODE_ENV/APP_ENV production, canonical vps, resource acknowledgement, VPS_DATABASE_HOST, PG_TLS_CA_FILE, BOOTSTRAP_DATABASE_URL with artboard_bootstrap; ADMIN_BOOTSTRAP_CONFIRM create-initial-admin; ADMIN_BOOTSTRAP_EMAIL `<approved-admin-email>`; ADMIN_BOOTSTRAP_NAME `<approved-admin-name>` | Password is **not ENV**: protected stdin file, 12..256 characters, <=1024 input bytes, EOF within 15 seconds. Optional ADMIN_BOOTSTRAP_PASSWORD_FILE is alternative standalone CLI input; never combine with stdin |

`DATABASE_URL` / `DIRECT_URL` / `BOOTSTRAP_DATABASE_URL` contain separate secrets. Runtime URL shape:
`postgresql://artboard_app:<percent-encoded-password>@172.29.10.1:5432/artboard`.
No query, fragment, TLS switch, host/role/port override or public Railway address.
Migrator uses artboard_migrator; bootstrap uses artboard_bootstrap. Review ROLE-SEPARATION.md and the proposed roles.sql/grants.sql before adopting this candidate; do not execute automatically. Runtime must be a restricted nonowner.

CA host file: `/etc/artboard/application/tls/postgresql-ca.crt`, root:root 0644,
protected parent. Mount read-only to `/run/artboard-certs/postgresql-ca.crt` in
API/migrator/bootstrap. It must be a valid PEM chain for the actual host server;
the server certificate SAN must contain **IP:172.29.10.1**, not merely a DNS CN.
Both Prisma adapters verify trust and identity with `rejectUnauthorized:true`.
Native Prisma migration URL is constructed as `sslmode=require`,
`sslaccept=strict`, `sslcert=<mounted CA>` after the same target/CA validation.
The disposable suite verifies actual rejection of wrong trust/identity and
plaintext. Do not set NODE_TLS_REJECT_UNAUTHORIZED or relax host pg_hba rules.

Exact R2 variables (runtime, API only):

| Variable | Production target / classification |
|---|---|
| R2_ACCOUNT_ID | `<production-account-id>`; resource identifier |
| R2_ACCESS_KEY_ID | `<production-access-key>`; secret |
| R2_SECRET_ACCESS_KEY | `<production-secret-key>`; secret |
| R2_BUCKET_NAME | **artboard-prod-public** |
| R2_PRIVATE_PDF_BUCKET_NAME | **artboard-prod-private**, private; not the public bucket |
| R2_PUBLIC_URL | **https://media.artstudio360.me** |

Independently verify token scope and bucket ownership before any provider-enabled
acceptance. HTTP readiness does not test R2. No object upload is part of this task.

Resend later requires a production-scoped `RESEND_API_KEY` plus verified sender
domain/DNS and explicit senders, all runtime API settings:

```dotenv
# PLACEHOLDERS / FUTURE ACTIVATION ONLY; no actual key is supplied.
RESEND_API_KEY=<approved-production-resend-key>
RESEND_FROM_EMAIL=ArtBoard <notifications@artstudio360.me>
RESEND_NOTIFICATIONS_FROM_EMAIL=ArtBoard <notifications@artstudio360.me>
RESEND_PAYMENTS_FROM_EMAIL=ArtBoard <payments@artstudio360.me>
RESEND_ACCOUNTS_FROM_EMAIL=ArtBoard <accounts@artstudio360.me>
ADMIN_NOTIFICATION_EMAIL=<approved-production-admin-recipient>
```

Leave `EMAIL_TEST_RECIPIENT` and `PAYMENT_TEST_COPY_EMAIL` **unset** (VPS rejects
nonempty values). ADMIN_NOTIFICATION_EMAIL is exclusive; no implicit recipient fallback exists in this candidate. Review the changed TEST compatibility contract before rollout. Sender verification does not prove bank deliverability.
No mail is sent by health, migration, bootstrap or native offline acceptance.
AllSecure secrets and live-payment activation are out of scope and remain unset.

Initial API flags (explicitly set, not inferred):

```dotenv
ADMIN_AUTO_SEED=false
PROMOTION_WORKER_ENABLED=false
PORTFOLIO_RECOVERY_WORKER_ENABLED=false
WORKER_SHUTDOWN_TIMEOUT_MS=30000
ALLSECURE_SANDBOX_ENABLED=false
PREMIUM_RECURRING_ENABLED=false
BILLING_WORKER_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE=false
```

Generator is native-only in every environment. Unsupported text is rejected
before queueing; historical HTML snapshots cannot regenerate (existing READY
files remain downloadable). See GENERATOR-NATIVE-ONLY.md. There is no browser
installation or sandbox exception to enable. False workers mean HTTP can enqueue
while no worker claims; maintenance must therefore remain in place.

## Build time versus runtime and routing

Only public Web build args: NEXT_PUBLIC_API_BASE_URL (PUBLIC_API_ORIGIN),
SITE_BASE_URL (PUBLIC_SITE_ORIGIN), optional
NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY. ARTBOARD_BUILD_PROFILE=vps is set
by the build harness; it is not the API deployment profile. No secrets in build
args, build ENV, source contexts or Web. Browser public settings require rebuild;
API/Web runtime env_file changes require **recreation**, not just restart.

Public application origin is `https://artstudio360.me`; `/artboard` is an
application route, **not** a global Next basePath. QR URLs are
`https://artstudio360.me/artboard/umjetnik/<slug>`; Next rewrites this namespace
to the existing public artist route `/umjetnik/<slug>`. Internal SSR/BFF and Web
readiness use `http://api:4000`. Never expose that Docker hostname to browsers.

Before opening maintenance, review the existing host Nginx route map. This code
still has browser calls to raw API paths: `/artist-submissions` and its
`/revisions/context` / `/revisions/resubmit` children, `/artworks` and
`/artworks/upload-url`, `/portfolio-projects/guest`, and the legacy authenticated
`/admin/portfolio-projects/<id>/generate-pdf`. With the same-origin public API
setting, these paths must reach host loopback **4000** without path rewriting.
`/api/*` stays with **Web 3000** (the existing BFF); other application pages,
including `/admin/*`, stay with Web except the narrowly matched legacy API route.
Do not send all `/admin` traffic to API. Server-only API paths use the internal
URL and do not all need public exposure. No Nginx change is supplied/applied here;
route verification is a release gate, particularly before application submissions
and guest flows. Also retain existing body limits/timeouts for large uploads.

## Runtime inventory

Host PostgreSQL 18.7 and Nginx remain outside Compose. External bridge:
`artboard-prod` (must already exist); no DB container, public DB port or Docker
socket mount. API/Web publish only loopback. Default seccomp, default host
AppArmor, cap_drop ALL, no-new-privileges, read-only root, private container IPC,
init and 75-second stop grace remain unchanged. No security exceptions.

| Service | UID:GID | Host binding | RAM / swap ceiling | CPU / PIDs | Writable storage |
|---|---|---|---|---|---|
| API | 999:987 | 127.0.0.1:4000 -> 4000 | 3 GiB / 3 GiB | 2 / 256 | /tmp tmpfs 768 MiB; /dev/shm 512 MiB; /var/lib/artboard/api bind 0700 |
| Web | 997:986 | 127.0.0.1:3000 -> 3000 | 1.5 GiB / 1.5 GiB | 1.5 / 128 | /tmp tmpfs 128 MiB; /var/lib/artboard/web -> /app/apps/web/.next/cache, 0700 |
| migrator | 999:987 | none | 768 MiB / same | 0.5 / 128 | /tmp tmpfs 128 MiB; read-only CA |
| bootstrap | 999:987 | none | 256 MiB / same | 0.5 / 64 | /tmp tmpfs 32 MiB; read-only CA |

Memory-swap equality prevents container swap borrowing; host 4 GiB swap remains
for host policy. Heap limits API 1536 MiB / Web 768 MiB are smaller than RSS limits.
These are proposed initial bounds, not measured worst-case capacity guarantees.
Host has 4 vCPU/7.8 GiB RAM; run one-shot jobs sequentially with workers disabled.
Logs rotate 10 MiB x3 per service. HOME is image-controlled below /tmp.

## Commands for a separately approved deployment

These commands are a handoff, **not authorization to execute them now**. Transfer
and verify approved source/images offline first; retain exact previous image and
config sets. Use an approved release directory with a clean checkout. The shell
block prompts for its absolute path and checks the source SHA against an operator
input, without reading/printing application credentials. It only defines helpers
and validates maintenance; subsequent commands remain separate review steps.

```bash
set -Eeuo pipefail
umask 077
read -r -p 'Absolute approved release source directory: ' RELEASE_DIR
read -r -p 'Approved full Git commit SHA: ' APPROVED_SHA
[[ "$RELEASE_DIR" = /* && "$APPROVED_SHA" =~ ^[0-9a-f]{40}$ ]]
cd -- "$RELEASE_DIR"
test "$(git rev-parse HEAD)" = "$APPROVED_SHA"
test -z "$(git status --porcelain)"
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
sudo docker network inspect artboard-prod >/dev/null
dc() { sudo docker compose --project-name artboard-prod \
  --env-file /etc/artboard/application/compose.env \
  -f "$RELEASE_DIR/deployment/vps/compose.production.yml" "$@"; }
dc config --quiet
EXPECTED_IMAGES=$(printf '%s\n' "artboard-api:$APPROVED_SHA" "artboard-web:$APPROVED_SHA" "artboard-migrator:$APPROVED_SHA" "artboard-bootstrap:$APPROVED_SHA" | LC_ALL=C sort)
ACTUAL_IMAGES=$(dc --profile migration --profile bootstrap config --images | LC_ALL=C sort)
test "$ACTUAL_IMAGES" = "$EXPECTED_IMAGES"
```

Directory preparation (only after separate approval; existing ownership must be
reviewed before repair; no recursive chown/delete):

```bash
sudo install -d -m 0700 -o 999 -g 987 /var/lib/artboard/api
sudo install -d -m 0700 -o 997 -g 986 /var/lib/artboard/web
sudo test -r /etc/artboard/application/tls/postgresql-ca.crt
```

Build uses allowlisted source, pinned Node/Debian base and lockfile; no real ENV
is copied. Building on VPS needs approved package-download egress. If transferring
images instead, **skip build**, verify image IDs/archives and use `--no-build`.
Public-origin changes produce a new Web image requiring fresh acceptance/CVE scan.

```bash
dc --profile migration --profile bootstrap build api web migrator admin-bootstrap
# Before continuing: record image inspect identities, scan all four final images,
# inspect image histories/source contexts and pass native host acceptance.
dc --profile migration run --rm --no-deps migrator
# Prepare /etc/artboard/application/bootstrap-password separately, root:root 0600.
# Never put its contents in command arguments, ENV, logs or shell history.
sudo cat /etc/artboard/application/bootstrap-password | dc --profile bootstrap run --rm --no-deps -T admin-bootstrap
dc up -d --no-build --wait --wait-timeout 120 api web
dc exec -T api node deployment/vps/healthcheck.cjs http://127.0.0.1:4000/health/ready
dc exec -T web node deployment/vps/healthcheck.cjs http://127.0.0.1:3000/health/ready
dc ps
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
```

Before any migration, separately verify a recent recoverable DB backup and review
all baseline migrations; do not infer authorization from their fixture pass.
Bootstrap returns created/already-exists; it cannot promote an artist or reset an
existing admin password. Remove only the separately created password input after
review; never remove the CA/config directory. No automatic migrations at API boot.

Stop/rollback (maintenance stays 503; no DB schema rollback, host changes or prune):

```bash
dc stop --timeout 75 web api
# Verify task services stopped; keep state/config and DB intact.
dc ps -a
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
```

If a later release is installed, select the previously verified immutable image
and matching config set, then recreate API/Web under maintenance and repeat
health checks. Do not reverse migrations as an automatic rollback shortcut.

## Release gates

- Native Netcup acceptance of the **actual** final images, including actual
  AppArmor enforcement; WSL2 tests do not satisfy this.
- Native-only text, font and rendering acceptance on the actual final image;
  verify browser binaries/packages are absent. Historical Chromium compatibility
  is deliberately retired by the native-only scope, not claimed as a passed test.
  No candidate seccomp profile or other security exception is needed or applied.
- Review/accept the residual CVEs in SECURITY-REVIEW.md and repeat scans when
  deploying later than the recorded database's freshness window. All four final
  images have current local archive scans and SBOMs, without a Docker socket.
  An unavailable scanner/DB means **NOT SCANNED**, never a successful clean scan.
- Final same-origin Nginx API route validation, production resource identity,
  credentials/recipient review, restore drill, capacity and application smoke
  under maintenance; explicit later approval for workers/public cutover.

## Candidate security closure

Read [role runbook](../../docs/observability/ROLE-SEPARATION.md), [activation/mail contract](../../docs/observability/EMAIL-SECURITY.md) and [candidate acceptance](../../docs/observability/SECURITY-ACCEPTANCE.md). All new capture flags and production workers stay OFF initially. New source requires independently approved builds/receipts/scans; the frozen receipt certifies only frozen source.
