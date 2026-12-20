# Local functional and performance evidence — 20 December 2026

No production workload or app image was used. This is a Windows native-render
microbenchmark with an owned, network-none, nonroot PostgreSQL18-alpine fixture.
No pull, published port, host DB, persistent volume or provider access. Exact
owned fixture containers were removed; installed images were not modified.

`node apps/api/test/observability.benchmark.cjs`: 32 native Promotion renders per
fresh child, concurrency4, warm-up, order OFF/ON/ON/OFF. Real bounded error and
analytics queues and their write SQL are used. SQL transport is **docker exec
psql with transaction limits**, not production Prisma TCP/TLS or HTTP.
Eight synthetic warnings +32 meaningful activity events in each ON run.

| Run | Flags | Render wall ms | Including queue drain ms | Node CPU ms | Peak RSS KiB | Render p50 ms | Render p95 ms | Error / analytics rows | PG WAL bytes |
|---|---|---:|---:|---:|---:|---:|---:|---|---:|
| 1 | OFF | 482.3 | 482.6 | 2454 | 314680 | 58.2835 | 76.9877 | 0 / 0 | 0 |
| 2 | ON | 496.1 | 843.0 | 2547 | 305828 | 58.6269 | 79.9238 | 8 / 32 | 23256 |
| 3 | ON | 565.8 | 997.9 | 2626 | 305728 | 65.7460 | 103.8913 | 8 / 32 | 23336 |
| 4 | OFF | 554.2 | 554.5 | 2702 | 308036 | 64.3349 | 86.5174 | 0 / 0 | 56 |

Analytics queue peak waiting rows: OFF0, ON32 and28. All runs ended queued0;
queue failures0 / drops0. Processed writes ON8 errors and32 analytics each. WAL
measured using pg_current_wal_insert_lsn differences in the disposable DB; small
background WAL activity can appear in OFF. It is not per-row billed storage.
CPU/RSS are the rendering Node process only, not summed Docker/PostgreSQL/host
CPU or RSS. Drain includes Docker CLI transport overhead. Raw outputs remain
ignored local artifacts. This table is the measurement record, not a source
fingerprint or image receipt.

These short noisy samples do not establish a <5% overhead target or a production
HTTP p95 SLO. Highest measured ON render p95 was103.8913ms versus86.5174ms highest
OFF. Do not hide that spread. Full Prisma pool contention, telemetry-enabled
admin aggregate queries, representative PDF/QR concurrency, sustained retention,
network-partition shutdown, WAL/backup/restore cost and native VPS cgroup peaks
remain mandatory before enabling on a shared release.

## Completed functional checks

- API build; Web noEmit typecheck; both Prisma clients regenerated locally.
- `observability.test.cjs`:21 API/privacy/ALS/queue/real loopback Nest HTTP tests.
- `observability.web.test.cjs`:4 SSR/helper tests.
- `analytics.test.cjs`:7 configuration/privacy/activity/dedup-key/queue/range tests.
- `analytics.http.test.cjs`:4 real loopback guard/ingress/audit/error/rate tests,
  mocked auth provider and database; no live provider authentication.
- `analytics.web.test.cjs`:4 route/consent/BFF/SSR escaping/state tests.
- `observability.postgres.cjs`: real PG18 SQL migration/role/check/dedup/
  rollback/retention/index/query/DST checks. Existing business fixture unchanged;
  a second DB rehearses the complete historical + new migration chain and legacy
  business SQL/data plus actual Guest/user/feature queries. One-shot psql adapter
  tests SQL, not a full-app Prisma outage or restore test.
- `observability.visual.cjs`:12 isolated SSR Chrome screenshots across
  390/768/1440px. Actual CSS and bundled local fonts, sandbox enabled, all network
  blocked. Headings visible and no horizontal overflow. Screenshots under ignored
  `.data/observability-visual`; inspected mobile user analytics and desktop logs.
  This is component rendering, not authenticated full-app navigation/mobile UX
  approval. No browser is introduced into any production image.

Existing regressions and final aggregate result are recorded in
RELEASE-READINESS.md. No test assertions were weakened to obtain a pass. The
production-package-absence smoke is intentionally not represented by a local
monorepo run: Web development tooling includes Playwright locally.

## Full-AppModule Linux/TLS mixed sample - candidate source mounts

Subsequent security-acceptance.cjs runs use real Nest HTTP, actual Prisma TCP/TLS
and restricted PG18 roles on a Docker internal network. Existing tool image by ID,
candidate JS/Prisma readonly mounts; no new image build or native Netcup evidence.

Final successful complete-suite rerun: 20 December 2026.
30s/sample,2 public HTTP readers,1 authenticated draft writer (one write/3.1s,
preserving existing12/minute application limit),1 native1080x1440 PNG render loop.
Synthetic image/identity, no R2/provider I/O. Requests below combine read/write
HTTP latencies; renders are additionally counted, not HTTP render downloads.

| Capture | HTTP requests | Draft writes | PNG renders | HTTP p50 /p95 ms | Node CPU ms | Node peak RSS KiB | PG WAL bytes | Error /analytics writes | Queue peak /drops |
|---|---:|---:|---:|---|---:|---:|---:|---|---|
| OFF |1501|10|617|8.698 /16.063|22145.840|517764|16832|0 /0|0 /0|
| ON |1397|10|583|8.961 /42.340|25586.622|560412|16664|10 /10|1 /0|

Both enabled buffers ended queued0, failures0, dropped0. WAL is whole disposable
DB LSN delta, not per-feature attribution; checkpoints/background activity and
SQL visibility can differ. CPU/RSS are the Node process, not summed host/PG/cgroup
consumption. The enabled sample has fewer renders and higher CPU/RSS/p95; this is
NOT evidence of <5% overhead, a capacity limit, or an accepted production SLO.
No repeated randomized long soak/large cohort/concurrent PDF+QR comparison yet.

Independent8s read-only HTTP matrix also passed for OFF/audit/logs/analytics/all;
those reads mostly emit INFO and are not meaningful active-user write samples.
Actual telemetry lock timeout plus active native business job, normal30s recovery,
network partition/reconnect and Linux SIGTERM have separate evidence in
SECURITY-ACCEPTANCE.md. Do not conflate independent fault cases with a compound
render+partition+termination test. Windows component screenshots remain distinct
from full authenticated browser UI/a11y acceptance.
