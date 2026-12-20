# Phase 1 finalization — browser-free release acceptance

Prepared 2026-12-20 in `.data/vps-generator-integration`, branch
`infra/vps-generator-integration`. **Local preparation PASS; production GO is
withheld.** Native Netcup testing, residual-CVE review and later operational
approval remain required. Nothing was pushed, merged, deployed or run on the VPS.

## Source identity and boundaries

- Original application baseline/main:
  `9b6c2663d8f51fb49a905fa3ddedb7cdd37999be`.
- Approved Phase 1 source/worktree:
  `ad09c1caeb632b973d41246386867a32265b0f5e`.
- Reviewed integration predecessor:
  `9d50a847c6c7fb7a1bdc6135c05f456f061822d6`.
- Native-only checkpoint created first:
  `d0b29dac17d94142a6b1be41ad6185c31e2bfacb`, **44 files**.
- Final security/documentation commit: obtain the immutable full SHA with
  `git log -1 --format=%H` on the reviewed integration branch. The final handoff
  response records it; a commit cannot contain its own Git object hash.
- Complete cumulative reviewed path inventory: [SOURCE-INVENTORY.md](SOURCE-INVENTORY.md).

Main and Phase 1 remain at their original commits; no deployment environment or
credentials were accessed. Schema/migrations, billing/AllSecure business logic,
R2/upload/snapshot architecture, Portfolio/Guest/QR implementation, and live
Railway/Vercel configuration were not modified by this finalization.
Native-only Generator is the explicitly approved behavior change; the same
code can run in TEST without any new mandatory service or ENV variable.
Compatible lockfile security updates affect future builds and were tested here;
the already deployed TEST services were not changed or claimed revalidated live.

## Browser-free contract

New Generator jobs use native SVG renderer revision **14**. The generator has no
browser launch path or HTML fallback. Unsupported old HTML revisions and unknown
future revisions fail explicitly under the worker lock without snapshot mutation.
Existing already-generated READY bytes remain downloadable without re-rendering
or another quota reservation. New production starts empty, with no historic-job
import. Native historical revisions 10–13 remain native where already supported.

Both actual final API/Web root filesystems were inspected and executed nonroot,
read-only, with all capabilities dropped, no-new-privileges and default Docker
seccomp. No Chrome/Chromium executable, managed browser cache, Playwright or
Puppeteer production package, global npm or corepack was found. Runtime build/dev
tools are pruned independently for API and Web; one-shot Prisma CLI stays in the
migrator/bootstrap images. Image histories/configuration and expected font/assets/
Prisma dependencies were inspected too. All four images are linux/amd64 and use
Node **22.24.0**. Development browser comparison/E2E scripts remain outside runtime.

No custom seccomp, privileged container, capability addition, SYS_ADMIN, host
network/IPC, Docker socket mount or host sysctl/AppArmor change was used. The
historical Chromium compatibility gate is **retired by the approved scope**, not
reported as a successful Chromium sandbox test. Old sandbox reports/candidates
remain historical documents and are not deployment instructions.

## Unicode, layout and visual evidence

Alcyone remains the primary Latin font, including regional `Č Ć Š Ž Đ` and `Ś Ź`;
DejaVu Sans regular/bold is the bounded Cyrillic fallback. Font-file hashes and
glyph tables are verified. Upper/lowercase transformations and weights 400–900
are checked against real outline generation, not just character-range guesses.

Accepted text is NFC-normalized. Serbian Cyrillic, mixed Latin/Cyrillic and
Montenegrin Cyrillic `С`/`З` plus U+0301 (and lowercase) are covered. Those acute
sequences have no precomposed NFC code point; the combining glyph anchors and
tracking were corrected without changing font bytes. Detached or other unsupported
combining sequences, emoji, ZWJ/variation selectors, formatting/invisible controls,
NUL and noncharacters receive clear field-specific errors before enqueue/quota
reservation. Tab/line breaks normalize as existing whitespace. XML escaping,
currencies/punctuation, long unbroken words, source titles/descriptions, overrides
and hidden fields are included in negative/positive tests.

All **31 variants / 51 palettes** retain 1080 × 1440 PNG dimensions, crop controls,
artwork counts, palette/branding and ordering rules. Native acceptance generated
**409 slides**, all within the current byte bound, with abort/source-immutability
checks. UI/API/worker share selection rules. The React editor browser test passed
live preview, Cyrillic fallback, pre-request emoji validation, generate/download,
repeat-download and mobile checks: five API requests, zero browser errors.

**Visual parity:** 100 first/last-slide comparisons across all 51 palettes,
including actual final-image PNGs versus browser-rendered preview SVGs with the
same fonts and synthetic images. All passed the predeclared thresholds:
normalized mean absolute channel error <0.02, fraction of channel errors >64
<0.04. Observed maxima **0.00947144** and **0.00546018**. Crop modes, long names,
XML-sensitive text and Cyrillic acute sequences are represented. Browser/network
is development-only; PNG production was network-none in the final API layers.
This is visual regression evidence, not a claim of mathematically pixel-identical
text antialiasing or exhaustive testing of every possible image/input.

Evidence: `.tmp/native-visual-release/visual-results.json`, its 100 SVG/PNG/preview
pairs, and `.tmp/promotion-svg-editor/results.json` (ignored, never committed).

## Final Linux acceptance

Full build/run command, already executed **locally only**:

```powershell
node deployment/vps/test/run-linux.cjs --native-only --production-origins
```

Result: **36 commands, zero failures**, with cleanup of the fixture's own resources.
Public Web constants are the final origin `https://artstudio360.me` and an empty
public payment key. Build-time SSR requests use only the local synthetic API.
Reusing a receipt requires exact source hash, image identities and public build
inputs; these checks are not bypassed for documentation changes.

| Area | Recorded result |
|---|---|
| PostgreSQL | 18.7 disposable fixture, baseline migrations pass |
| Profile/DB security | Canonical vps and unset TEST behavior; malformed/padded/unknown explicit values reject across both clients, migrator and bootstrap; 20 consumer/profile negative cases |
| TLS | Actual pg clients and Prisma native migration path reject missing/invalid/wrong CA, wrong identity/target and plaintext; no trust downgrade |
| Worker/lifecycle | 22 unit tests; drain/cancellation/shutdown/timeout, Prisma shutdown ordering and SIGTERM pass; SQL fixture includes claims/leases/fencing/recovery |
| Native-only inputs/revisions | 9 tests pass; unsupported text precedes transaction, quota reservation and image fetch; unsupported revisions reject; READY redownload stays free |
| Generator | 31 variants / 51 palettes / 409 slides; ordered PNG dimensions/limits, immutability and abort pass |
| Portfolio/Guest/preview | Existing Portfolio PDF 456,472 bytes / 5 preview pages; Guest snapshot/PDF 69,312 bytes / 4 preview pages; external Guest input rejected |
| QR | 12 cards; both formats decoded; 1,396 legacy aliases pass |
| Application regression | 125 tests pass on final Linux dependency tree: Generator crop/layout/quotas and Portfolio CV/all styles/collections/private PDF/cache/planning |
| Runtime health | API/Web healthy; DB outage readiness becomes 503; restart recovery, nonroot/read-only/tmpfs ownership and browser absence pass |
| Packaging | API/Web runtime pruning, both Prisma generated clients, fonts/assets and one-shot CLI dependencies pass |

One initial regression failed because a **test fixture** compared the existing
paged pattern watermark with the old centered export watermark. It also failed
with the old dependency tree; no Portfolio implementation changed. The fixture
now requests the same already-existing pattern policy as paged preview, matching
the separate preview contract test. The final 125-test run passes; initial logs
were retained rather than overwritten.

Evidence under `deployment/vps/results` (ignored):

- `artboard-phase1-98d663397a/commands.json`, command logs and `image-inspection`.
- `native-9c47ed43-db57-440b-a3ca-cbf852e0a4b8/receipt.json`, three independent
  network-none suite logs, resource samples and security constraints.
- `.tmp/linux-regressions-final.log`: 125/125 pass.

Network-none tests used 2 CPU, 1.5 GiB RAM/no container swap, 128 PIDs, 256 MiB
tmpfs and 128 MiB SHM. Generator 409-slide synthetic run: **46.9 s**, process max
RSS **399,360 KiB**; nine Docker samples peaked at 181.29% CPU, 319 MiB, 16 PIDs.
Portfolio/Guest/QR max process RSS **313,632 KiB**; one Docker sample 225.9 MiB,
19 PIDs. Lifecycle completed too fast for samples: **missing measurements**, not
zero resource usage. RSS and cgroup working-set samples are different metrics.
These synthetic WSL2 measurements are not native VPS capacity guarantees.

The host here is Windows Docker Desktop/WSL2 Docker 29.1.3. Its LSM string is
`kernel\0`, **not** a verified native `docker-default (enforce)` result. The
Netcup procedure asserts the latter and must stop if absent. No WSL evidence is
presented as native Netcup acceptance.

## Final image identities / reproducibility

All images are local only; no registry push. Image identity and bytes, not a
mutable tag, determine acceptance. Full IDs include the `sha256:` prefix.

| Target | Final image ID | Bytes |
|---|---|---:|
| API | `sha256:ec26649ce33d98ec3b85c673095869000d5832d6dbe1d0807a9398384847443e` | 196,439,555 |
| Web | `sha256:dcb79a6b7531075fb32b55cd81d3c807f26ce9b76723903e8bb10862dbcba077` | 329,580,994 |
| Migrator | `sha256:018858ab3601f04684730bff2195968e14f41de518fd1bff856f490c3d015384` | 757,580,993 |
| Admin bootstrap | `sha256:b81f3aff2196741d56bb45246d931ad85c679509cbccda826869e57e146b86d1` | 757,581,228 |
| Render smoke | `sha256:2d50922541c2b41fbc24637ecd4324ef3ece2ad3b1f10104b291de8f4a620370` | 196,533,010 |

Source fingerprint:
`49a77ddf34577c3002f01b5e7f3550fc848f9a7aa40bc0d7f6a0a050d79ffaff`.
Build receipt:
`deployment/vps/results/build-receipts/artboard-phase1-98d663397a.json`.
It is local evidence, excluded from Git; retain it with the image bundle. The
fingerprint function/selection rules were not relaxed. Markdown, ENV examples
and application tests are excluded by that existing selection; Docker build
allowlists independently exclude secrets/artifacts. Final documentation edits
therefore do not invalidate the actual source receipt. Any included-source byte
change must require rebuilding and repeating acceptance.

Node base index digest:
`sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e`;
amd64 manifest:
`sha256:3f85f6ebae3420802287ac84c5d8f12390b5b594d1348c23940151ea59a2e3e6`.
apt updates make a future rebuild a **new** image requiring its own receipt,
native acceptance and fresh scan. Do not relabel a later build as these IDs.

## Production contract and operator commands

[ENVIRONMENT.md](ENVIRONMENT.md) contains every service variable, secret/public
classification, build/runtime distinction, allowed values and safe initial
settings. [PRODUCTION-OPERATOR.md](PRODUCTION-OPERATOR.md) contains the exact
build, migration/bootstrap, start/health/stop instructions; those commands are
future operator steps requiring approval, not actions performed by this task.

Key initial contract:

- Public application `https://artstudio360.me`, media
  `https://media.artstudio360.me`; QR `/artboard/umjetnik/<slug>`. Base URL is the
  origin, without appending `/artboard` twice. Web internal API `http://api:4000`.
- External network `artboard-prod`; host Nginx/PostgreSQL unchanged. Containers
  publish only loopback 3000/4000, never PostgreSQL or public renderer ports.
- DB `artboard`, role `artboard_app`, host `172.29.10.1:5432`; strict PEM CA mount
  `/run/artboard-certs/postgresql-ca.crt`, valid IP SAN, chain and identity checks.
  Both Prisma adapters and native migrator enforce the same fail-closed profile.
- R2 `R2_BUCKET_NAME=artboard-prod-public`,
  `R2_PRIVATE_PDF_BUCKET_NAME=artboard-prod-private`; provider credentials only in
  protected runtime config under `/etc/artboard/application`, never Web/build.
- Both managed workers **false**, ADMIN_AUTO_SEED **false**, all billing/payment
  enable flags **false**; no RESEND_API_KEY, no TEST recipient redirect. Configure
  verified Resend senders only in a separately approved provider-enabled step.
- API UID:GID 999:987, Web 997:986, bounded writable state/cache/tmpfs, read-only
  rootfs, all capabilities dropped, NNP/default seccomp. Existing production
  Compose resource limits remain documented; workers require later capacity review.

Independent transfer/native steps are complete copy-paste blocks in
[NATIVE-GENERATOR-ACCEPTANCE.md](NATIVE-GENERATOR-ACCEPTANCE.md):

1. Windows: clean approved commit/source/image/receipt checks; free-space and
   existing-file guards; save/checksum into
   `C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance`, outside OneDrive/Git.
2. Debian: verify archive SHA256 and immutable IDs, default security/network-none,
   browser-free API/Web probes and three offline suites with bounded resources.
3. Evidence review, exact ownership-based container cleanup, maintenance 503
   verification and mandatory STOP. No application secrets/DB/provider access.

`umask 077` and evidence directory 0700 stay intact. Only nonsensitive image
metadata `images.json` becomes 0644 for its individual read-only bind mount;
inspection JS remains 0600 and is passed as public code, not a shared directory.
PowerShell, Bash and embedded JavaScript blocks were syntax-checked locally.
The native block itself was not executed; the VPS was never accessed.

## Security results and remaining gates

Full dependency/version rationale, before/after CVEs, per-finding exposure and
SBOM/report hashes: [SECURITY-REVIEW.md](SECURITY-REVIEW.md).

Fresh lockfile audit has **zero HIGH/CRITICAL**; final language-package scans
also have zero HIGH/CRITICAL. All four final images still report **1 CRITICAL +
9 HIGH** Debian findings each. The CRITICAL is vendor-not-affected for this
Bookworm zlib binary; remaining utility/source-package exposure is documented.
Raw findings are not ignored, and residual-risk approval is outstanding.
Vulnerability and secret scans plus CycloneDX SBOMs completed for all four images;
secret findings zero. That does not certify unknown vulnerabilities absent.

Still required before production GO:

1. Operator review of residual CVEs and a current re-scan if deployment is later.
2. Native Netcup acceptance of **these exact** images, AppArmor and measured
   resource behavior; no host-policy relaxation on failure.
3. Separately approved empty PROD DB migration/bootstrap, real TLS/resource
   identity, restore drill, same-origin Nginx/API/QR routes and controlled app
   smoke under maintenance. The isolated fixture does not prove these real targets.
4. Capacity review and explicit approval before workers, Resend, payments or
   public cutover. Maintenance stays 503 until then.

Rollback during native acceptance removes only recorded temporary containers;
images/evidence remain for review. Later application rollback keeps maintenance,
stops API/Web and selects the previously approved immutable images/config;
never auto-reverses migrations or deletes storage. No destructive host cleanup,
live data changes, security-policy edits or production operations were performed.
