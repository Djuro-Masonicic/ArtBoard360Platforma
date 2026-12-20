# Native Netcup acceptance: native-only Generator / lifecycle / PDF / QR

Operator-run only, after source review and separate permission to transfer/test.
This is **not application deployment**, does not mount application config or
credentials, and never accesses PostgreSQL/R2/mail/payments. Host maintenance
must remain HTTP 503. Chromium and Playwright are absent from this API image;
no browser compatibility or custom seccomp step is needed for the native-only
Generator. See RELEASE-ACCEPTANCE.md for current local CVE results. Actual native host acceptance remains open.

Use build receipt `results/build-receipts/artboard-phase1-98d663397a.json`
and the exact final image IDs embedded below. The local source checkpoint is
`d0b29dac17d94142a6b1be41ad6185c31e2bfacb`; the subsequent reviewed release commit
is identified by `git log -1` and RELEASE-ACCEPTANCE.md. This is not the earlier
85-file integration build.
The render-smoke image adds only offline test code/jsQR to the exact API layers.
The final Web image is built with both public origins `https://artstudio360.me`
and an empty public payment key. Its build fetches use only the synthetic API.
The receipt binds these public build inputs. Earlier `.invalid` origin images
are not these final images. No real application ENV is copied or required.

Markdown is excluded by the existing source-fingerprint selection and Docker
build allowlists; neither rule nor the receipt is changed. The native-only
build fingerprint is
`49a77ddf34577c3002f01b5e7f3550fc848f9a7aa40bc0d7f6a0a050d79ffaff`.
The guards below must still stop on any actual source/image mismatch. Retain
all older receipts unchanged; they describe different source and images.

## A. Local Windows PowerShell: offline image bundle

No registry push. Run at the integration worktree; the script checks recorded
image identities and source fingerprint before export. It does not read `.env`.
These commands are instructions, not actions performed in this task.
Archives are written outside OneDrive and the Git worktree, under
`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance`. Existing archive/checksum
or partial files cause a stop; nothing is overwritten or automatically deleted.
The disk-space estimate conservatively counts all five uncompressed image sizes,
adds 25% archive overhead and reserves another 2 GiB. It is a preflight estimate,
not a guarantee against another process consuming disk space during export.

```powershell
$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-generator-integration'
if ((git branch --show-current) -ne 'infra/vps-generator-integration') { throw 'Wrong branch' }
if (git status --porcelain) { throw 'Uncommitted source changes' }
$approvedCommit = Read-Host 'Approved full local release commit SHA from review'
if ($approvedCommit -notmatch '^[0-9a-f]{40}$' -or (git rev-parse HEAD) -ne $approvedCommit) { throw 'Release commit mismatch' }
$receiptPath = 'deployment/vps/results/build-receipts/artboard-phase1-98d663397a.json'
$receipt = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json
$apiId = 'sha256:ec26649ce33d98ec3b85c673095869000d5832d6dbe1d0807a9398384847443e'
$smokeId = 'sha256:2d50922541c2b41fbc24637ecd4324ef3ece2ad3b1f10104b291de8f4a620370'
$webId = 'sha256:dcb79a6b7531075fb32b55cd81d3c807f26ce9b76723903e8bb10862dbcba077'
$migratorId = 'sha256:018858ab3601f04684730bff2195968e14f41de518fd1bff856f490c3d015384'
$bootstrapId = 'sha256:b81f3aff2196741d56bb45246d931ad85c679509cbccda826869e57e146b86d1'
$imageIds = @($apiId, $smokeId, $webId, $migratorId, $bootstrapId)
if ($receipt.buildInputs.publicApiOrigin -ne 'https://artstudio360.me' -or $receipt.buildInputs.publicSiteOrigin -ne 'https://artstudio360.me' -or $receipt.buildInputs.publicAllsecureIntegrationKey -ne '') { throw 'Public build contract mismatch' }
foreach ($id in $imageIds) { if (@($receipt.images.PSObject.Properties.Value) -notcontains $id) { throw 'Image receipt mismatch' } }
if (@($receipt.images.PSObject.Properties.Value) -notcontains $apiId) { throw 'API receipt mismatch' }
if (@($receipt.images.PSObject.Properties.Value) -notcontains $smokeId) { throw 'Smoke receipt mismatch' }
$sourceHash = node -e "process.stdout.write(require('./deployment/vps/test/source-fingerprint.cjs')(process.cwd()))"
if ($LASTEXITCODE -ne 0 -or $sourceHash -ne $receipt.sourceHash) { throw 'Source changed: rebuild/review required' }
$totalImageBytes = [long]0
foreach ($imageId in $imageIds) {
  $identity = docker image inspect $imageId --format '{{.Id}} {{.Os}} {{.Architecture}}'
  if ($LASTEXITCODE -ne 0 -or $identity -ne "$imageId linux amd64") { throw 'Image identity/architecture mismatch' }
  $imageBytes = docker image inspect $imageId --format '{{.Size}}'
  if ($LASTEXITCODE -ne 0 -or $imageBytes -notmatch '^\d+$') { throw 'Image size unavailable' }
  $totalImageBytes += [long]$imageBytes
}
$bundleDir = [IO.Path]::GetFullPath('C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance')
$worktreeDir = [IO.Path]::GetFullPath((Get-Location).Path).TrimEnd('\')
if ($bundleDir -match '(?i)(^|\\)OneDrive(?:[ -][^\\]*)?(\\|$)' -or
    $bundleDir.Equals($worktreeDir, [StringComparison]::OrdinalIgnoreCase) -or
    $bundleDir.StartsWith($worktreeDir + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Archive directory must be outside OneDrive/worktree' }
# Refuse junction/symlink redirection, including existing parent directories.
$ancestor = $bundleDir
while ($ancestor) {
  if (Test-Path -LiteralPath $ancestor) {
    $item = Get-Item -LiteralPath $ancestor -Force
    if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unsafe archive directory or parent' }
  }
  $ancestor = [IO.Path]::GetDirectoryName($ancestor)
}
New-Item -ItemType Directory -Path $bundleDir -Force | Out-Null
$archive = Join-Path $bundleDir 'artboard-browser-free-final-20261220.tar'
$partial = $archive + '.partial'
$checksum = $archive + '.sha256'
foreach ($candidate in @($archive, $partial, $checksum)) {
  if (Test-Path -LiteralPath $candidate) { throw "Existing bundle file: $candidate" }
}
$disk = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($bundleDir))
$requiredFree = [long][Math]::Ceiling($totalImageBytes * 1.25) + 2GB
if (-not $disk.IsReady -or $disk.AvailableFreeSpace -lt $requiredFree) { throw 'Insufficient free space for safe image export' }
Write-Host ('Free: {0:N2} GiB; required estimate: {1:N2} GiB' -f ($disk.AvailableFreeSpace / 1GB), ($requiredFree / 1GB))
docker image save --output $partial @imageIds
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $partial)) { throw 'Image save failed; preserve any partial file for review' }
if ((Get-Item -LiteralPath $partial).Length -le 0) { throw 'Empty image archive' }
$archiveHash = (Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::Move($partial, $archive) # Refuses an existing destination.
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $archiveHash) { throw 'Archive SHA256 changed after finalization' }
$checksumStream = [IO.File]::Open($checksum, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
try {
  $checksumBytes = [Text.Encoding]::ASCII.GetBytes("$archiveHash  artboard-browser-free-final-20261220.tar`n")
  $checksumStream.Write($checksumBytes, 0, $checksumBytes.Length)
} finally { $checksumStream.Dispose() }
if ([IO.File]::ReadAllText($checksum).Trim() -ne "$archiveHash  artboard-browser-free-final-20261220.tar") { throw 'Checksum file verification failed' }
Write-Host "Verified archive SHA256: $archiveHash"
$target = Read-Host 'Approved deploy user@VPS hostname (SSH, not a public registry)'
if ($target -notmatch '^[a-zA-Z0-9_.-]+@[a-zA-Z0-9_.-]+$') { throw 'Invalid SSH destination' }
scp -- $archive $checksum "${target}:~/"
if ($LASTEXITCODE -ne 0) { throw 'Transfer failed' }
```

## B. Native Debian: verify and run in isolation

The host needs Bash, Docker and standard coreutils/curl; no host Node installation,
service credentials, new DNS entry, package installation or security-policy edits.
If default AppArmor cannot be applied, stop: do not replace it with unconfined.
This block performs three sequential offline tests. It samples Docker CPU/RAM/PID
statistics and cgroup memory/PID peaks plus tmpfs/SHM usage while running. Sampling
adds overhead and is not a production capacity benchmark. Synthetic fixtures are
small; worst-case real-input capacity remains a separate measurement.
The evidence directory remains mode 0700. Only the non-sensitive `images.json`
inspection file becomes 0644 so UID 999 can read its individual read-only bind
mount. Other evidence files retain umask 077 permissions; no directory is made
traversable to other host users and no container security setting is changed.

```bash
set -Eeuo pipefail
umask 077
test "$(uname -m)" = x86_64
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
sudo -v
test "$(sudo docker version --format '{{.Server.Version}} {{.Server.GitCommit}}')" = '29.10.2 d47b472'
HOST_SECURITY=$(sudo docker info --format '{{json .SecurityOptions}}')
printf '%s\n' "$HOST_SECURITY" | grep -F 'name=seccomp,profile=builtin' >/dev/null
ARCHIVE="$HOME/artboard-browser-free-final-20261220.tar"
test -f "$ARCHIVE" && test -f "$ARCHIVE.sha256"
(cd -- "$HOME" && sha256sum --check artboard-browser-free-final-20261220.tar.sha256)
sudo docker image load --input "$ARCHIVE"
API_ID='sha256:ec26649ce33d98ec3b85c673095869000d5832d6dbe1d0807a9398384847443e'
SMOKE_ID='sha256:2d50922541c2b41fbc24637ecd4324ef3ece2ad3b1f10104b291de8f4a620370'
WEB_ID='sha256:dcb79a6b7531075fb32b55cd81d3c807f26ce9b76723903e8bb10862dbcba077'
MIGRATOR_ID='sha256:018858ab3601f04684730bff2195968e14f41de518fd1bff856f490c3d015384'
BOOTSTRAP_ID='sha256:b81f3aff2196741d56bb45246d931ad85c679509cbccda826869e57e146b86d1'
for IMAGE in "$API_ID" "$SMOKE_ID" "$WEB_ID" "$MIGRATOR_ID" "$BOOTSTRAP_ID"; do
  test "$(sudo docker image inspect "$IMAGE" --format '{{.Id}} {{.Os}} {{.Architecture}}')" = "$IMAGE linux amd64"
done
EVIDENCE=$(mktemp -d "$HOME/artboard-native-r14.XXXXXXXX")
test "$(stat -c '%a' "$EVIDENCE")" = 700
TOKEN=${EVIDENCE##*/}
OWN_LABEL="artboard.native-acceptance=$TOKEN"
IDS=()
cleanup_containers() {
  local cid
  for cid in "${IDS[@]}"; do
    if sudo docker inspect "$cid" >/dev/null 2>&1; then
      test "$(sudo docker inspect "$cid" --format '{{index .Config.Labels "artboard.native-acceptance"}}')" = "$TOKEN" || return 1
      test "$(sudo docker inspect "$cid" --format '{{.Id}}')" = "$cid" || return 1
      sudo docker rm --force "$cid" >/dev/null
    fi
  done
}
trap cleanup_containers EXIT
sudo docker version --format '{{json .Server}}' > "$EVIDENCE/docker-server.json"
printf '%s\n' "$HOST_SECURITY" > "$EVIDENCE/docker-security-options.json"
sudo docker image inspect "$API_ID" "$SMOKE_ID" > "$EVIDENCE/images.json"
# Non-sensitive image metadata only. Bind this file, never its protected parent.
chmod 0644 -- "$EVIDENCE/images.json"
test "$(stat -c '%a' "$EVIDENCE/images.json")" = 644
test "$(stat -c '%a' "$EVIDENCE")" = 700
# Verify the smoke image is the exact API rootfs plus test-only layers.
sudo docker run --rm --network none --read-only --user 999:987 --cap-drop ALL \
  --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
  --cpus 0.5 --memory 256m --memory-swap 256m --pids-limit 32 \
  --mount "type=bind,src=$EVIDENCE/images.json,dst=/tmp/images.json,readonly" \
  --entrypoint node "$SMOKE_ID" -e '
const a=require("node:assert/strict"),fs=require("node:fs");
const [api,smoke]=JSON.parse(fs.readFileSync("/tmp/images.json","utf8"));
a.equal(api.Config.User,"999:987"); a.equal(smoke.Config.User,"999:987");
a.deepEqual(smoke.RootFS.Layers.slice(0,api.RootFS.Layers.length),api.RootFS.Layers);
a.ok(smoke.RootFS.Layers.length>api.RootFS.Layers.length);
console.log("Exact API layers / test image identity PASS");'

# Extract reviewed, non-sensitive inspection code; retain umask 077 permissions.
sudo docker run --rm --network none --read-only --user 999:987 --cap-drop ALL \
  --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
  --cpus 0.5 --memory 128m --memory-swap 128m --pids-limit 32 \
  --entrypoint node "$SMOKE_ID" -e 'process.stdout.write(require("fs").readFileSync("deployment/vps/test/browser-free.cjs","utf8"))' > "$EVIDENCE/browser-free.cjs"
test "$(stat -c '%a' "$EVIDENCE/browser-free.cjs")" = 600
test "$(stat -c '%a' "$EVIDENCE")" = 700
# Pass public source as a Node argument; do not relax this file's permissions.
BROWSER_PROBE='{const fs=require("fs"),a=require("assert/strict");a.equal(fs.readFileSync("/proc/self/attr/current","utf8").replace(/\0/g,"").trim(),"docker-default (enforce)");}'
BROWSER_PROBE+="$(cat "$EVIDENCE/browser-free.cjs")"
for KIND in api web; do
  if test "$KIND" = api; then IMAGE="$API_ID"; IDENTITY=999:987; else IMAGE="$WEB_ID"; IDENTITY=997:986; fi
  CID=$(sudo docker create --name "$TOKEN-$KIND-browser-free" --label "$OWN_LABEL" \
    --network none --read-only --user "$IDENTITY" --cap-drop ALL \
    --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
    --cpus 0.5 --memory 256m --memory-swap 256m --pids-limit 64 \
    --tmpfs /tmp:rw,noexec,nosuid,nodev,size=32m \
    --entrypoint node "$IMAGE" -e "$BROWSER_PROBE")
  [[ "$CID" =~ ^[0-9a-f]{64}$ ]]
  IDS+=("$CID")
  sudo docker inspect "$CID" > "$EVIDENCE/$KIND-browser-free-constraints.json"
  timeout --signal=TERM --kill-after=10s 120s sudo docker start --attach "$CID" > "$EVIDENCE/$KIND-browser-free.log" 2>&1
  test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Running}}')" = '0 false false'
  cat "$EVIDENCE/$KIND-browser-free.log"
done

for SUITE in native-promotions unit rendering; do
  NAME="$TOKEN-$SUITE"
  CID=$(sudo docker create --name "$NAME" --label "$OWN_LABEL" --network none \
    --read-only --user 999:987 --cap-drop ALL \
    --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
    --cpus 2 --memory 1536m --memory-swap 1536m --pids-limit 128 --shm-size 128m \
    --tmpfs /tmp:rw,noexec,nosuid,nodev,size=256m,uid=999,gid=987,mode=0700 \
    --entrypoint node "$SMOKE_ID" -e '
const a=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
a.equal(process.getuid(),999);a.equal(process.getgid(),987);
const s=fs.readFileSync("/proc/self/status","utf8");
for(const field of ["CapInh","CapPrm","CapEff","CapBnd","CapAmb"])a.match(s,new RegExp("^"+field+":\\s+0+$","m"));
a.match(s,/^NoNewPrivs:\s+1$/m);a.match(s,/^Seccomp:\s+2$/m);
const lsm=fs.readFileSync("/proc/self/attr/current","utf8").replace(/\0/g,"").trim();
a.equal(lsm,"docker-default (enforce)");a.throws(()=>fs.writeFileSync("/app/must-not-write","x"));
a.equal(process.env.DATABASE_URL,undefined);a.equal(process.env.RESEND_API_KEY,undefined);
const hashes={};for(const f of ["deployment/vps/test/native-promotions.cjs","deployment/vps/test/unit.cjs","deployment/vps/test/rendering.cjs","apps/api/dist/src/config/deployment-profile.js","apps/api/dist/src/modules/promotions/promotion.generator.js","apps/web/app/fonts/Alcyone-Regular.woff2","apps/web/public/generator-fonts/DejaVuSans.ttf","apps/web/public/generator-fonts/DejaVuSans-Bold.ttf","packages/promotion-renderer/native-text.cjs","packages/promotion-renderer/svg-fallback-metrics.json"])
hashes[f]=crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
console.log(JSON.stringify({uid:process.getuid(),gid:process.getgid(),lsm,node:process.version,security:"PASS",hashes}));
require("./deployment/vps/test/"+process.argv[1]+".cjs");' "$SUITE")
  [[ "$CID" =~ ^[0-9a-f]{64}$ ]]
  IDS+=("$CID")
  sudo docker inspect "$CID" > "$EVIDENCE/$SUITE-constraints.json"
  # No --security-opt seccomp=...: the daemon builtin default stays in force.
  timeout --signal=TERM --kill-after=10s 300s sudo docker start --attach "$CID" > "$EVIDENCE/$SUITE.log" 2>&1 &
  RUNNER_PID=$!
  while kill -0 "$RUNNER_PID" 2>/dev/null; do
    sudo docker stats --no-stream --format '{{json .}}' "$CID" >> "$EVIDENCE/$SUITE-stats.jsonl" || true
    sudo docker exec "$CID" node -e '
const fs=require("node:fs"),read=p=>{try{return fs.readFileSync(p,"utf8").trim()}catch{return null}},used=p=>{const s=fs.statfsSync(p);return Number(s.bsize)*Number(s.blocks-s.bfree)};
console.log(JSON.stringify({at:new Date().toISOString(),memoryPeak:read("/sys/fs/cgroup/memory.peak"),pidsPeak:read("/sys/fs/cgroup/pids.peak"),tmpUsedBytes:used("/tmp"),shmUsedBytes:used("/dev/shm")}));' >> "$EVIDENCE/$SUITE-resources.jsonl" 2>/dev/null || true
    sleep 2
  done
  if wait "$RUNNER_PID"; then RUNNER_EXIT=0; else RUNNER_EXIT=$?; fi
  sudo docker inspect "$CID" --format '{{json .State}}' > "$EVIDENCE/$SUITE-state.json"
  cat "$EVIDENCE/$SUITE.log"
  test "$RUNNER_EXIT" = 0
  test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Running}}')" = '0 false false'
  echo "$SUITE: PASS" | tee -a "$EVIDENCE/summary.txt"
done
cleanup_containers
test -z "$(sudo docker ps -aq --filter "label=$OWN_LABEL")"
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
echo "STOP FOR REVIEW. Evidence: $EVIDENCE"
```

## C. Result review / acceptance criteria

Share the protected evidence directory after reviewing for host identifiers.
It contains only offline image/test/security/resource evidence, no configured
application ENV or provider payloads. Expected:

- Exact API and smoke image IDs/amd64, API-layer prefix equality and test/font
  hashes match the transferred bundle. Inspect constraints: NetworkMode none,
  ReadonlyRootfs true, User 999:987, CapDrop ALL, no CapAdd, NNP, AppArmor
  docker-default, no explicit seccomp override, bounded CPU/RAM/swap/PIDs/tmpfs/SHM.
- Each test reports `security: PASS`, enforced AppArmor and Seccomp mode 2, all
  capability masks zero. No dropped safety check or fallback LSM assertion.
- Generator: **31 variants / 51 palettes / 409 slides**, 1080 x1440 PNG, ordered
  outputs, size checks, Latin/Cyrillic inputs, source immutability,
  abort/cancellation, **browser package/binary absence**. Portfolio PDF, Guest snapshot/PDF/live preview, 12 QR cards, both decoded formats and 1,396 aliases pass.
- Unit suite has zero failed/cancelled tests. The intentional unsafe-drain test
  logs `drain failed`; its test must pass. This message alone is not a failure.
- Both browser-free probes and all three suite exits zero, OOM false, no timeout or leftover labelled container.
  Review measured resource peaks; missing samples are **missing measurements**,
  not zero usage or a capacity pass. No public service/network changes; 503 intact.

Any failed assertion, differing image/source identity, sandbox/security exception,
timeout, OOM or unexplained resource result: **FAIL / STOP**. Do not retry with
more privileges or different security policy to obtain PASS. Retain failure logs.
This suite does not exercise real queue DB claims, R2 I/O or email; those claims
come only from isolated SQL/unit evidence and later separately approved functional
acceptance. Do not label this a full production load/security/CVE acceptance.

Stop here and review the native-only results before any deployment, worker
activation or public cutover. No Chromium baseline, custom profile or security
exception is part of this architecture. This document never authorizes one.

## D. Cleanup boundary

The EXIT trap removes only recorded container IDs after exact ownership-label
checks, including on failure/timeout. No network, volume, DB, bucket or service is
created by this procedure. Keep image archives/images and evidence for review;
do not run prune or remove shared images. Once review is complete, optional exact
archive deletion (does not delete evidence or images):

```bash
set -Eeuo pipefail
test -f "$HOME/artboard-browser-free-final-20261220.tar.sha256"
rm -- "$HOME/artboard-browser-free-final-20261220.tar" "$HOME/artboard-browser-free-final-20261220.tar.sha256"
```
