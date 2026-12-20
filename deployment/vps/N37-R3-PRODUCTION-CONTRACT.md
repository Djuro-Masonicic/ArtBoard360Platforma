# R3 production operator contract and routing inventory

Read ENVIRONMENT.md and PRODUCTION-OPERATOR.md for the full inherited variable,
TLS, UID, mount, resource, startup, health and stop inventory. This document is
an R3 delta/route contract, not an applied Nginx configuration or deployment
approval. R1 is currently active behind maintenance503 per operator information;
no VPS state was inspected or modified by the application agent.

## Exact resource identities

Origin `https://artstudio360.me`; public media `https://media.artstudio360.me`;
public bucket `artboard-prod-public`; private bucket `artboard-prod-private`.
No new bucket/service/port. Nginx and PostgreSQL18.7 remain on the host.
External Docker network `artboard-prod`; API/Web internal URL `http://api:4000`.
PostgreSQL target `172.29.10.1:5432/artboard`, runtime role artboard_app,
separate artboard_migrator and artboard_bootstrap one-shot roles. TLS CA at
`/etc/artboard/application/tls/postgresql-ca.crt`, read-only container target
`/run/artboard-certs/postgresql-ca.crt`; server certificate IP SAN172.29.10.1.
CA trust and server identity validation remain mandatory, no SSL query override.
Secret files remain `/etc/artboard/application/{api,web,migrator,bootstrap}.env`
with the protected directory/file ownership in ENVIRONMENT.md. Do not put DB,
provider credentials or signing secrets in Web/build arguments/evidence.

Build inputs remain publicApiOrigin/publicSiteOrigin both https://artstudio360.me,
publicAllsecureIntegrationKey empty in the offline candidate. API/VPS profile is
runtime exact `vps`; unset TEST behavior and Vercel/Railway configuration unchanged.
QR destinations remain `https://artstudio360.me/artboard/umjetnik/<slug>`.
SITE_BASE_URL is origin-only; `/artboard` is not a global Next basePath.

## ENV differences from R1/R2

Only new optional API runtime input: `UPLOAD_RECOVERY_WORKER_ENABLED=false`.
Exact true enables the private staging collector/publication outbox worker;
false/unset disables it; malformed explicit values fail on VPS. No secret value.
No new mandatory TEST variable. Never enable production workers as part of image
load, offline acceptance or initial maintenance deployment.

Initial flags: ADMIN_AUTO_SEED=false, PROMOTION_WORKER_ENABLED=false,
PORTFOLIO_RECOVERY_WORKER_ENABLED=false, UPLOAD_RECOVERY_WORKER_ENABLED=false,
BILLING_WORKER_ENABLED=false, PREMIUM_RECURRING_ENABLED=false,
ALLSECURE_SANDBOX_ENABLED=false. Existing observability/analytics/retention enable
flags and reader allowlists require their independent review, not implicit
activation by this change. WORKER_SHUTDOWN_TIMEOUT_MS=30000 remains unchanged.

Private R2 key prefix `upload-quarantine/v3/<operation UUID>/<object UUID>/`.
Only incoming keys are signed PUT targets (<=300seconds, MIME/length bound).
Sealed keys are API-only conditional writes. No private GET signed URL is emitted.
The API's R2 token must be scoped to the two existing buckets and permit object
Get/Put/Delete as required; no bucket creation, account administration or public
private-bucket endpoint. Collector never calls public-bucket Delete or List.
Private bucket CORS for direct PUT must independently authorize only the approved
application origin and required Content-Type/Content-Length headers/method; actual
browser/R2 signature/CORS behavior has NOT been provider-qualified here.

## Database / rollback delta

Exactly one new migration: `20261220170000_upload_quarantine` (two journal tables,
indexes and integrity trigger/function). No data backfill, dependency or destructive
schema change. Strict roles.sql/grants.sql have explicit inventory additions.
Do NOT rerun initial roles.sql on an already transitioned R1 database: it
intentionally rejects pre-existing tool roles. A separately authorized migrator
applies the additive migration, then the reviewed grants.sql. Migration success
must include ownership and restricted-role verification, not only Prisma exit0.

R1 can query the additive schema, but cannot deliver new private pending uploads.
After R3 writes, preserve an R3-compatible reader during any rollback. Do not drop
journals, execute a down migration, point R1 at private R3 URLs, or restore a
pre-R3 backup over later accepted user content. Keep maintenance active and stop
writes before a rollback decision; reconcile publication intents and private keys
first. Private committed originals are not deleted by expiration cleanup.

## Public Nginx / Web / BFF contract

This is the required routing map for DevOps to verify against its actual config.
All public traffic must continue returning maintenance503 until separate approval.
Do not replace the existing host configuration from this document. Application
ports bind only loopback: Web127.0.0.1:3000; API127.0.0.1:4000. Preserve request
path and query; no global `/api` prefix is configured in Nest.

| External path / method | Upstream | Authentication and payload contract |
|---|---|---|
| `/api/*` | Web3000 (existing BFF), preserve prefix | HTTP-only artist/admin cookie as route requires; BFF adds Bearer to internal API. Do not proxy `/api` wholesale to Nest. |
| `/artist-submissions` POST | API4000, exact raw path | Public submission; 28 files max:25 works+profile+cover+PDF, each10MiB; full envelope327647232bytes. Actual content validation/private staging before DB acceptance. |
| `/artist-submissions` GET; `/<id>` GET/PATCH; `/<id>/request-revision` POST | API4000 | Admin Bearer required. JSON Nest default100KiB; validated DTO. List/detail do not grant public file access. |
| `/artist-submissions/revisions/context` POST | API4000 | One-use expiring revision token in JSON body; no token in URL/access logs. |
| `/artist-submissions/revisions/resubmit` POST | API4000 | Valid revision header token checked BEFORE multipart. 25x10MiB; aggregate296165376bytes, <=32fields/1MiB each +framing. Same token validated inside transaction. |
| `/artist-submissions/revisions/files/<artwork UUID>` POST | API4000 | Token in JSON body; current submission membership checked. Private/no-store/nosniff delivery, two in-flight private reads per process. Spent/expired token denied. |
| `/artist-submissions/<id>/files/<object UUID or portfolio-pdf>` GET | API4000 | Admin Bearer; current reference membership; original PDF attachment only. No anonymous redirect/private signed URL. |
| `/api/admin/submissions/<id>/files/<fileId>` GET | Web3000 -> same internal raw file route | Admin cookie; absent401, foreign404; 30s upstream abort. Stream headers restricted; private no-store, sandbox/nosniff/no-referrer. |
| `/artist-submissions/uploads/recover` POST | API4000 | Admin Bearer; bounded manual collector/outbox pass. Not a public cron endpoint. Initial worker remains off. |
| `/artworks/upload-url` POST | API4000 | Artist Bearer +artist ownership, JSON100KiB. Private incoming signed PUT, <=300s; assigned public URL remains404 until verified completion/publication. |
| `/artworks/upload-complete` POST; `/artworks` POST | API4000 | Artist Bearer +assigned object ownership. JSON100KiB. Content seal, durable DB commit, conditional image publication. Temporary503 can follow committed record; retry SAME assigned path, not a new upload. |
| `/artworks/upload` POST; `/artworks/<id>/image` POST | API4000 | Artist Bearer before multipart; selected artwork ownership before write. Existing single10MiB, max API aggregate44310528bytes. Full content validation. |
| `/portfolio-projects/guest` POST | API4000 | Existing public JSON guest draft creation, Nest100KiB parser; no new auth bypass. |
| `/portfolio-projects/editor/<action>` POST | API4000 | Artist Bearer, account/source ownership and processing guard;64x1MiB images; one field <=128000bytes;65parts; API aggregate67769344bytes. Actions unchanged. |
| `/portfolio-commerce/guest/live-preview` POST | API4000 | Guest processing guard;33x1MiB; one <=128000byte field;34parts, aggregate35009536bytes. |
| `/portfolio-commerce/guest/<action>` POST | API4000 | Existing preview/purchase action contract and guest guard;33x1MiB;3fields each128000bytes;36parts, aggregate35281920bytes. |
| `/portfolio-projects/public/<id>/{artworks/upload,profile-image,cover-image,collection-cover}` POST | API4000 | Artist auth+saved-portfolio ownership BEFORE buffering; then existing service ownership. Single10MiB; do not treat `public` in path as public write permission. |
| `/api/portfolio-commerce/guest/*` POST | Web3000 -> API4000 | Existing35MiB BFF aggregate36700160bytes, one admitted processing request,120s body/action bound; downstream stricter per-field/file checks. |
| `/api/portfolio-editor/*` POST | Web3000 -> API4000 | Artist cookie before buffering; aggregate67772416bytes;120s body/action bound, then64-image API limits. |
| `/api/artist/{artworks/upload,...}` POST/PATCH | Web3000 -> API4000 | Existing authenticated BFF; single44310528bytes, dashboard profile10567680bytes aggregate, per-route owner checks retained. |
| `/api/artist/promotions{,/draft,/generations,/generations/<id>,/generations/<id>/download/<format>}` GET/PUT/POST | Web3000 -> API `/artist/promotions/...` | Artist cookie ->Bearer, existing quotas/job claims/lease/fencing. Generation uses JSON, not multipart. PNG/ZIP downloaded through ownership-checked private artifact route. |
| `/artist/promotions/...` GET/PUT/POST | API4000 if raw compatibility route exposed | Artist Bearer exactly as controller; JSON100KiB for writes. No renderer public port/browser route; requests cannot activate disabled workers. |
| `/api/artist/qr-cards/...` and raw `/artist/qr-cards/...` | BFF Web or raw API respectively | Existing artist authentication; PDF/PNG are private authorized artifacts; POST/PUT config JSON. No Chromium. |
| `/admin/portfolio-projects/<UUID>/generate-pdf` POST | Narrow legacy API4000 match ONLY | Admin Bearer. All OTHER `/admin/*` pages stay Web3000. Never proxy whole admin UI prefix to API. |
| `/artboard`, `/artboard/umjetnik/<slug>`, `/umjetnik/<slug>`, `/artist/login`, `/artist/dashboard`, `/generator`, `/portfolio-builder`, other pages/assets | Web3000 | Existing public/authenticated page behavior. `/artist/dashboard` is a page: do not send the entire `/artist` prefix to API. |
| `/internal/*` | Not publicly exposed | Internal analytics/diagnostic handlers are not made public through a broad raw API catch-all. |

Raw API prefixes `/portfolio-projects/` and `/portfolio-commerce/` must preserve
paths for existing browser compatibility callers; their API guards remain active.
Avoid prefix collisions with Web UI. Server-side/BFF requests use Docker internal
API URL; they do not traverse public Nginx and are not protected by an edge body
limit, so application admission and parser limits remain mandatory.

For raw submissions use client_max_body_size327647232; revisions296165376;
editor/BFF67772416; Guest/BFF36700160; ordinary single uploads44310528, dashboard
10567680. Exact raw API component budgets above still apply downstream. A suitable
review starting point for JSON-only routes is128KiB at Nginx with100KiB Nest;
do not apply that cap to multipart routes or unqualified legacy data-URI BFF
branches. Those branches retain their R2 behavior; edge/raw-JSON qualification
is explicitly a launch gate, not silently certified by multipart tests.

Require `proxy_request_buffering off` on upload routes so Nest admission can reject
before Nginx buffers an entire upload; `proxy_cache off` and no intermediary cache
for private files; preserve Authorization, cookies, Content-Type and query. No
request body/token/query/provider response logging. Public media must send correct
image MIME/nosniff; private bucket must have no public/CDN route. Do not enable
cache or inline PDF rendering for private originals.

Timeout contract: existing API multipart parse total120s; BFF body/action120s;
managed R2 Get/Put/Delete20s including new private read EOF; decoder30s/file;
private BFF read30s. Nginx upload client_body_timeout120s is an idle timeout, not
an aggregate equivalent. Proxy send/read timeout must cover full legitimate
sequential validation/provider work (review1800s for raw28-file/revision paths;
180s ordinary BFF/JSON/generator polling and private files). These are proposed
operator values, not a statement that current host Nginx has them. Measure slow
clients and capacity before launch; do not raise app limits or relax security.
Native Generator completion is asynchronous; a successful job-creation response
is not proof a disabled worker rendered anything.

## Resend exact runtime inputs for approved future activation

API only, never Web/migrator/bootstrap/build:

```dotenv
RESEND_API_KEY=<production-sending-key>
RESEND_FROM_EMAIL=ArtBoard <notifications@artstudio360.me>
RESEND_NOTIFICATIONS_FROM_EMAIL=ArtBoard <notifications@artstudio360.me>
RESEND_PAYMENTS_FROM_EMAIL=ArtBoard <payments@artstudio360.me>
RESEND_ACCOUNTS_FROM_EMAIL=ArtBoard <accounts@artstudio360.me>
ADMIN_NOTIFICATION_EMAIL=<approved-admin-one>,<approved-admin-two>
```

Last line is exclusive validated/trimmed/deduplicated administrative recipients;
missing/invalid configuration fails attempted admin delivery, no Gmail fallback.
Customer mail still goes to the customer. Both EMAIL_TEST_RECIPIENT and
PAYMENT_TEST_COPY_EMAIL must be UNSET, not redirected; VPS rejects TEST routing.
Sender domain must be verified in Resend, with reviewed DNS/DKIM/SPF/DMARC and
production-scoped key. Disable link tracking on sensitive activation/reset/delivery
messages; provider-level configuration/deliverability needs separate approval and
real-provider acceptance. No email was sent here. R3 does not change templates,
settlement, idempotency, customer routing or those sender selections.

## Startup/stop boundaries

Existing operator commands remain: reviewed Compose build/load identity,
`--profile migration run --rm --no-deps migrator`, reviewed grants, one-shot
bootstrap via protected stdin if required, `up -d --no-build api web`, and
`stop --timeout 75 web api`. These are documentation ONLY; none is executed by
this task and migration/start are NOT part of the offline native test. Never
run `down --volumes` against production. Health liveness/readiness do not certify
R2/Resend/payments or authorize removing maintenance503. Activation of cleanup or
other workers is a separate operational gate after synthetic/native acceptance.
