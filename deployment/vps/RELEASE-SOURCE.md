# VPS release source for Development / DevOps automation

`main` remains the Vercel/Railway TEST branch. Do not merge VPS runtime/schema changes back into it as part of this handoff.

The dedicated local source is:

- Branch: `release/vps`.
- Worktree: `C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-release`.
- Reviewed VPS baseline: `bc5cba21614d70ab9b3e426e125d3a5d41eb8c50`.
- Previous release sources: `cb92655a3990ab131ed9b30fd109ea09a5cd5c1b` and `588f0c8680dc86db682f8fdf7a68fd90bb464fb8` (preserved).
- Reviewed TEST/main ancestor: `179f11bc799a0f5ca97d0abcf454390cb284a290`. Its three LIVE verification commits are intentionally excluded from the final VPS source as described below.
- Original main updates `eee2640`, `ffa245c`, `904c7cd` and subsequent fixes `ea33fb7`, `a38549a`, `436378d` are included.

Both `deployment/vps/test/run-linux.cjs` and `deployment/vps/compose.production.yml`, their supporting build files and the required VPS application code are present together here. Copying only these two files to main does not produce an equivalent release.

## Resolved differences

Three conflicts were reviewed: `admin-admission-editor.tsx`, `private-submission-file.tsx`, and `private-file-loader.ts`. The result preserves private delivery queues, cancellation and classified retry, VPS publication recovery, and the new per-image skeleton/cache/error controls. Main's application email action, public metadata, favicon assets, opportunity cards, counters and mobile navigation are retained. The existing VPS analytics/admin routes remain present.

The owner explicitly excluded the 2 EUR LIVE verification feature from VPS. The merge `c6f56cb323a2f9cfe3a1dd018cef81898347729c` is reverted without removing the subsequent shared statistics update. The verification page `/placanje/provjera`, its API/BFF routes, LIVE-specific credentials/configuration, verification billing branches and migration `20261221160000_allsecure_live_verification` are absent from the final VPS source. The feature remains on main for Vercel/Railway. Ordinary VPS sandbox payment behavior and all original security policies are restored exactly to release baseline `588f0c8680dc86db682f8fdf7a68fd90bb464fb8`.

There is no new schema, migration, dependency, deployment-profile, TLS, worker default, or sandbox acknowledgement change relative to that release baseline. The six pre-existing VPS migrations remain. No database operation was performed here: removing an unapplied source migration is not a database rollback. If an operator has independently applied the excluded LIVE migration to a target database, stop for a separate migration-history compatibility review; do not delete migration records or columns. This handoff does not authorize database cleanup.

The latest sync includes the iOS logo-filter correction, native document scrolling for the mobile Generator, and inclusive published-artist counters/search. NSFW catalogue cards expose identity and disciplines with a neutral 18+ placeholder; public list responses omit their media URLs. Landing artwork previews exclude NSFW profiles. Direct profile consent and authenticated admin access keep their existing behavior.

## Shared statistics update

ArtStudio and ArtBoard now use the same `ArtBoardStatsGrid`: neutral figures,
identical two-line labels, four desktop cells and a two-by-two mobile/tablet grid.
The Ministry logo uses the existing black/light or white/dark asset. Both sites
read the same `/stats/artboard` publication counts, including published NSFW
identities while keeping adult landing media hidden. No minimum or plus suffix
is fabricated; unavailable statistics show the same unknown placeholders.
Separate requests may observe a real publication between reads, and TEST and PROD
have distinct databases. Browser-fixture values are synthetic, not a live inventory.

The statistics-only change adds no ENV, dependencies, migration or API behavior.
The prepared `PAYMENTS_PAUSED` change is deliberately excluded: this release does
not introduce or activate that flag. The separate Free monthly editing feature
is also excluded. Payment configuration and workers remain operator-controlled;
no runtime ENV or provider operation is performed by this handoff.

The interrupted combined payment-pause merge was preserved under ignored
`.data/release-integration-preserved/` before it was separated. Its feature commit
`814e7e8` remains on `fix/payment-pause-shared-stats`; no earlier work was lost.

Local validation for this update: shared counter regressions, Chrome and WebKit
at 320/375/390/430/768/1440 widths, real Alcyone fonts and Ministry assets, API/Web
TypeScript, the preserved VPS sandbox-policy tests and the clean release source
gate. The nine LIVE verification regressions previously passed locally before
the owner excluded that feature; they do not describe the final VPS feature set.
The final removal is checked against the pre-LIVE baseline for every API/schema
and payment UI file. Tests are synthetic/local only. No fresh images, scans, archive or native
VPS acceptance are claimed. Rebuild this exact source using the existing DevOps
automation; historical image receipts must not be reused.

## Pre-build source gate

In the automation, select the worktree above instead of the repository's main worktree or the old sandbox worktree. Before starting the existing build, run:

```powershell
$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-release'
node deployment/vps/check-release-source.cjs
if ($LASTEXITCODE -ne 0) { throw 'VPS source gate failed. Do not build or transfer.' }
```

The read-only gate requires a clean committed `release/vps`, both reviewed ancestors and the required build/runtime paths. It emits the exact source commit and the unchanged fingerprint algorithm's result. A successful source gate is eligibility for an isolated build, not production acceptance.

For subsequent main updates, perform integration only in the release worktree.
The three existing LIVE verification commits remain ancestors for history but
their content is intentionally reverted. Review future changes to their paths:
Git ancestry alone cannot enforce this feature exclusion.

```powershell
$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-release'
if ((git branch --show-current) -ne 'release/vps') { throw 'Wrong branch' }
if (git status --porcelain) { throw 'Review uncommitted release changes first' }
git merge --no-ff --no-edit main
if ($LASTEXITCODE -ne 0) { throw 'Integration conflict: stop for Development review; do not build' }
node deployment/vps/check-release-source.cjs
if ($LASTEXITCODE -ne 0) { throw 'VPS source gate failed' }
```

This uses the shared local `main` reference. It never fetches, pushes, rewrites main or deploys. In a separate clone that uses a verified fetched remote main reference, the gate also supports `--main-ref=origin/main`; first integrate that exact reference into `release/vps`.

## Existing isolated build entry point

The existing sandbox build contract is preserved. The approved browser-public integration key must already be supplied by the build operator as `PUBLIC_ALLSECURE_INTEGRATION_KEY`; do not load API/private ENV files into the build or substitute another key.

```powershell
node deployment/vps/test/run-linux.cjs --native-only --production-origins --allsecure-sandbox
if ($LASTEXITCODE -ne 0) { throw 'Isolated Linux qualification failed; stop before transfer' }
```

The runner chooses fresh `artboard-phase1-<random>` image tags and writes a new source fingerprint/build receipt under ignored `deployment/vps/results/`. Keep existing frozen images, receipts and transfer archives untouched. Do not pass an old `--image-release` value: the new source fingerprint must require a new build.

After qualification, DevOps must create a new identity-bound archive/manifest/native acceptance package for the new images. Historical R4/sandbox image IDs, archive hashes and native scripts in this repository describe preserved older candidates; they do not certify this merged source. No new image identity or production readiness is claimed by this source handoff. Existing unresolved scan/native/payment acceptance findings remain open until the new candidate is qualified.

## Local integration checks

API compilation and Web TypeScript checks passed. Mocked/source checks passed for VPS profile/worker lifecycle, private-file admission, Origin/CSRF mutation guards, AllSecure sandbox policy, email privacy/routing, private image cache, metadata and public counters. Real browser components passed local synthetic admin review at desktop/mobile sizes and a 28-file application including PDF. The Windows-only qualification skipped the Linux SIGTERM test as expected; it must run in the Linux/native pipeline.

The current sync additionally passed API NSFW list/detail/admin/count contracts, counter and multi-page catalogue regressions, and Chrome/WebKit browser checks for filtering, masked media, responsive layout and profile consent. The preceding mobile Generator fix passed 48 step/theme/viewport checks, with native touch gestures in Chrome. These are local synthetic checks, not physical-iPhone or native-VPS acceptance.

This is a source handoff. No full Docker image build, image scan, transfer, native VPS acceptance, provider operation or VPS change was performed by this integration. Publishing main can trigger the existing Vercel/Railway TEST pipeline; publishing release/vps does not certify images or authorize a VPS deployment.
