# N3.7.R2 operator/native handoff: STOP / NOT AUTHORIZED

R2 unrestricted launch recommendation is **NO-GO**. This is the exact artifact
inventory and a local identity verification procedure, not transfer, VPS test,
deployment, migration, worker or public-cutover authorization. No VPS commands
were executed. A separate DevOps agent owns VPS operations; preserve maintenance503.

Read complete:

- ../../docs/observability/UPLOAD-REVIEW.md
- ../../docs/observability/UPLOAD-LAUNCH-DECISION.md
- ../../docs/observability/CVE-REACHABILITY-R2.md
- ../../docs/observability/RELEASE-ACCEPTANCE-R2.md
- ENVIRONMENT.md (R2 timeout/admission/profile contract)

Built source `2cff3b18d1351f57b4d8cb555d45f2141404ed2c`, branch
`feat/observability-analytics`, release `artboard-phase1-f6fba2c9e3`.
Fingerprint `6d443ad5c179e2a33186d8c1a3de5bb24f47fd0ebd4e0951545d9bab4eafe070`.
Documentation-only final commit may be a descendant; fingerprint must remain exact.
Receipt: `deployment/vps/results/build-receipts/artboard-phase1-f6fba2c9e3.json`.

| Final image | Immutable linux/amd64 identity |
|---|---|
| api | `sha256:3f2507e281f072c3acbb06dc0040f8516269cfad520848ac836f1739135e7842` |
| web | `sha256:2d562edeebf6a75a5c2bdf1a7428225fc5249bfa3660e598922bdccdbca33c6b` |
| migrator | `sha256:423c83f48ad93347bc6a3abb513992f1846f7d4c3ae7697499d3400576c19561` |
| bootstrap | `sha256:bc2bb6dccea65646973704ae460025f9b0698341eb00c5bd4599e1c9efc0348b` |
| render-smoke | `sha256:dcec4d46b61723feecaa0c010396cd910e9d5fdf1ad6dde9419a6a5f37e4568e` |

**Combined transfer archive: NOT EXPORTED. SHA256: NOT ISSUED.**
Acceptance-only per-image tar inputs and security reports are retained at
`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n37-r2-artboard-phase1-f6fba2c9e3-20261220T145749Z`.
They are not a transfer bundle. No PostgreSQL/source-test image, credential,
fixture ENV, synthetic CA/private key or raw user/provider data is for transfer.

Do not run the R1 native runbook against these IDs or copy its hashes into a new
release. R1 `914d4e318e` archive/receipt/runbook remain unchanged and have their
own open gates; they are fallback evidence, not an R2 launch workaround.

## Local verification only (PowerShell)

This block does not create/export/retag/load/start/transfer images and contacts no
VPS or provider. It fails rather than substituting an arbitrary image/build.

```powershell
$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\observability-analytics'
if ((git branch --show-current) -ne 'feat/observability-analytics') { throw 'Wrong branch' }
git merge-base --is-ancestor 2cff3b18d1351f57b4d8cb555d45f2141404ed2c HEAD
if ($LASTEXITCODE -ne 0 -or (git status --porcelain)) { throw 'Source ancestry or clean tree mismatch' }
$fingerprint = node -e "process.stdout.write(require('./deployment/vps/test/source-fingerprint.cjs')(process.cwd()))"
if ($LASTEXITCODE -ne 0 -or $fingerprint -ne '6d443ad5c179e2a33186d8c1a3de5bb24f47fd0ebd4e0951545d9bab4eafe070') { throw 'Source fingerprint mismatch' }
$receipt = Get-Content -LiteralPath 'deployment/vps/results/build-receipts/artboard-phase1-f6fba2c9e3.json' -Raw | ConvertFrom-Json
if ($receipt.sourceHash -ne $fingerprint -or $receipt.buildInputs.publicApiOrigin -ne 'https://artstudio360.me' -or $receipt.buildInputs.publicSiteOrigin -ne 'https://artstudio360.me' -or $receipt.buildInputs.publicAllsecureIntegrationKey -ne '') { throw 'Build receipt mismatch' }
$kinds = @('api','web','migrator','bootstrap','render-smoke')
foreach ($kind in $kinds) {
  $tag = "artboard-${kind}:artboard-phase1-f6fba2c9e3"
  $expected = $receipt.images.PSObject.Properties[$tag].Value
  if ($expected -notmatch '^sha256:[0-9a-f]{64}$') { throw 'Missing image identity' }
  $actual = docker image inspect $tag --format '{{.Id}} {{.Os}} {{.Architecture}}'
  if ($LASTEXITCODE -ne 0 -or $actual -ne "$expected linux amd64") { throw "Image mismatch: $kind" }
}
Write-Host 'Local identity verified. STOP: critical upload/security/native gates remain; no transfer authorization.'
```

## Required next native acceptance package (not yet issued)

First obtain decisions for signed-upload compatibility, original PDF privacy,
reference-safe orphan policy and original-content/ingress security; resolve or
explicitly disposition remaining CVEs/static native coverage. Source changes require
new reviewed commits/fingerprint/receipt and relevant actual-image regressions plus
fresh identity scans. A report-only change must not bypass fingerprint validation.

Only after candidate acceptance may a unique five-image transfer archive be exported
outside OneDrive/Git with free-space/existing-file/reparse-point guards and size/
SHA256, then an exact offline native test block be issued for separately authorized
DevOps execution. Its receipt must bind source+images+test/font hashes. Keep evidence
parent0700 and only non-sensitive individually mounted inspection JSON0644 for UID999.

Required native tests will retain:linux/amd64 identity+API rootfs prefix and test/
font hashes; browser-free checks all five;31variant/51palette/409slide nativePNG;
unit/rendering and bounded upload fixtures; default Docker seccomp/AppArmor,
nonroot999:987 (Web997:986),capdropALL,NNP,read-only root,network:none for render
suites,owned internal disposable network for mock-backed uploads,explicit CPU/RAM/
PID/tmpfs/SHM limits,no providers/credentials/host ports. Capture exit/OOM/CPU/RAM/
PIDs/temp peaks, deterministic owned-container cleanup and503 preservation. Missing
measurement is not zero usage; WSL2 evidence is not native acceptance.

No commands here create a production database, load images onto VPS, activate
workers or change ingress. Keep all workers and real provider/payment activation
OFF. No custom seccomp, Chromium, privileged mode or host policy exception is
part of the current architecture. Stop for review before a native test or cutover.
