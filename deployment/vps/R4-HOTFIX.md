# R4 private file delivery and public-origin hotfix

R3 baseline source: `f675adf29bc3d9e551caa2b530742bae848b7adc`;
documentation parent `36469faea8d78dbdfacf5d3afca69bcded4b7673`.
Preserve R3/frozen fallback images and archives. This document does not authorize
deployment or public launch. Maintenance HTTP503 remains active.

## Scope

Two application corrections only:

1. Pending submission/private PDF delivery retains **2 active deliveries** per
   API process and adds FIFO admission: at most32 waiting callbacks,4s wait,
   27s overall deadline (including queue/read/slow response), existing R2 read
   deadline <=20s. A disconnected waiter is removed before DB/R2 load. Admitted
   work retains its slot until its read settles and response completes/closes.
   Queue overload/timeout remains503 with Retry-After2; no public object access.
2. On canonical `vps`, shared Web Origin validation uses the existing required
   `SITE_BASE_URL` as a trusted HTTPS origin. It rejects malformed/missing config,
   untrusted/missing Origin and cross-site writes. It never trusts client Host or
   forwarded headers. Unset TEST profile retains request-origin/optional-Origin
   semantics. The same helper replaces existing repeated checks in mutation
   proxy families; no business/provider or settlement logic is changed. Payment
   return-origin derivation uses the verified canonical origin too.

These shared checks cover POST promotions/generations, PUT promotions/draft,
POST portfolio-editor/live-preview?paged=1, admin revision requests and other
existing callers of the same broken request.url-origin pattern. Auth, quotas,
rendering, worker lifecycle and upload constraints remain.

## Client and error contract

One browser-realm loader allows2 active requests, deduplicates active consumers,
caps entries at64, attempts at3 and entry lifetime at90s. It respects bounded
Retry-After with jitter and retries only503 with PRIVATE_FILE_BUSY or
PRIVATE_FILE_READ_UNAVAILABLE. It does not retry401/403/404, integrity or storage
configuration errors. Individual bodies are bounded at50MiB, retaining the
existing10MiB submission and legacy PDF allowances. It revokes Blob URLs when
the last subscriber releases; public migrated media keeps its direct URL.
Private src attributes are withheld during SSR to prevent hydration-time bursts.
Admin list avatars, review photos/gallery/lightbox, revision preview and PDF
download use the shared loader. No revision token is added to a URL or log.

API/static observability codes:

- PRIVATE_FILE_BUSY: queue full or wait deadline; transient503/Retry-After2.
- PRIVATE_FILE_READ_UNAVAILABLE: read/provider/deadline failure; transient503.
- PRIVATE_FILE_INTEGRITY_MISMATCH: immutable content mismatch; no automatic retry.
- PRIVATE_FILE_CONFIGURATION: missing/invalid private bucket; no automatic retry.

Only these safe codes are added to HTTP errors and the telemetry allowlist.
Raw provider errors, links, recipients, tokens and bytes are never logged.

## Data, ENV and routing compatibility

**No Prisma schema changes, no migrations, no dependency changes.** No database
or R2 rewrite, URL migration, bucket change, new worker or new ENV variable.
Already migrated Artist/ArtistAccount/Artwork/Discipline data is read through
unchanged schemas. Existing R3 pending submissions retain the same private
UploadOperation/UploadObject ownership, state, validated SHA256 and path checks.
Published legacy media, protected original PDF delivery and file limits remain.
No live migrated records were accessed during local qualification; synthetic
fixtures and source/migration comparison are the compatibility evidence.

Required Web runtime contract: exact ARTBOARD_DEPLOYMENT_PROFILE=vps and
SITE_BASE_URL=https://artstudio360.me. Both already exist in the R3 contract.
INTERNAL_API_BASE_URL stays http://api:4000. No new WEB_ORIGIN/PUBLIC_* runtime
variable is needed on Web. API WEB_ORIGIN/CORS remains unchanged. TLS, ports,
Nginx/BFF paths, upload budgets, methods and no-store/privacy headers unchanged.
Keep all workers and mail/payment test actions independently disabled as before.

## Review and deployment gates

Qualify final source/image identities, not R3 images with an injected patch.
Run maximum28×10MiB private reads including PDF, multiple admins/revisions,
FIFO/full/timeout/disconnect/slow-consumer, client dedup/retry/unmount, auth and
integrity/privacy tests, plus actual compiled mutation proxies with public HTTPS
headers over internal Next listening URLs. Keep source tests separate from
actual-image and native VPS acceptance evidence.

The identity-bound build receipt, exact five image IDs, archive SHA256, regression
results, scans/SBOM and operator runbook are supplied separately after local
qualification. Nothing in this note is permission to deploy automatically.
After separately approved rollout, DevOps must test the existing migrated
profiles and the already-created pending submission without deleting/recreating
them. Never change integrity metadata, expose private originals or reset data to
make acceptance pass. Reverting R4 to preserved R3 needs no schema rollback but
restores both known bugs; keep maintenance active on any rollback.
