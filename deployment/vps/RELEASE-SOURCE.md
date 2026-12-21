# VPS release source for Development / DevOps automation

`main` remains the Vercel/Railway TEST branch. Do not merge VPS runtime/schema changes back into it as part of this handoff.

The dedicated local source is:

- Branch: `release/vps`.
- Worktree: `C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-release`.
- VPS parent: `bc5cba21614d70ab9b3e426e125d3a5d41eb8c50`.
- Integrated TEST/main parent: `904c7cd121580226233e7bc7e7c6a8de6b9836f4`.
- All three main-only commits are included: `eee2640`, `ffa245c`, `904c7cd`.

Both `deployment/vps/test/run-linux.cjs` and `deployment/vps/compose.production.yml`, their supporting build files and the required VPS application code are present together here. Copying only these two files to main does not produce an equivalent release.

## Resolved differences

Three conflicts were reviewed: `admin-admission-editor.tsx`, `private-submission-file.tsx`, and `private-file-loader.ts`. The result preserves private delivery queues, cancellation and classified retry, VPS publication recovery, and the new per-image skeleton/cache/error controls. Main's application email action, public metadata, favicon assets, opportunity cards, counters and mobile navigation are retained. The existing VPS analytics/admin routes remain present.

No schema, migration, dependency, deployment-profile or payment-policy changes were added relative to the VPS parent. This branch already contains the six VPS migration files absent from TEST main; this handoff does not authorize running them against TEST or production.

## Pre-build source gate

In the automation, select the worktree above instead of the repository's main worktree or the old sandbox worktree. Before starting the existing build, run:

```powershell
$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-release'
node deployment/vps/check-release-source.cjs
if ($LASTEXITCODE -ne 0) { throw 'VPS source gate failed. Do not build or transfer.' }
```

The read-only gate requires a clean committed `release/vps`, both reviewed ancestors and the required build/runtime paths. It emits the exact source commit and the unchanged fingerprint algorithm's result. A successful source gate is eligibility for an isolated build, not production acceptance.

For subsequent main updates, perform integration only in the release worktree:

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

No full Docker image build, image scan, transfer, native VPS acceptance, provider operation, deployed TEST change or VPS change was performed by this integration handoff. No branch was pushed.
