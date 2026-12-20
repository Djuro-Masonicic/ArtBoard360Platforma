# N3.7.R2 final application handoff: NO-GO

20 December2026. **Local targeted source remediation / measured upload functional
qualification PASS. Unrestricted public launch NO-GO.** Upload content/privacy/
retention and security disposition/native-host gates remain open. Local acceptance
alone does not establish production readiness or authorize Monday cutover.

No push, merge, VPS access, provider call, production credential/DB/object access,
shared TEST change, real mail/payment, worker activation or deployment. Source
expansion stopped at material content/storage/business-limit decisions. No
quarantine redesign, arbitrary source-image pixel limit or eager object deletion.

## Exact source and image identities

Branch `feat/observability-analytics`, isolated worktree
`.data/observability-analytics`. Protected R1 commit
`d0cbafea9756f5bc4ddcb39daae861a0049e18b7` unchanged.

Local R2 implementation commits:

- `94d1cf98e2dca8e313a18f708c833cbc4d5cdac7`: VPS upload admission/content checks,
  BFF bounds and csv-parse7.0.2;29 paths.
- `bf11baf`: exact pure shared profile parser Docker build allowlist correction.
- **Built final source** `2cff3b18d1351f57b4d8cb555d45f2141404ed2c`: pre-buffer
  authentication/ownership for saved portfolio multipart aliases.

**32 distinct source/config/test paths** against R1, not an unrelated feature
sweep. Exact inventory in `deployment/vps/results/n37-r2/preservation-and-source-review.json`.
No schema/migrations, payment/AllSecure/billing logic, renderer/font/output/layout,
worker queue/lease/quota/fencing, Railway or Vercel configuration changed. Dependency
changes are confined to API csv-parse manifest+lock entries6.2.1->7.0.2. No real
ENV, credentials, certificates, generated image/tar/scan output or test DB staged.

Unique release **`artboard-phase1-f6fba2c9e3`**; source fingerprint
**`6d443ad5c179e2a33186d8c1a3de5bb24f47fd0ebd4e0951545d9bab4eafe070`**.
Build receipt `deployment/vps/results/build-receipts/artboard-phase1-f6fba2c9e3.json`.
Public API/site build origins both https://artstudio360.me; public payment key
empty. Documentation-only final commit does not change the source fingerprint;
its SHA is recorded in the final Git handoff separately from the built source.
Do not replace the built-source identity with that documentation commit silently.

| Final image | Immutable linux/amd64 image ID |
|---|---|
| api | `sha256:3f2507e281f072c3acbb06dc0040f8516269cfad520848ac836f1739135e7842` |
| web | `sha256:2d562edeebf6a75a5c2bdf1a7428225fc5249bfa3660e598922bdccdbca33c6b` |
| migrator | `sha256:423c83f48ad93347bc6a3abb513992f1846f7d4c3ae7697499d3400576c19561` |
| bootstrap | `sha256:bc2bb6dccea65646973704ae460025f9b0698341eb00c5bd4599e1c9efc0348b` |
| render-smoke | `sha256:dcec4d46b61723feecaa0c010396cd910e9d5fdf1ad6dde9419a6a5f37e4568e` |

The receipt also records disposable PostgreSQL and source-tests image identities;
those are not final transfer images. No combined transfer archive was exported:
**archive size/SHA256 NOT ISSUED**, because critical launch acceptance is NO-GO.
Per-image tar exports for offline scanning are not transfer/deployment bundles.

## Implemented scope and measured tests

API/Web per-process admission before buffering, aggregate byte/count/part bounds,
abort-aware RAM cleanup,120s parser/body deadlines, safe503 Retry-After responses;
pre-buffer owner/auth checks for four saved-portfolio upload aliases; source size/
byte signatures; no extra Buffer copy; PDF attachment metadata;20s per Put attempt.
Controls are exact-VPS only; unset TEST uses original behavior and explicit invalid
profiles fail closed. Both legitimate file counts and native rendering untouched.

Complete route matrix, exact defaults, observations, limitations and source map:
[UPLOAD-REVIEW](UPLOAD-REVIEW.md). User-visible/business restrictions were not
silently added. Operational timeout/concurrency changes are documented in the
[production ENV contract](../../deployment/vps/ENVIRONMENT.md), including slow
clients, per-process scope and matching Web/edge limits when changing defaults.

Actual final-image evidence:

- All28 files at10MiB each:293,607,877-byte HTTP submission201; concurrent three
  =>201/503/503. Revision25 full files201. Guest33x1MiB200; Web/API editor64x1MiB200.
- Unauthorized guarded uploads401 before oversized body, missing revision token410,
  foreign saved portfolio404 before buffer; foreign profile404/no mock write.
- Chunked field/part count rejection, aggregate/per-file oversize, partial abort
  then successful recovery. HTML-as-PNG400 before write.81M-pixel normalizer
  refusal, malformed/truncated normalization refusal; renderer overlaps max upload.
- Web10,000 fields and300,000 tiny file parts rejected400, no OOM; still not a
  streaming part-count filter. Original format/max-resolution worst-case matrix,
  real network/provider timeouts, entire slow120s deadline and sustained public
  load not certified.
- New upload tests: **7 compiled API +3 Web helper PASS**. **22 compiled lifecycle
  PASS**, no failed/cancelled/skipped tests. The intentional drain-failure test
  emits a safe failure event and passes; it is not a hidden suite failure.
- API process peakRSS808,312,832 bytes during synthetic combined run; API cgroup
  peak759,779,328/PIDs25; Web primary peak372,989,952/PIDs18, separate part probe
  peak551,616,512/PIDs18. Different accounting; no worst-case SLA/capacity claim.

Evidence: `.data/artboard-security-79071fab-1350-4f46-9a93-26695594b978/`,
`.data/artboard-parts-f3f0bb31-9520-4417-a59f-a872d431cf00/` and
`deployment/vps/results/n37-r2/actual-regressions.json`. Actual parsers/compiled
services/disposable TLS PostgreSQL, mocked storage+mail only, no code overlay.
Fixtures/owned networks and containers removed; evidence preserved privately.

## Full-pipeline result and justified evidence reuse

R2 intermediate `artboard-phase1-868af0f34f` completed all45 existing isolated
`run-linux.cjs --native-only --production-origins` commands exit0. Source included
the upload wrapper/BFF/csv fixes; this was a real rebuild and Linux execution,
not a reused R1 claim. It covers canonical profile/TLS matrix across both Prisma
clients/migrator/bootstrap, input/CLI/dependency/browser-free checks, unit suite,
health/DB outage/restart, native SVG/Portfolio/Guest/QR rendering.

Measured output on that run:31 Generator variants/51 palettes/**409 slides**,
1080x1440,26,570,142 PNG bytes,49,704ms,403,208KiB maxRSS, cancellation PASS,
zero browser lookups; Portfolio456,472-byte PDF/5preview pages;
Guest69,312-byte PDF/4preview pages;12QRcards/2decoded formats/1,396aliases PASS.
These are functional assertions, not universal manual visual certification.

Final owner-guard correction rebuilt all final identities using safe cached layers.
Comparison of461 compiled/asset files against successful intermediate found only
six changed outputs:guard/controller/module JS and their three maps. Native
renderer/worker/PDF/QR/font/assets unchanged. Consequently unchanged rendering
results are **input-hash-supported reuse**, not falsely labelled tests rerun on a
new ID. New actual-image upload/owner/AppModule/service/SQL tests and22lifecycle
tests run on final IDs, final component inspection and fresh final-five scans.

Earlier R1 broader activation/admin/browser/fault/restore evidence remains R1
identity evidence; it is not retagged as a new final-image run. No unrelated UI,
authentication design or database change is justified by this upload patch.

Retained unsuccessful evidence: initial Web build lacked the pure parser allowlist
(fixed narrowly); first upload probe exposed auth-after-buffer (fixed); harness
expected413 for oversized text but existing Nest returns400 (assertion corrected,
not dropped); initial compressed81M fixture exceeded1MiB (replaced with valid
253,657-byte compressed fixture). No resource limit/security policy relaxation
was used to obtain PASS. Final successful evidence is separately identified.

## Security scan and native SBOM result

**All five exact final IDs scanned** with pinned Trivy0.77.0 and unchanged current
DB dated2026-12-20T07:12:13Z; network-none offline scan, no suppressions, full
vulnerability+secret JSON and CycloneDX. Completion exit0 is not security PASS.
Each final image still reports **1 CRITICAL +9 HIGH rows /7 unique CVEs**. API,
migrator,bootstrap,smoke have110MEDIUM/97LOW/10UNKNOWN; Web104/89/10. Secret
scanner findings0, not a proof that every possible secret form is impossible.

`csv-parse`7.0.2 installed in all four relevant images; CVE-2026-85063 absent
from all scans and prototype/import regression passes. Full vendor version,
fixed-release, runtime data-flow, mitigation and residual-risk assessment for
all seven HIGH/CRITICAL issues: [CVE-REACHABILITY-R2](CVE-REACHABILITY-R2.md).
Debian zlib/MiniZip component exclusion is distinguished from six unpatched,
workflow-mitigated OS findings. No binary-absence-only non-reachability claim.
Native Sharp/libvips runtime inventory/hash and `ldd` supplement CycloneDX; static
Skia supplier/version/provenance coverage remains incomplete and explicitly open.

External scan/evidence directory:
`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n37-r2-artboard-phase1-f6fba2c9e3-20261220T145749Z`.
`scan-records.json` binds each scan-only input archive SHA256 to image ID;
`scan-summary.json` binds full reports/SBOM hashes. Scanner DB refresh is needed
after its NextUpdate2026-12-21T07:12:13Z before later launch assessment.

## Preserved baseline and stop boundary

Verified original main `9b6c2663d8f51fb49a905fa3ddedb7cdd37999be`, approved
Phase1 `ad09c1caeb632b973d41246386867a32265b0f5e`, frozen fallback
`e37fa9c2ed434714bccc0376fd6da44ab000dd59`; no edits/commits there.
All R1 receipt image tags still resolve to original exact IDs. R1 archive remains
519,246,848 bytes, SHA256
`4ebdeb92f4f9342ee7489ba933871b917e87c6885cf5abff034f476295a7fbf0`.
Old evidence/runbooks retained, no prune/overwrite/deletion of images or archives.

**Blockers requiring decision/closure, not further silent source expansion:**

1. Public signed PUT bypass of byte validation/size binding.
2. Publicly addressable original submission PDFs and source-content policy.
3. Failed batches retain unreferenced public objects; reference-safe coordinated
   cleanup/abuse/retention decision, not an unsafe eager delete.
4. Universal original validation/pixel policy, raw JSON/edge/private-media controls
   and complete native codec supply-chain coverage not established.
5. Security-owner disposition/patching of remaining seven scanner IDs.
6. Actual native Netcup acceptance, real provider/ingress/privacy policy and
   worst-case capacity; local Docker Desktop/WSL does not substitute for them.

[UPLOAD-LAUNCH-DECISION](UPLOAD-LAUNCH-DECISION.md) records options and minimum
closure tests. [Operator/native handoff](../../deployment/vps/N37-R2-NATIVE-ACCEPTANCE.md)
is explicitly blocked: no artifact transfer, deployment, production migration,
worker activation or public cutover. Maintain503 through the DevOps-controlled
process. A local source/documentation commit is preservation for review only.
