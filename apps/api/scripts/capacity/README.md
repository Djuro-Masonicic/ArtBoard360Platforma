# Local capacity probes

## Linux: one combined resource budget

Requires Docker Desktop/Linux containers (or Docker Engine on Linux), Node 22+ on
the driver host, and network access **for building the image only**. From the repo:

```powershell
docker build -f apps/api/scripts/capacity/linux.Dockerfile -t artboard-capacity-linux:local .
node apps/api/scripts/capacity/linux-run.cjs --smoke --seconds=30
node apps/api/scripts/capacity/linux-run.cjs --seconds=1800
```

The source allowlist in `linux.Dockerfile.dockerignore` excludes environment files,
credentials, existing databases, dependencies and generated builds. Build performs
Linux Prisma client generation, API TypeScript compilation and a full production
Next webpack build. Build resources are **not** included in the runtime limit.

The appliance runs PostgreSQL 16, production API/Next, Sharp, PDFKit and Chromium
inside **one** cgroup: 4 CPU, 7 GiB RAM, no swap. This leaves roughly 1 GiB of an
8 GiB VPS budget for its OS. It does not impose separate limits that could exceed
the combined budget. The driver/load generator runs outside this cgroup. Docker
`cpu.max`, `memory.max`, `memory.current`, `memory.peak`, CPU throttling counters and
OOM counters are recorded; memory includes the database and charged file cache.
This is a local Linux container, not a measurement of OVH's physical host or CPU.

Only ports 3197, 4197, 4297 are published, all to `127.0.0.1`. The unprotected
control/fixture endpoint on 4297 is **test-only**; never deploy this image or expose
these ports publicly. The database has no published port. Each run creates its
own container and fresh cluster, deploys the checked-in migration chain there,
and seeds 100 accounts / 3,000 artworks / 100 portfolios. It never loads `.env`.
The harness folder is mounted read-only, and outputs are under `.tmp`.

The private artifact test replaces **only S3 transport** with an isolated local
filesystem. Production ownership checks, DTO validation, upload/read size and path
validation, quota reservation/finalization, PDF versions, QR history, queued
promotion generation, checksum verification and download endpoints still execute.
It checks anonymous 401 and foreign-owner 404 responses, PDF signatures, slide PNG
dimensions and ZIP entries containing the joined image. Source images are 30
deterministic 1200×1500 textured JPEGs, about 300 KB each. No R2 object, real
account, working database, email or payment is used. External API fetches are
blocked in the harness; remote storage/network failure and latency are untested.

The full run includes one complete export cycle, two simultaneous export clients,
30-second arrival bursts at 10/25/50/100 visitors, then 100 balanced visitors for
`--seconds` (default 1,800). Each visitor waits 1.5–2.5 seconds between requests;
this is not 100 continuous requests per second or 100 full browser sessions.
Routes match the Windows mix described below. Each periodic export cycle runs
portfolio PDF, QR PDF, 11-slide Slider and 3-slide Panorama, including downloads.
Cycles start about two minutes after the preceding cycle completes, using fresh
fixture owners to avoid consuming the same five-export subscription allowance.
Expected private-access rejections do not count as browsing failures; unexpected
statuses, internal API 5xx and export failures mark a phase unhealthy.

Results and one-second resource samples are in `.tmp/capacity-linux-<timestamp>`.
`memory.peak` catches brief peaks that one-second samples can miss. The final
phase can run a little longer than requested while in-flight work completes.
The driver stops **its own** container and leaves its DB, source images, local
artifacts and logs for inspection. Test tokens in `actors.json` stay in ignored
local output: do not publish that directory. No container/volume pruning runs.

Optional extra stress, from a second terminal during the long run (replace the
directory with the one the runner printed):

```powershell
node apps/api/scripts/capacity/pdf-burst.cjs .tmp/capacity-linux-<timestamp>
node apps/api/scripts/capacity/proxy-check.cjs .tmp/capacity-linux-<timestamp>
node apps/api/scripts/capacity/summarize.cjs .tmp/capacity-linux-<timestamp>
```

`pdf-burst.cjs` uses four synthetic owners (90–93), generates and downloads four
PDFs concurrently, and records `parallel-pdfs.json`. Run it once per benchmark;
repeating it consumes those test accounts' real subscription quotas. It verifies
the loopback capacity control endpoint before submitting requests. The summary
command creates `summary.json` without reading fixture tokens; run it after the
main driver finishes. HTTP browsing totals exclude these four extra PDF clients.
`proxy-check.cjs` checks the same private files through Next's real API proxies,
using a session cookie, and compares SHA-256 with direct API bytes. It also checks
anonymous/foreign-cookie rejections and preservation of delivery/cache headers.
Run it while the appliance is active, after the first export cycle finishes.
The summary includes these two optional probes if their output files exist.

The API harness uses production modules, guards, validation and exception filters,
with quiet startup and without the per-request logging interceptor. This test does
not include a reverse proxy, TLS, backups or browser-side JavaScript/hydration.

## Earlier Windows experiment

This is a sizing experiment, not a production change or a VPS performance guarantee.
Requires Windows PowerShell/CIM access, running Docker Desktop, local Node dependencies,
and the already installed `postgres:16-alpine` image. No cloud access is required.

From the repository root:

```powershell
npm run build --workspace @artboard/api
node apps/api/scripts/capacity/build-web.cjs
node apps/api/scripts/capacity/run.cjs .tmp/capacity-web
node apps/api/scripts/capacity/run.cjs .tmp/capacity-web --steady-only
```

The production Next build is copied under `.tmp/capacity-web`; the active development
build is not overwritten. Ports 3197, 4197 and 55439 must be free. The script never
loads `.env` and explicitly replaces database, storage, mail and authentication settings.
Postgres is loopback-only in a newly named and labelled container; migration deployment
targets **only** that new database. No working database or production record is queried.
The container is stopped, not deleted, after a run. Test databases and source fixtures
remain local for inspection. No R2 object is created or deleted, and no payments run.

Each run seeds 100 independent Premium accounts, 3,000 original artworks and 100
private portfolio records (12 snapshot works each). API requests use each account's
own signed session. It exercises real compiled API modules and a production Next server.
API source images have unique synthetic URLs. HTTP browsing does not fetch/hydrate
browser assets, images or scripts; this is server request load, not 100 full browsers.

The full run uses 10/25/50/100 virtual visitors, one outstanding request per visitor,
1.5–2.5 seconds think time, arrivals over one second, and 30-second phases. It mixes
dynamic marketing/profile HTML, public artist listing, authenticated dashboard and
portfolio reads, and preference writes. The steady run distributes initial routes
and arrivals over ten seconds and lasts 60 seconds per browsing phase.

Render phases call the real PDFKit/Sharp/Chromium generators. They bypass checkout,
export quota reservations, remote image download, private storage and delivery endpoints.
PNG dimensions and PDF signatures are checked. Portfolio stress uses 30 unique noisy
1600×2000 JPEGs; the smaller portfolio uses the existing nine-work PDF fixture.
Slider renders 11 frames plus one joined PNG; Panorama renders three plus one joined
PNG; QR renders two PNGs and its PDF. No successful renderer result is a claim that
the PDF passes the production delivery size limit.

Output is `.tmp/capacity-<timestamp>/results.json`, `resources.jsonl`, and local logs.
The sampler measures only API/Next and their descendants (including Chromium), excluding
the load generator, sampler, Docker VM and OS. Working-set sums can count shared pages
more than once. Private memory is committed memory, not identical to resident RAM.
750 ms sampling can miss short peaks. CPU core averages are sampled estimates and may
miss short-lived child processes. Postgres is limited to 1 CPU/768 MiB; its memory is
read separately at phase end. API/Next have **no** hard CPU/RAM limits on Windows.

Treat client statuses and internal API errors separately: Next fallback rendering can
return HTTP 200 even when one of its API calls returned 500. `apiMetrics.errors5xx`
captures those responses in the updated runner. A phase is healthy only when both
client and internal API error counts are zero. Review logs as well as percentiles.

Before an annual hosting commitment, repeat on Linux with the exact proposed combined
CPU/RAM budget, representative real-world image sizes, all export service paths,
external load generation, and a longer soak. Resource settings here do not simulate
an OVH VPS's shared CPU performance, networking or availability.
