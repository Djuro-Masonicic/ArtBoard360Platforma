# Analytics MVP — implementation and metric contract

Isolated `feat/observability-analytics`, based on `e37fa9c`. Disabled by default.
No renderer, snapshot, quota, lease, fencing, billing or payment implementation
changes. No business metrics come from ApplicationError. Phase B remains local,
uncommitted development work after the Phase A checkpoint.

## Sources and semantics

| Metric | Source / exact interpretation |
|---|---|
| DAU | DISTINCT verified ArtistAccount IDs with an accepted meaningful write since local midnight, before selected exclusive end |
| WAU / MAU | DISTINCT IDs across the whole local-calendar 7 / 30 day window ending at that same instant; never sums of daily uniques |
| Active in period | DISTINCT IDs in the selected half-open UTC range |
| Returning | Active in range with an earlier recorded activity before range start, within retained history; not lifetime returning users |
| Registrations | ArtistAccount.createdAt, not submission approval or email delivery |
| Daily trend | DISTINCT active actors per Europe/Podgorica calendar day; partial edge days labelled |
| Views | Consented accepted page/lightbox signals; not HTTP requests or asset fetches |
| Unique visitors | DISTINCT random tab-local visitor IDs; not people, devices, accounts or persistent cross-tab identity |
| Sessions | Random tab-local session IDs renewed after 30 minutes without recorded activity |
| Generator | One PromotionGeneration row = one accepted operation; current QUEUED / PROCESSING / READY / FAILED state |
| QR | One QrCardExport row = one accepted operation; current persisted state |
| Portfolio | One PortfolioExportUsage reservation = one accepted export; COMMITTED is success; RELEASED is release/expiry, not a proven cancellation |
| Submissions | One ArtistSubmission ID, current moderation status; APPROVED / REJECTED are moderation decisions, not renderer success/failure |
| Guest | Observed authorized PDF delivery attempts/outcomes keyed by PortfolioPurchase ID; only guest purchases retained in the report through a join |

Feature cohorts use operation **creation time** in the requested range and state
at read time. They are not a time series of completions at completion time.
Repeated job attempts do not add business successes. Existing business tables
remain authoritative when analytics is OFF or a queue loses records.

**Coverage limit:** Generator/QR have no separately persisted CANCELLED status.
Portfolio RELEASED conflates several outcomes. No false cancellation numbers are
invented. Pre-validation failures before a durable job exists are not accepted
operations. Exact full attempted/failed/cancelled funnel telemetry needs a
separately approved durable event/outbox contract; this part of the requested
full funnel is explicitly incomplete. Guest finish means server response finish,
not proof the browser saved a PDF; aborted delivery means request cancellation,
not cancellation of the purchase. Re-download is not a new generated document.

## Capture and privacy

API HTTP completion accepts only a verified ARTIST ALS identity, successful
POST/PUT/PATCH/DELETE and an explicit editor/profile/artwork route allowlist in
`apps/api/src/analytics/capture.ts`. GET/polling, previews, auth refresh, checkout,
health, static files, prefetch and obvious bot user agents do not become DAU.
This is a deliberately narrow definition, not all authenticated engagement.

Anonymous collection is opt-in using the existing current-version analytics
consent. Root tracker renders no UI. It uses sessionStorage, never localStorage,
tracking cookies, fingerprints or raw IP storage. Revoking consent clears its
tab storage; requests recheck consent at Web/BFF. No retroactive collection.
Tabs opened/duplicated by a browser can inherit sessionStorage: estimates can
under- or overcount. Closing storage/network access disables measurement only.

Public profile, selected-collection page, and lightbox opening have separate
enum categories. No artist/artwork ID, slug, full URL, query, title, filename,
email or phone enters these events. Gallery classification observes the public
collection navigation state; it is not a server-certified collection identity.
Quick lightbox moves are coalesced to at most one per second.

BFF `/api/analytics/page` excludes admin-cookie traffic, private/auth/payment
routes, non-same-origin requests, obvious bots and prefetch. Only four keys are
accepted: id, visitorId, sessionId, page. UUIDs/enums, a 512-byte stream bound,
1.5-second input deadline and 1.5-second downstream timeout apply. API ingress
authenticates a dedicated server-only secret **before** its 512-byte JSON parser;
no cookies/IP/user agent/URL are forwarded. Internal API endpoint and BFF each
limit globally to 600/minute per process. Not a distributed limiter or anti-fraud
system: clients can fabricate consented page signals and UUIDs. Visitor numbers
are estimates; hostile traffic may consume the budget and suppress real views.

Consent is technically enforced; this is not legal certification. Before
activation review the public privacy/cookie statement, stated purposes and
retention, withdrawal behavior and applicable obligations with the operator.
Existing legal text is not silently changed or claimed sufficient.

## Storage, retention and load bounds

New AnalyticsEvent and AnalyticsDaily tables are additive. Narrow SQL CHECKs
reject mixed/NULL event shapes. UUID primary keys deduplicate page submissions;
guest UNIQUE(kind,operationId,outcome) deduplicates each observed outcome within
raw retention. User events retain only actor UUID and server UTC timestamp.

Separate queue: 512 waiting bounded-shape rows + at most 50 active. Single writer,
one-second scheduling, failure drops active+waiting rows, 30-second cooldown;
no unbounded retry. `written` counts processed input rows, not certified unique
database inserts. Queue counters are per process and reset after restart.
Shutdown drains workers first, then analytics, errors, Prisma; one final batch
maximum, remainder counted as dropped. No crash durability or universal
two-second network-stall guarantee is claimed.

Writes/reads use real SET LOCAL statement_timeout=1000ms, lock_timeout=250ms,
Prisma maxWait=250ms, transaction timeout=1500ms. Aggregate row output and date
ranges are bounded; work is also time-limited, not a promise that all indexed
COUNT queries finish under heavy load. SQL timeout causes 503, never fake zero.

Optional hourly fixed SECURITY DEFINER `artboard_retain_analytics()` deletes at
most 1,000 raw rows older than 90 days, and rolls up **only that deleted batch**
transactionally. Repetition cannot double-count a batch. Daily event counts are
kept for 400 local days; at most 1,000 expired aggregate rows removed per call.
No generic runtime DELETE grant. Throughput is at most 24,000 expired events/day
per continuous executor; this is not guaranteed timely erasure under backlog.
1000/hour error cleanup has the same capacity caveat. Monitor backlog and review
the authorized retention frequency/capacity before release.

Daily aggregates contain event counts by kind/page/outcome, no actor/visitor
identifiers. They cannot reconstruct distinct historical DAU/WAU/MAU. They are
stored for later reporting, not exposed as lifetime unique counts in this MVP.
Raw UI uses current 1/7/30-day windows. API max31 days, range start within89 days,
range end within59 days: preserves the monthly lookback within raw retention.
UTC inputs are exact ISO milliseconds; SQL calendar buckets use Europe/Podgorica
including 23/25-hour DST days. Legacy timestamp-without-zone registration and
submission bounds explicitly convert UTC parameters, independent of DB timezone.

Migration `20261220200000_index_analytics_cohorts` adds five creation-time indexes
on the existing source tables. Apply under authorized maintenance: ordinary
CREATE INDEX may block writes; estimate table size and migration lock duration.
No data backfill, destructive migration or schema rename.

## Admin and permissions

`/admin/application-logs`, `/admin/analytics/users`, `/admin/analytics/features`,
`/admin/analytics/visitors` share the admin workspace. Alcyone font inherited,
#282A2F text, existing neutral cards/buttons, mobile rules and native meter charts.
Data APIs require real admin authentication AND the separate reader UUID
allowlist; being an admin is insufficient. Independent analytics reads are
audited in the same transaction. Failed audit aborts read; no-store responses.
30 reads/minute/admin/process with a bounded 1,024-entry limiter. No raw export,
deletion, public log endpoint or client error upload.

See ENVIRONMENT.md for all defaults and prerequisites, ROLE-SEPARATION.md for
the mandatory non-owner production role plan and its unresolved tool-role gate.
