> Native-only update: see [GENERATOR-NATIVE-ONLY.md](GENERATOR-NATIVE-ONLY.md).
> The working tree now removes the production browser renderer. Earlier image IDs,
> fingerprints and Chromium gates below describe the previous build; rebuild and
> repeat acceptance before transfer. No worker activation or deployment is implied.

# Corrected integration: final local commit review

20 December 2026. **PASS for local source commit only.** Not a deployment,
public cutover, worker activation, Chromium acceptance or CVE-scan approval.

Worktree `.data/vps-generator-integration`, branch
`infra/vps-generator-integration`. Application baseline:
`9b6c2663d8f51fb49a905fa3ddedb7cdd37999be`. Approved Phase 1 source:
`ad09c1caeb632b973d41246386867a32265b0f5e`. Original main/Phase 1 worktrees and
refs remain unchanged and clean. Commit message:
`Integrate native SVG Generator with production VPS deployment`.
The resulting commit SHA is reported after Git creates it, not guessed here.

## Source and security scope

- Original 75-file integration reviewed; targeted P1 correction adds the shared
  parser, a fresh-process adapter probe, five guarded legacy CLI paths, and the
  operator/native/final review documents: **85 changed files total** against the
  application baseline. All 72 approved Phase 1 paths remain inventoried; 58 are
  content-identical after LF/CRLF normalization. The other 14 are deliberate
  integration, profile/TLS, regression-test or handoff changes, listed below.
- No package/lock/dependency, schema, migration, shared renderer/template, public
  UI, AllSecure or billing-business-logic changes against the application baseline.
  No Railway, Vercel or GitHub workflow configuration changes. Unset profile keeps
  TEST operation and its existing flags/defaults. Existing Phase 1 business-
  production seeding protections remain intentional.
- Build contexts are allowlists. Private ENV/key/data canaries were excluded from
  both API and Web contexts. Final four image histories/configs and offline
  filesystem checks pass: expected Linux/amd64 identity, nonroot UID/GID, no real
  ENV/Git/data artifacts; API/Web exclude development tooling; one-shot images
  retain Prisma tooling as intended. Secrets never enter build args or Web ENV.
- No credentials, tokens, real ENV, certificates, private keys, dumps, generated
  archives, raw results or runtime-next.config are staged. Dummy fixture values,
  public resource names and image/source hashes are intentional non-secrets.
  `sandbox-review/native-evidence.json` is an approved sanitized operator evidence
  summary, not raw logs; provenance files and candidate rule source are preserved
  for review only. No profile candidate is applied or wired into Compose.
- Runtime keeps default Docker seccomp, no added capabilities, NNP, nonroot,
  read-only root, bounded writable storage and resource limits. Production
  workers remain disabled in examples; no host policy or production access.

## P1 correction and consumer audit

`apps/api/src/config/deployment-profile.ts:readDeploymentProfile` is the sole
parser: exact `vps` or an absent variable only. Explicit empty, whitespace,
padded, differently cased, malformed and unknown values throw without fallback.

| Consumer | Corrected contract |
|---|---|
| runtime-policy | Shared parser before profile-dependent flags and safeguards |
| databasePoolConfig / both actual Prisma services | Shared parser before any legacy return; VPS restricted role/DB/host/port plus explicit CA trust and hostname/IP verification |
| three CSV import commands | Same databasePoolConfig instead of raw adapter construction |
| dedicated migration-url/prisma config and migrate CLI | Shared compiled parser; exact production/ack; explicit DIRECT_URL; same target/CA checks then strict native Prisma TLS URL |
| bootstrap-admin | Shared parser, explicit production/ack/confirmation, same DB helper; no AppModule/providers |
| legacy apps/api/prisma.config.ts | Rejects invalid profiles and canonical VPS; directs VPS callers to the dedicated config, preserving unset Railway/development defaults |
| demo seed | Rejects canonical VPS; invalid explicit values fail; unset local-development guard preserved |
| rendering/unit/native fixture tools | Validate inherited profile through the compiled parser before selecting or installing offline dummy configuration |
| verify-local harness | Does not erase inherited profile; compiled suites reject invalid input instead of silently selecting TEST |
| shell/Compose | No independent value parser or profile comparison in shell. Examples and Compose specify canonical vps; shell commands invoke the guarded entrypoints |

Repository-wide direct reads/comparisons were audited. Other standalone legacy
maintenance, gift-export and billing-test scripts are explicitly TEST-host/
sandbox constrained and are not VPS entrypoints or part of production images;
their business/provider logic is unchanged. Do not invoke them for production.

CA files now parse as PEM X.509 certificates before connection. No trust/identity
or PostgreSQL target restriction was relaxed. All URL query/fragment overrides
remain forbidden, including plaintext/alternate host/user/port options.

## Corrected isolated acceptance

Run: `artboard-phase1-14aa90b456`, `run-linux.cjs --native-only`.
All **33 recorded Docker commands exit 0**, including full API/Web/migrator/
bootstrap builds. Source fingerprint:
`e5855d1bfc2fbf296c48652251e18fae053cbf767c2e81793ffa16179f9efe33`.

| Evidence | Result |
|---|---|
| Actual disposable PostgreSQL 18.7 / native Prisma engine | 34 baseline migrations, non-superuser role, canonical TLS positive, wrong CA/identity and actual plaintext rejection PASS |
| Four consumer negative matrix | 20 cases x actual PrismaService, CollectionsPrismaService, migrator and bootstrap: **80 expected rejections**. Leading/trailing/tab/newline, empty/unknown/malformed profiles; missing/absent/invalid/wrong CA; wrong identity, expected host, DB, role, port, sslmode=disable |
| Unset TEST / canonical positives | Both actual clients construct with unset profile and no CA; connect with canonical VPS and correct CA. VPS-only CLIs reject unset. Legacy Prisma CLI rejects VPS/invalid input |
| Bootstrap | Idempotent/concurrent create, refusal to promote artist, input bounds, protected file permissions, symlink refusal and stdin EOF deadline PASS, fixture accounts only |
| Unit policy/lifecycle | **22/22** tests pass, none skipped; single-flight work/heartbeat, claim rollback after shutdown, fenced finalization, drained DB shutdown, intentional timeout/abort and Linux SIGTERM |
| Native Generator | **31 variants / 51 palettes / 409 slides**, 1080 x1440 PNG, bounded output/order/source immutability and cancellation PASS; **0 browser lookups** |
| Native batch resources | 51.136 seconds, process max RSS 449,712 KiB, synthetic small images; not a worst-case capacity benchmark |
| Portfolio / QR / aliases | PDF 456,472 bytes, 5 preview pages, 12 QR cards, 2 decoded formats, 1,396 legacy aliases PASS |
| API/Web / database outage / restarts | SSR/BFF, nonroot/read-only/bounded state, live 200 / ready 503 under DB outage, recovery and API/Web stop/start PASS |
| Final images / contexts | Four exact final image identity/history/filesystem inspections; API/Web source allowlist + secret canary exclusions PASS |

Additional unchanged-application regressions: 61 supplementary tests passed in
the initial read-only Linux source fixture. A benchmark output attempted to write
inside that read-only source, and the legacy-resolver test expected a compiled
helper absent from the source-only mount. The benchmark passed on targeted rerun
with a bounded writable `.tmp` tmpfs; both resolver tests passed against the exact
final API image with only their source/mapping mounted read-only. No application
fix or security relaxation was used. These targeted passes cover the two fixture
failures; they are not misrepresented as an all-green initial supplementary run.

The optional Windows verify-local harness was **not** a build acceptance pass:
this isolated worktree has no installed node_modules/compiled API tree. Its
supplementary source tests passed 62 cases and failed the missing-compiled-helper
case. Authoritative builds/type checks, unit tests and actual clients were run in
the clean Linux images; no dependencies were installed into main to work around
the Windows harness limitation.

An exploratory image build was rejected by the source-identity guard after a
test-fixture edit during preparation. It was rebuilt from frozen source for the
passing run above, without creating production resources. Historical pre-P1
passes in GENERATOR-INTEGRATION.md do not substitute for these corrected tests.

Raw evidence and receipts are ignored under `deployment/vps/results/`:
`build-receipts/artboard-phase1-14aa90b456.json`,
`artboard-phase1-14aa90b456/commands.json`, image-inspection results,
`p1-context-audit.log`, `p1-pure-linux-regressions.log`,
`p1-preview-benchmark-fixture.log`, `p1-legacy-final-image-test.log`.
Task-owned Compose containers/network/volumes were removed; supplementary
containers use --rm. Pre-existing local PostgreSQL/pgAdmin/application services
and image tags were not removed. WSL2 LSM observations are not native AppArmor proof.

## Frozen image identities

| Image (fixture release artboard-phase1-14aa90b456) | Exact image ID |
|---|---|
| API | sha256:6c523d103d0898a8082e9146e764877a21d13d57df6a6990e3c7acc45646fb2c |
| Web | sha256:2dc83a98bb7318362f8a1b48d704a5303de351bbad1c3ae6405c6d7e2a5d606b |
| migrator | sha256:77796cb84720e4db63c98b7c7a6991de477588fe0f2b646a196ea13702e3f8d2 |
| bootstrap | sha256:4402465db21da8ea6d5e530d6aa691850331c8a853e068ae948a18b1cad30f7c |
| native render-smoke, exact API base layers + test layer | sha256:c64a1708056ddb3998f3f2c95af73e126adb87c4f951f77f6b2aea96712717da |

Fixture Web public origins are `.invalid`, not deployable public production
configuration. Build the eventual Web with approved production origins, record
its new identity and repeat its acceptance/scan. API/migrator/bootstrap do not
bake production secrets/origins into build args. No existing image is silently
retagged or claimed to be a native VPS acceptance pass.

## Operator handoff and remaining release gates

PRODUCTION-OPERATOR.md plus ENVIRONMENT.md contain the complete secret/build/
runtime/target/worker/mount/port/resource contract and separate build, migration,
bootstrap, start, health, stop and rollback commands. NATIVE-GENERATOR-ACCEPTANCE.md
contains executable Windows transfer and bounded native Debian tests pinned to
the exact image IDs above, enforced AppArmor checks, resource evidence and scoped
cleanup. No VPS command was executed here; maintenance remains the operator's 503.

**Still unresolved:** actual native Netcup image acceptance; Chromium default-
policy sandbox compatibility and historical/font fallback; current CVE scans of
all four final images. No browser removal, dedicated renderer, sandbox-disable
flag, custom seccomp or host policy change is approved by this commit.

Before public launch, also review Nginx same-origin API/BFF route mapping,
production-only DB/R2 identity and credentials, existing mail-recipient fallbacks,
provider activation, backup restore and resource capacity. The provided host
DNS/HTTPS/firewall/backup evidence is operator-supplied, not independently tested
by production access. Production workers stay disabled; opening maintenance or
enabling workers requires separate approval. Do not roll back DB migrations
automatically, delete R2 inputs/snapshots, or change TEST deployments.

## Complete reviewed source inventory

Every path below is source, configuration, documentation or a test. Generated
results, archives, certificates and runtime state are excluded. `Phase1` means
approved source; `updated` means the deliberate reviewed changes described above.

| Path | Review origin |
|---|---|
| `apps/api/prisma.config.ts` | integration/P1 |
| `apps/api/scripts/bootstrap-admin.ts` | Phase1 updated |
| `apps/api/scripts/import-artists.ts` | integration/P1 |
| `apps/api/scripts/import-faqs.ts` | integration/P1 |
| `apps/api/scripts/import-testimonials.ts` | integration/P1 |
| `apps/api/scripts/seed-demo-opportunities.ts` | integration/P1 |
| `apps/api/src/app.module.ts` | Phase1 unchanged |
| `apps/api/src/common/managed-worker.ts` | Phase1 unchanged |
| `apps/api/src/config/database-connection.ts` | Phase1 updated |
| `apps/api/src/config/deployment-profile.ts` | integration/P1 |
| `apps/api/src/config/env.ts` | Phase1 unchanged |
| `apps/api/src/config/runtime-policy.ts` | Phase1 updated |
| `apps/api/src/health/health.module.ts` | Phase1 unchanged |
| `apps/api/src/main.ts` | Phase1 unchanged |
| `apps/api/src/modules/artist-collections/collections-prisma.service.ts` | Phase1 unchanged |
| `apps/api/src/modules/auth/auth.service.ts` | Phase1 unchanged |
| `apps/api/src/modules/portfolio-projects/portfolio-commerce.service.ts` | Phase1 unchanged |
| `apps/api/src/modules/promotions/promotion.generator.ts` | Phase1 updated |
| `apps/api/src/modules/promotions/promotions.service.ts` | Phase1 updated |
| `apps/api/src/prisma/prisma.service.ts` | Phase1 unchanged |
| `apps/web/app/health/live/route.ts` | Phase1 unchanged |
| `apps/web/app/health/ready/route.ts` | Phase1 unchanged |
| `apps/web/next.config.ts` | Phase1 unchanged |
| `deployment/vps/.gitignore` | Phase1 unchanged |
| `deployment/vps/CHROMIUM-SANDBOX.md` | Phase1 unchanged |
| `deployment/vps/ENVIRONMENT.md` | Phase1 updated |
| `deployment/vps/FINAL-REVIEW.md` | Phase1 unchanged |
| `deployment/vps/GENERATOR-INTEGRATION.md` | integration/P1 |
| `deployment/vps/IMAGE-LOCK.json` | Phase1 unchanged |
| `deployment/vps/IMPLEMENTATION-REPORT.md` | Phase1 unchanged |
| `deployment/vps/INTEGRATION-REVIEW.md` | integration/P1 |
| `deployment/vps/NATIVE-GENERATOR-ACCEPTANCE.md` | integration/P1 |
| `deployment/vps/NATIVE-SANDBOX-REVIEW.md` | Phase1 unchanged |
| `deployment/vps/POSTGRES-TLS-HANDOFF.md` | Phase1 unchanged |
| `deployment/vps/PRODUCTION-OPERATOR.md` | integration/P1 |
| `deployment/vps/README.md` | Phase1 updated |
| `deployment/vps/api.Dockerfile` | Phase1 updated |
| `deployment/vps/api.Dockerfile.dockerignore` | Phase1 unchanged |
| `deployment/vps/api.env.example` | Phase1 unchanged |
| `deployment/vps/bootstrap.env.example` | Phase1 unchanged |
| `deployment/vps/compose.env.example` | Phase1 unchanged |
| `deployment/vps/compose.production.yml` | Phase1 unchanged |
| `deployment/vps/compose.smoke.yml` | Phase1 unchanged |
| `deployment/vps/healthcheck.cjs` | Phase1 unchanged |
| `deployment/vps/migrate.cjs` | Phase1 unchanged |
| `deployment/vps/migration-url.cjs` | Phase1 updated |
| `deployment/vps/migrator.env.example` | Phase1 unchanged |
| `deployment/vps/prisma.config.ts` | Phase1 unchanged |
| `deployment/vps/prune-runtime.cjs` | Phase1 unchanged |
| `deployment/vps/sandbox-review/namespace-candidate.rules.json` | Phase1 unchanged |
| `deployment/vps/sandbox-review/native-evidence.json` | Phase1 unchanged |
| `deployment/vps/sandbox-review/ns-probe.c` | Phase1 unchanged |
| `deployment/vps/sandbox-review/prepare-profile.cjs` | Phase1 unchanged |
| `deployment/vps/sandbox-review/probe.Dockerfile` | Phase1 unchanged |
| `deployment/vps/sandbox-review/probe.Dockerfile.dockerignore` | Phase1 unchanged |
| `deployment/vps/sandbox-review/profile.test.cjs` | Phase1 unchanged |
| `deployment/vps/sandbox-review/provenance.docker-29.10.2.json` | Phase1 unchanged |
| `deployment/vps/sandbox-review/provenance.pending.json` | Phase1 unchanged |
| `deployment/vps/test/api.env.example` | Phase1 unchanged |
| `deployment/vps/test/bootstrap.env.example` | Phase1 unchanged |
| `deployment/vps/test/build-with-mock.cjs` | Phase1 unchanged |
| `deployment/vps/test/compose.env.example` | Phase1 unchanged |
| `deployment/vps/test/context-audit.cjs` | Phase1 unchanged |
| `deployment/vps/test/database.cjs` | Phase1 updated |
| `deployment/vps/test/init.sql` | Phase1 unchanged |
| `deployment/vps/test/inspect-images.cjs` | Phase1 unchanged |
| `deployment/vps/test/migrator.env.example` | Phase1 unchanged |
| `deployment/vps/test/native-promotions.cjs` | integration/P1 |
| `deployment/vps/test/profile-database-probe.cjs` | integration/P1 |
| `deployment/vps/test/rendering.cjs` | Phase1 updated |
| `deployment/vps/test/run-linux.cjs` | Phase1 updated |
| `deployment/vps/test/run-native-integration.cjs` | integration/P1 |
| `deployment/vps/test/run-sandbox-smoke.cjs` | Phase1 unchanged |
| `deployment/vps/test/sandbox-smoke.cjs` | Phase1 unchanged |
| `deployment/vps/test/signal-fixture.cjs` | Phase1 unchanged |
| `deployment/vps/test/source-fingerprint.cjs` | Phase1 unchanged |
| `deployment/vps/test/tls-postgres.Dockerfile` | Phase1 unchanged |
| `deployment/vps/test/tls-postgres.sh` | Phase1 unchanged |
| `deployment/vps/test/unit.cjs` | Phase1 updated |
| `deployment/vps/test/verify-local.cjs` | Phase1 updated |
| `deployment/vps/validate-web-build.cjs` | Phase1 unchanged |
| `deployment/vps/web.Dockerfile` | Phase1 unchanged |
| `deployment/vps/web.Dockerfile.dockerignore` | Phase1 unchanged |
| `deployment/vps/web.env.example` | Phase1 unchanged |
| `scripts/test/export-all-artist-qr-cards.test.cjs` | Phase1 unchanged |
