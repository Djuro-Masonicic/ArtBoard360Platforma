> **Historical report ? superseded for deployment.** The approved current release is browser-free. Browser installation, custom seccomp candidates, browser ENV and Chromium acceptance instructions in this document must not be applied. Use RELEASE-ACCEPTANCE.md, ENVIRONMENT.md and NATIVE-GENERATOR-ACCEPTANCE.md. Historical findings remain unchanged below.

# ArtBoard360 — Phase 1 final review

19.12.2026. Branch `infra/vps-phase1`, baseline
`e67816071aeaa48051ba2422a2761fab82c8d980`. Only the existing isolated worktree was
changed. No commit, push, merge, deployment, VPS/real DB/R2/mail/payment operation
or host security change. This supersedes the earlier report's final inventory and
verdict, not its historical evidence.

## 1. Executive summary

**Recommend approval to commit this isolated preparation package, with explicit
conditions; do not authorize deployment or public launch on that basis.** Targeted
review found and fixed shutdown races, a production environment normalization gap,
DB URL override validation, password input handling and test evidence/cleanup gaps.
All four final images were rebuilt. API/Web/database/native smoke passed on Linux;
20/20 Linux unit tests and 61/61 local regressions passed. Chromium remains BLOCKED.
Vulnerability scanning is NOT RUN because the installed scanner requires login.

Native addendum: operator evidence reproduces namespace EPERM on Debian13.8.
Exact daemon29.10.2/d47b472 source resolves to seccomp v0.3.0. Four-rule/full-JSON
review candidates and positive/negative probes are prepared, **not applied**.
Native Chromium remains NOT RUN; possible subsequent chroot denial prevents any
claim that the namespace candidate fully solves rendering. See
[native review](NATIVE-SANDBOX-REVIEW.md).

## 2. Chromium root cause investigation

Playwright **1.64.1**, managed revision **1248**, actual browser
**Google Chrome for Testing 156.0.8078.4**. API image is Debian 12, Node 22.24.0,
linux/amd64. Binary and `chrome_sandbox` helper are root-owned 0755. Real launch
uses `chromiumSandbox:true`; captured arguments contain no sandbox-disabling flag.
The failed profile is correctly created under writable /tmp. The fatal error is
`No usable sandbox!`, not a missing executable/font or read-only profile error.

Local Docker Engine 29.1.3/Desktop/WSL2 kernel 6.6.87.2 reports built-in seccomp.
Under the production constraints: UID999/GID987, NNP1, CapEff0, Seccomp2,
`unshare --user --map-root-user true` fails EPERM. The non-setuid helper plus NNP
offers no privileged fallback. This establishes unavailable sandbox prerequisites.

## 3. Confirmed facts and unconfirmed hypotheses

**Confirmed:** namespace creation denied, namespace quota 31181, AppArmor module
disabled (N), no AppArmor restriction sysctl, correct executable/helper ownership,
writable tmpfs, actual sandboxed launch fails. The generic Chromium AppArmor hint
does not identify this host's cause. No --no-sandbox/privileged/SYS_ADMIN/unconfined
profile, host networking/socket or sysctl change was used.

**Strong hypothesis:** built-in seccomp namespace rules with dropped capabilities.
Exact compiled daemon-profile extraction and syscall attribution were not obtained;
upstream Moby source is supporting context, not proof of the sole denying layer.
WSL-specific additional restrictions remain possible locally. The operator now
reports native Debian13.8 host-userns PASS and Docker-userns EPERM under matching
core constraints, AppArmor docker-default enforce. The native29.10.2 source mapping
is now confirmed: daemon d47b4722349508a1cdad9fe684a649feedec33de imports seccomp
v0.3.0 at profiles4b8214fc4971e06172938a1f1554ccff6647ee80. Bounding=[] omits
namespace allowances; this is a source-level seccomp blocker consistent with the
observations, not proof of exclusive runtime causality. Missing audit messages do
not exonerate AppArmor. No agent VPS access; actual native Chromium remains NOT RUN.
See [native evidence, provenance and exact proposal](NATIVE-SANDBOX-REVIEW.md).

## 4. Proposed Chromium sandbox strategy

The actual unchanged, credential-free Chromium smoke still needs separate native
host authorization. Exact-source full profiles now exist as review artifacts:
all60 baseline groups preserved plus four exact clone/unshare argument rules, or
one unshare-only rule for attribution. clone3 remains ENOSYS; setns and unrelated
permissions are not added. No custom profile has been applied. Compatibility ABIs,
compiled BPF and a possible subsequent chroot denial remain review/test gates.
User namespace sandbox is the intended Chromium mechanism, not a substitute for
Docker policy. A separate renderer without DB/storage/mail/payment credentials is
the stronger long-term isolation option if exceptions are necessary, with greater
operational scope. The linked investigation compares A/B/C/D, compatibility and
kernel attack surface. No custom security policy was applied.

## 5. VPS disposable Chromium smoke

[Exact commands and test contract](CHROMIUM-SANDBOX.md#disposable-smoke--commands-for-a-later-approved-vps-session).
`test/sandbox-smoke.cjs` runs via stdin in the approved API image: network none,
no ENV/mounts/DB/application imports, same UID/caps/NNP/readonly/tmpfs/resources,
real HTML screenshot, launch-argument checks, chrome://sandbox and renderer
namespace/seccomp evidence. Missing evidence cannot count as PASS. The runner
uses random task names, verifies scoped cleanup and records raw status/output.
The local full test returned **1**, before screenshot, as expected from the
confirmed sandbox failure. Operator-supplied native namespace tests fail EPERM;
actual native Chromium and all new-policy runtime tests remain **NOT RUN**.

## 6. Final code review findings

All tracked modifications and all untracked source/config/test files in section
16 were reviewed. References below are current lines (the issue is fixed there
unless marked open). Severity and gate indicate impact before correction.

| ID / severity | File:line, scenario and correction | Gate/status |
|---|---|---|
| F1 P1 | `apps/api/src/health/health.module.ts:7`, `common/managed-worker.ts:4`, `modules/promotions/promotions.service.ts:149`, `modules/portfolio-projects/portfolio-commerce.service.ts:64`: SIGTERM during async readiness/claim could start more work. Synchronous pause, post-await checks and rollback after interrupted claim update added | M10/public, fixed; race/rollback tests |
| F2 P1 | `modules/promotions/promotions.service.ts:173`: pending heartbeat could overlap READY finalization. Clear timer and await the one pending heartbeat before finalization, also in finally | M10/public, fixed; controlled heartbeat test |
| F3 P1 | `config/runtime-policy.ts:7`: raw APP_ENV interpretation differed from existing normalized production resolver, potentially allowing seed default. Uses same resolver now | M9/startup, fixed; whitespace/empty production tests |
| F4 P1 | `config/database-connection.ts:4` and `:12`: URL query could replace user/port/options or TLS config after target validation; malformed URL error could retain input. Reject all raw query/fragment overrides; safe parser error | M9, fixed; adapter/native input tests |
| F5 P2 | `scripts/bootstrap-admin.ts:25` and `:37`: stat/read race, symlink/FIFO input and indefinite stdin. Check opened no-follow/nonblocking descriptor, bounded read, 15s stdin EOF deadline | M9, fixed; file/permissions/symlink/size/deadline tests |
| F6 P2 | `config/runtime-policy.ts:18`: accepted drain120s exceeded Docker grace75s. VPS maximum60s leaves15s margin; legacy maximum unchanged | M10, fixed; timeout config test |
| F7 P2 | `deployment/vps/test/run-linux.cjs:63`: failure reading logs could skip cleanup. Independent finally cleanup now preserves nonzero result | Verification, fixed |
| F8 P1 | `deployment/vps/test/run-linux.cjs:27`, `test/source-fingerprint.cjs:3`: image reuse did not establish source identity. Added source+image-ID receipts and stale-source rejection | M8 evidence, fixed; final images rebuilt |
| O1 P1 | `promotion.generator.ts:35`, `api.Dockerfile:34`: local sandbox and operator native namespace failure. Exact-source namespace proposal prepared, not applied; chroot/LSM and actual native browser still unresolved. Keep worker false | Generator M10/public, open |
| O2 P1 | `compose.production.yml:7`, image pipeline: no completed vulnerability scan/current CVE assessment | Public release gate; scanner login unavailable |

Paths without full prefixes in F2–F6/O1 are under `apps/api/src`, except bootstrap
under `apps/api/scripts` and deployment Dockerfiles. No dependency/schema/migration,
renderer layout, snapshot, quota, billing or payment business logic was changed.

## 7. Corrections and evidence boundaries

Only the narrow changes above were made. Existing fixture checks were extended
instead of replacing runtime evidence with static assertions. One initial heartbeat
test had an incomplete transaction mock and pending promise; corrected mock passes.
One standalone runner attempt lacked interactive stdin and produced no execution;
the corrected runner now requires a diagnostic record and actual PASS evidence.
These early attempts are not used as success proof. Final API/Web source receipts
match the rebuilt image set; docs are deliberately excluded from image fingerprint.

## 8. Worker shutdown assessment

SIGTERM/SIGINT synchronous barrier stops polling immediately, before async Nest
destroy hooks. A queued microtask cannot start work; readiness/row-lock waits
recheck the barrier. A claim update that completes during shutdown is rolled back
before callback return. A claim/commit already in flight at signal time is tracked
and drained; OS signal delivery and DB commit cannot be made atomically ordered.
No absolute cross-system zero-width race guarantee is claimed.

Single-flight applies within each process. Generator uses SKIP LOCKED, lease token,
four-minute lease, 30s nonoverlapping heartbeat and fenced READY finalization; a
pending heartbeat settles first. Recovery holds the existing advisory transaction
lock, completes the current owner's release, then stops before the next owner.
Both actual Prisma hooks await the shared worker barrier before disconnecting.

Timeout aborts rendering and rejects drain; neither Prisma hook declares a clean
disconnect. Current Nest signal cleanup catches hook rejection and exits1
(`@nestjs/core/nest-application-context.js:223` in the locked dependency). A hung
earlier hook, blocked event loop or failed browser shutdown can still reach Docker
SIGKILL at75s; 30s default /60s VPS cap is headroom, not a termination guarantee.

After abrupt termination, expired processing leases can be reclaimed, attempts are
bounded at3; quota reservations are recovered with existing expiration/locking.
**Not exactly-once rendering:** a lease loss may duplicate computation or create
unreferenced private objects before DB finalization. R2 promotion keys are random
UUIDs (`storage/r2-storage.service.ts:221`), not overwritten fixed slide keys.
Fenced DB finalization prevents stale READY publication; object garbage collection
is a separate existing storage concern. No billing/email is introduced by these
two worker changes. Lifecycle claims are unit/mock tested plus real clean process
stop/restart; fault-injected real multi-worker/R2 lease tests were not run.

## 9. Admin bootstrap assessment

Real disposable PostgreSQL test starts two independent CLI processes for the same
email: exactly one created, one already-exists, one row. Unique P2002 race is
handled; repeating existing admin preserves hash; existing artist email refuses
promotion. Invalid confirmation/config/email/short password/oversized input and
missing CA fail1 with generic output. Mode0600 file succeeds;0644, symlink and
oversize file fail; held-open stdin fails at15s. Password travels through stdin or
protected FD, not argv/ENV/logs. Scrypt helper remains unchanged.

CLI imports no AppModule/provider/worker and performs only intended DB work.
There is no shared cross-table email uniqueness constraint for a simultaneous
new artist registration and bootstrap. Run initial bootstrap before public ingress
and do not race it against account creation; broad auth/schema changes are outside
Phase1. Existing-admin idempotence does not reset passwords or prove operator target
intent. Confirm approved email/target independently before M9.

## 10. PostgreSQL TLS administrator handoff

[POSTGRES-TLS-HANDOFF.md](POSTGRES-TLS-HANDOFF.md) specifies PEM chain, required IP
SAN172.29.10.1, conditional DNS SAN, extensions, protected key/CA paths, lifetime,
rotation, server pg_hba/SSL settings, dummy URLs and two distinct client TLS paths.
API/migrator/bootstrap receive only the public CA at
`/run/artboard-certs/postgresql-ca.crt:ro`. No production keys generated.

Both pg and native Prisma have real positive, wrong-CA and wrong-host tests;
pg plaintext is rejected. Missing CA and raw URL overrides are rejected before
operation. These are sufficient for the reviewed fixture trust/identity contract,
not proof of real VPS IP SAN/expiry/grants, TLS algorithm negotiation or restore.

## 11. Image security and reproducibility

Final rebuilt release tag: **artboard-phase1-ae47c827ba**. All4 images actually
inspected; Debian12/bookworm, Node22.24.0, linux/amd64, intended UID/GID. Exact IDs:

| Image | sha256 ID | Bytes |
|---|---|---:|
| API | 1cdb7df68bcf32d759f92deee2e9fef2a79ebe8a31329ef950fb8ba5b308784e | 1033968987 |
| Web | b5045243e05db15183f3daa1a9cf401bd72b0a75cb70495ba29f2620dea06274 | 425092101 |
| Migrator | 89c222dd4f25a172c5cf38e8e9ae7b3f09778f2a5cb2887da3bf16dcd49d07ad | 770053498 |
| Bootstrap | f85329027c50cb5fce4309163aaaf629be02ce302d5fb4f79154ac130802833e | 770053733 |

Pinned Node base index: `bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070`.
API APT inventory202 entries, Web89, CLI92 each (including trailing inventory line).
Detailed installed versions, OS, npm and browser version are recorded per image.
OpenSSL/CA precede Prisma engine selection; API alone includes browser libraries.
API/Web lack Prisma CLI, TypeScript, tsx and ts-node-dev; migrator/bootstrap retain
build/CLI tools as one-shot images. Node base still includes npm/shell/core utilities;
these are not distroless images, and no further pruning is justified without tests.

Native Canvas/Sharp/PDFKit/PDF.js, both Prisma clients, font/SVG/JSON/CSS assets and
SSR/BFF load correctly without removed tools. No real ENV/key/source-worktree files
found in inspected paths/history; fake-canary context export confirms exclusions.
This is scoped verification, not forensic proof of arbitrary future credential ARGs.

`npm ci` uses unchanged lock, matching browser revision and pinned base digest.
APT repositories, browser download endpoints and Dockerfile frontend are not
fully content-pinned: this is **not a hermetic byte-reproducible build**. Shared
layers mean image sizes should not simply be summed. Record approved release
digests and scanner/SBOM output for later release control.

**CVE scan: NOT RUN.** Installed Docker Scout1.19.0 returned1/login-required for
all4 local images; no authenticated vulnerability database result, no CVE/severity/
fixed-version findings can be asserted. No scanner installed or dependencies
upgraded. This is an explicit missing release-security check, not zero findings.

## 12. Compose final review

Existing external `artboard-prod`; no host PostgreSQL/Nginx managed here. API/Web
bind only127.0.0.1:4000/3000. Nonroot999:987 /997:986, readonly rootfs, capsALL
dropped, NNP, init, bounded writable tmpfs/state and readonly CA; no socket/hostnet.
API3GiB/2CPU/256PID/shm512m/tmp768m; Web1.5GiB/1.5CPU/128PID/tmp128m;
migrator768MiB/.5CPU/128PID/tmp128m; bootstrap256MiB/.5CPU/64PID/tmp32m.
MemorySwap=Memory gives no extra swap; native/tmpfs/shm count toward cgroup memory.
These are initial limits, not a load-tested VPS capacity guarantee.

Runtime services restart unless-stopped; healthcheck marks unhealthy, which Docker
alone does not automatically restart. Web dependency health gates startup only.
Live/ready are generic; DB outage gives live200/ready503, not provider availability.
State mounts require existing0700 numeric ownership; ENV read by controlled root
Compose process, not widened to app users. Profiles prevent accidental CLI startup;
one-shots restart=no. Stop grace75s aligned to drain cap60s.

**Logging:** portable explicit json-file10m x3 was initially chosen for predictable
bounded per-container retention, not because local driver was inadequate. Known
host default is local20m x5. Recommend using that reviewed host default at a later
approved deployment edit for consistent rotation/compression, after checking log
collector compatibility and disk budget. Current override is bounded and valid;
it remains unchanged here. Neither driver redacts secrets; existing application
audit/recipient policy remains a separate public launch review.

## 13. TEST compatibility assessment

Railway/Vercel config, old Dockerfiles, root Compose, package manifests/lock,
schema/migrations, GitHub billing workflow and payment/mail/storage implementations
unchanged. No new required TEST ENV. APP_ENV=staging keeps auto-seed, workers=true,
intervals2s/60s, old Chrome search and sandbox=false default; Prisma outside VPS
returns the same raw connectionString. Normalized production seeding is deliberately
fail-closed. Graceful shutdown is a shared intentional behavior improvement.

VPS-only tracing is conditional; legacy/VPS artist QR rewrite both regression-tested.
R2 aliasing and1396 media mappings, both QR formats, image quality and immutable
snapshot handling retain baseline behavior. No real service was contacted; this is
code/unit/render compatibility evidence, not a live Railway/Vercel e2e sign-off.

## 14. Final tests and exit codes

All outputs under ignored `deployment/vps/results/`, no secrets from real systems.

| Command / component | Exit and result | Evidence |
|---|---|---|
| `node test/verify-local.cjs` (paths relative to deployment/vps) | 0; API tsc, Web noEmit,19pass/1Linux-only skip,61 regressions,native render | `local-1797668497787/results.json` and5 logs |
| `node test/run-linux.cjs` final full rebuild | **1**; command3 build0; command31 Chromium1; other32commands0 including cleanup33 | `artboard-phase1-ae47c827ba/commands.json` |
| Linux DB/bootstrap/TLS | 0; all34migrations,two clients,non-super role,concurrent CLIs and bounds | command12 |
| Linux worker/policy/bootstrap/health units | 0;20pass,0skip | command13 |
| Linux native rendering | 0; PDF456472B,5previewpages,12QRrenders,2NoCoverdecode,1396aliases; maxRSS336648KiB | command15 |
| Runtime permissions/resources/SSR/BFF/outage/restart | 0; readonly,UID/state0700,memory/swap/caps,SSR200,BFF401,live200/ready503 | commands14,16–30 |
| `node test/inspect-images.cjs artboard-phase1-ae47c827ba` | 0;all4 images/assets/history/dependency checks | `image-inspection/` in final run |
| `node test/context-audit.cjs` | 0; actual API/Web context canaries/exclusions; repeated after native addendum | `context-a31a1d6f0014cd34`,3,889,664 /58,912,256B (earlier562b3fac961f4692 same) |
| `node test/run-sandbox-smoke.cjs artboard-api:artboard-phase1-ae47c827ba` | **1**,namespace EPERM and real No usable sandbox; scoped cleanup verified | `artboard-sandbox-55105fdd0a9e/result.json`,cleanup.json |
| `docker scout cves ... local://<four final images>` | 1 each; scan NOT RUN/auth required | final run scanner-results.json and4logs |
| `node --test deployment/vps/sandbox-review/profile.test.cjs` | 0;5 static provenance/strict flags/base-preservation tests; not BPF or runtime compatibility proof | `sandbox-review/profile-tests.log` |
| `docker build -f deployment/vps/sandbox-review/probe.Dockerfile --output type=local,... deployment/vps/sandbox-review` | 0; static linux/amd64 diagnostic compiled; no execution or policy application | `sandbox-review/probe-build.log`,probe-binaries/ |
| Six local default-profile diagnostic invocations | 0 each; expected EPERM for userns clone/unshare,setns,mount,bpf and ENOSYS for clone3 | `sandbox-review/local-default-probes.json`; no custom profile applied |

Earlier run504535c991 also built/passed DB/runtime and failed Chromium; it is
historical. Final runae47c827ba rebuilt after strengthening sandbox evidence checks.
Source receipt hash `03cc263fded113ddc063e86854a0398493216385894509a95e3eb596793f0f93`
and all image IDs are recorded; no old-image result substitutes for changed source.
Task-only containers/networks/volumes removed; existing pgadmin and AllSecure test
containers remain running. No global prune; images/cache/evidence retained.

The native addendum changes only docs and a sandbox-review subdirectory excluded
from both application Docker contexts. Application source/image fingerprint stays
unchanged; no application-image rebuild is required for these review artifacts.
The standalone probe has its own compile-only Dockerfile. New-policy kernel tests
are deliberately NOT RUN, not marked PASS by static tests or compilation.

## 15. Remaining priorities

| Priority | Remaining item | Gate |
|---|---|---|
| P0 | No new unresolved P0 found in this scoped review; real target/secret/privilege verification is still mandatory | M9 operator gate |
| P1 | Sandbox blocked; no native Debian test or approved namespace strategy | Generator M10/public |
| P1 | No completed CVE scan; no real CA/SAN/grants/backup-restore proof | Public release / M9 respectively |
| P1 | Earlier public gates: ingress/proxy/CSRF, provider/email recipient/delivery, production payments/R2 separation, upload/render load budget | Public, not tested/activated here |
| P2 | At-least-once render/orphan media lifecycle; bootstrap vs concurrent registration requires controlled setup window; logging override differs from host | Operational planning; no business refactor |
| P3 | Hermetic APT/browser supply chain, SBOM/patch cadence; smaller CLI images if needed later | Release maintenance |

## 16. Final inventory for a future commit

72 files:11 modified and61 new, including this report and native review artifacts. Source/test/config/docs only;
no .env secrets, generated results, certificates, build outputs or runtime config.
All new paths are included in the review, not only tracked diff. Exact list:

| Status | File |
|---|---|
| Modified | `apps/api/src/app.module.ts` |
| Modified | `apps/api/src/config/env.ts` |
| Modified | `apps/api/src/main.ts` |
| Modified | `apps/api/src/modules/artist-collections/collections-prisma.service.ts` |
| Modified | `apps/api/src/modules/auth/auth.service.ts` |
| Modified | `apps/api/src/modules/portfolio-projects/portfolio-commerce.service.ts` |
| Modified | `apps/api/src/modules/promotions/promotion.generator.ts` |
| Modified | `apps/api/src/modules/promotions/promotions.service.ts` |
| Modified | `apps/api/src/prisma/prisma.service.ts` |
| Modified | `apps/web/next.config.ts` |
| Modified | `scripts/test/export-all-artist-qr-cards.test.cjs` |
| New | `apps/api/scripts/bootstrap-admin.ts` |
| New | `apps/api/src/common/managed-worker.ts` |
| New | `apps/api/src/config/database-connection.ts` |
| New | `apps/api/src/config/runtime-policy.ts` |
| New | `apps/api/src/health/health.module.ts` |
| New | `apps/web/app/health/live/route.ts` |
| New | `apps/web/app/health/ready/route.ts` |
| New | `deployment/vps/.gitignore` |
| New | `deployment/vps/CHROMIUM-SANDBOX.md` |
| New | `deployment/vps/ENVIRONMENT.md` |
| New | `deployment/vps/FINAL-REVIEW.md` |
| New | `deployment/vps/IMAGE-LOCK.json` |
| New | `deployment/vps/IMPLEMENTATION-REPORT.md` |
| New | `deployment/vps/NATIVE-SANDBOX-REVIEW.md` |
| New | `deployment/vps/POSTGRES-TLS-HANDOFF.md` |
| New | `deployment/vps/README.md` |
| New | `deployment/vps/api.Dockerfile` |
| New | `deployment/vps/api.Dockerfile.dockerignore` |
| New | `deployment/vps/api.env.example` |
| New | `deployment/vps/bootstrap.env.example` |
| New | `deployment/vps/compose.env.example` |
| New | `deployment/vps/compose.production.yml` |
| New | `deployment/vps/compose.smoke.yml` |
| New | `deployment/vps/healthcheck.cjs` |
| New | `deployment/vps/migrate.cjs` |
| New | `deployment/vps/migration-url.cjs` |
| New | `deployment/vps/migrator.env.example` |
| New | `deployment/vps/prisma.config.ts` |
| New | `deployment/vps/prune-runtime.cjs` |
| New | `deployment/vps/sandbox-review/namespace-candidate.rules.json` |
| New | `deployment/vps/sandbox-review/native-evidence.json` |
| New | `deployment/vps/sandbox-review/ns-probe.c` |
| New | `deployment/vps/sandbox-review/prepare-profile.cjs` |
| New | `deployment/vps/sandbox-review/probe.Dockerfile` |
| New | `deployment/vps/sandbox-review/probe.Dockerfile.dockerignore` |
| New | `deployment/vps/sandbox-review/profile.test.cjs` |
| New | `deployment/vps/sandbox-review/provenance.docker-29.10.2.json` |
| New | `deployment/vps/sandbox-review/provenance.pending.json` |
| New | `deployment/vps/test/api.env.example` |
| New | `deployment/vps/test/bootstrap.env.example` |
| New | `deployment/vps/test/build-with-mock.cjs` |
| New | `deployment/vps/test/compose.env.example` |
| New | `deployment/vps/test/context-audit.cjs` |
| New | `deployment/vps/test/database.cjs` |
| New | `deployment/vps/test/init.sql` |
| New | `deployment/vps/test/inspect-images.cjs` |
| New | `deployment/vps/test/migrator.env.example` |
| New | `deployment/vps/test/rendering.cjs` |
| New | `deployment/vps/test/run-linux.cjs` |
| New | `deployment/vps/test/run-sandbox-smoke.cjs` |
| New | `deployment/vps/test/sandbox-smoke.cjs` |
| New | `deployment/vps/test/signal-fixture.cjs` |
| New | `deployment/vps/test/source-fingerprint.cjs` |
| New | `deployment/vps/test/tls-postgres.Dockerfile` |
| New | `deployment/vps/test/tls-postgres.sh` |
| New | `deployment/vps/test/unit.cjs` |
| New | `deployment/vps/test/verify-local.cjs` |
| New | `deployment/vps/validate-web-build.cjs` |
| New | `deployment/vps/web.Dockerfile` |
| New | `deployment/vps/web.Dockerfile.dockerignore` |
| New | `deployment/vps/web.env.example` |

## 17. Suggested commit message

```text
feat(infra): prepare isolated VPS runtime with verified TLS and safe lifecycle

Add Debian images, locked Compose, explicit migrator/admin bootstrap and health.
Validate production targets, drain workers before Prisma disconnect and retain
legacy TEST defaults. Add disposable Linux/TLS/render tests and source receipts.
Document Chromium sandbox blocker, TLS handoff and remaining launch gates.
```

This is a proposal only. Nothing staged/committed/pushed/merged.

## 18. Readiness verdict

| Stage | Verdict |
|---|---|
| Commit approval | **Recommended with conditions**: review this diff/inventory, accept documented blocker and scanner gap; keep Generator disabled. A source commit is not a production safety claim |
| M8 local/image preparation | **READY WITH CONDITIONS**:4rebuilt/inspected images; approved commit/release digests and pending security scan before release approval |
| M9 real migrations/bootstrap | **NOT READY**: actual target/CA/IP-SAN/grants/backup and restore gates not executed or authorized |
| M10 internal app smoke | **READY WITH CONDITIONS** for API/Web/native paths after M9; **BLOCKED** for Generator until sandbox proof on native host |
| Public launch | **NOT READY**: preceding sandbox/security/provider/ingress/data/load gates remain |

Stop here before commit, remote Git operations or deployment. Original main and
production stay on their original commits; all working changes remain isolated.
