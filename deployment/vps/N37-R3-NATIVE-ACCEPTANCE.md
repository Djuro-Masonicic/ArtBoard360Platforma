# N3.7.R3 identity-bound offline transfer and native acceptance

Source `f675adf29bc3d9e551caa2b530742bae848b7adc` on `feat/observability-analytics`.
Fingerprint `403afdcb3069c56bbc360629e6cd67acd9a230df42819b16fbc5db1851bcd38e`. Release `artboard-phase1-1f46856c95`.
This supersedes the old frozen-candidate native runbook **only for this new candidate**.
The protected frozen fallback and its instructions remain unchanged.

Local actual-image functional/upload acceptance passed. Built-source identity is
separate from the final documentation commit; a reviewed MD-only descendant with
the identical source fingerprint is permitted by the Windows checks. Current CVE, historical-privacy, provider and
native-host gates remain open: this artifact is **not production deployment approval**.
No commands in this document have been executed against the VPS. Maintain HTTP503.
Only the five final images are in the archive; a separately checksummed synthetic
upload test source is the only companion input; no PostgreSQL fixture, source-tests
image, application ENV, database, email/provider payload or credential is transferred.
The archive was exported outside OneDrive/Git with free-space and existing-file guards:
`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n37-r3-artboard-phase1-1f46856c95-20261220T182226Z\artboard-n37-r3-f675adf29bc3.tar`; 519403520 bytes; SHA256 `914e0c63a7d887ed1dec7275faeb1aa6152acaf82949e436ed898823855f3514`.

## A. Local Windows PowerShell: verify existing export and transfer

Do not rebuild/re-export/retag the frozen or final images. This verifies the existing
new archive. Run only after separate transfer/native-test authorization. The SSH
destination is requested once; it cannot be inferred safely from a Netcup VM name.

```powershell
$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\observability-analytics'
if ((git branch --show-current) -ne 'feat/observability-analytics') { throw 'Wrong branch' }
if (git status --porcelain) { throw 'Working tree must be clean' }
git merge-base --is-ancestor f675adf29bc3d9e551caa2b530742bae848b7adc HEAD
if ($LASTEXITCODE -ne 0) { throw 'Built source is not an ancestor' }
$sourceDelta = git diff --name-only f675adf29bc3d9e551caa2b530742bae848b7adc HEAD
if ($LASTEXITCODE -ne 0 -or @($sourceDelta | Where-Object { $_ -and $_ -notmatch '\.md$' }).Count) { throw 'Only reviewed documentation commits may follow the built source' }
$sourceHash = node -e "process.stdout.write(require('./deployment/vps/test/source-fingerprint.cjs')(process.cwd()))"
if ($LASTEXITCODE -ne 0 -or $sourceHash -ne '403afdcb3069c56bbc360629e6cd67acd9a230df42819b16fbc5db1851bcd38e') { throw 'Source changed; stop for a new reviewed build' }
$dir = 'C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n37-r3-artboard-phase1-1f46856c95-20261220T182226Z'
$archive = Join-Path $dir 'artboard-n37-r3-f675adf29bc3.tar'
$checksum = "$archive.sha256"
$contract = Join-Path $dir 'artboard-n37-r3-upload-contract.cjs'
$contractChecksum = "$contract.sha256"
foreach ($p in @($archive,$checksum,$contract,$contractChecksum)) { if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { throw "Missing $p" } }
if ($dir -match '(?i)OneDrive' -or $dir.StartsWith((Get-Location).Path,[StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe archive directory' }
$ancestor = $dir
while ($ancestor) {
  if ((Get-Item -LiteralPath $ancestor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Junction/symlink archive path' }
  $ancestor = [IO.Path]::GetDirectoryName($ancestor)
}
$disk = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($dir))
if (-not $disk.IsReady -or $disk.AvailableFreeSpace -lt 2GB) { throw 'Insufficient local working space' }
if ((Get-Item -LiteralPath $archive).Length -ne 519403520) { throw 'Archive size mismatch' }
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne '914e0c63a7d887ed1dec7275faeb1aa6152acaf82949e436ed898823855f3514') { throw 'Archive hash mismatch' }
if ([IO.File]::ReadAllText($checksum).Trim() -ne '914e0c63a7d887ed1dec7275faeb1aa6152acaf82949e436ed898823855f3514  artboard-n37-r3-f675adf29bc3.tar') { throw 'Checksum file mismatch' }
if ((Get-FileHash -LiteralPath $contract -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'd9eed2d4c41aba6f6b7df2e5116b6bc2e093b35aa544e507affc7d67f2f7dadd') { throw 'Upload test source hash mismatch' }
$receipt = Get-Content -LiteralPath (Join-Path $dir 'build-receipt.json') -Raw | ConvertFrom-Json
$bundle = Get-Content -LiteralPath (Join-Path $dir 'bundle.json') -Raw | ConvertFrom-Json
if ($receipt.sourceHash -ne '403afdcb3069c56bbc360629e6cd67acd9a230df42819b16fbc5db1851bcd38e' -or $bundle.sourceSha -ne 'f675adf29bc3d9e551caa2b530742bae848b7adc' -or $bundle.sha256 -ne '914e0c63a7d887ed1dec7275faeb1aa6152acaf82949e436ed898823855f3514') { throw 'Receipt mismatch' }
if ($receipt.buildInputs.publicApiOrigin -ne 'https://artstudio360.me' -or $receipt.buildInputs.publicSiteOrigin -ne 'https://artstudio360.me' -or $receipt.buildInputs.publicAllsecureIntegrationKey -ne '') { throw 'Build origins mismatch' }
foreach ($image in $bundle.images.PSObject.Properties) {
  if ($receipt.images.PSObject.Properties[$image.Name].Value -ne $image.Value) { throw 'Image absent from receipt' }
  $actual = docker image inspect $image.Name --format '{{.Id}} {{.Os}} {{.Architecture}}'
  if ($LASTEXITCODE -ne 0 -or $actual -ne "$($image.Value) linux amd64") { throw 'Image identity mismatch' }
}
$target = Read-Host 'Separately approved SSH destination, deploy@VPS-hostname-or-IP'
if ($target -notmatch '^deploy@[a-zA-Z0-9_.-]+$') { throw 'Invalid destination' }
# Refuse overwrite on remote host. No image load, container start or deployment here.
# Remote command uses $HOME expansion in double quotes, never an interpolated user path.
$remoteCheck = 'test ! -e "$HOME/artboard-n37-r3-f675adf29bc3.tar" && test ! -e "$HOME/artboard-n37-r3-f675adf29bc3.tar.sha256" && test ! -e "$HOME/artboard-n37-r3-upload-contract.cjs" && test ! -e "$HOME/artboard-n37-r3-upload-contract.cjs.sha256"'
ssh -o ConnectTimeout=15 -- $target $remoteCheck
if ($LASTEXITCODE -ne 0) { throw 'Remote preflight failed or archive already exists; preserve existing evidence' }
scp -o ConnectTimeout=15 -- $archive $checksum $contract $contractChecksum "${target}:~/"
if ($LASTEXITCODE -ne 0) { throw 'Transfer failed; do not load a partial archive' }
Write-Host 'Transfer complete. Continue only with the native offline acceptance block below.'
```

## B. Native Debian: verify and run in isolation

The runbook is not executed by Codex. Stop before running it until offline native testing is separately authorized.

The host needs Bash, Docker and standard coreutils/curl; no host Node installation,
service credentials, new DNS entry, package installation or security-policy edits.
If default AppArmor cannot be applied, stop: do not replace it with unconfined.
This block performs three renderer/unit suites,7 compiled-API upload-content
tests and five browser-free image probes. It samples Docker CPU/RAM/PID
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
ARCHIVE="$HOME/artboard-n37-r3-f675adf29bc3.tar"
test -f "$ARCHIVE" && test -f "$ARCHIVE.sha256"
CONTRACT="$HOME/artboard-n37-r3-upload-contract.cjs"
test -f "$CONTRACT" && test -f "$CONTRACT.sha256"
test "$(sha256sum -- "$CONTRACT" | cut -d ' ' -f 1)" = 'd9eed2d4c41aba6f6b7df2e5116b6bc2e093b35aa544e507affc7d67f2f7dadd'
(cd -- "$HOME" && sha256sum --check artboard-n37-r3-upload-contract.cjs.sha256)
test "$(sha256sum -- "$ARCHIVE" | cut -d ' ' -f 1)" = '914e0c63a7d887ed1dec7275faeb1aa6152acaf82949e436ed898823855f3514'
(cd -- "$HOME" && sha256sum --check artboard-n37-r3-f675adf29bc3.tar.sha256)
NEEDED=$(( $(stat -c %s "$ARCHIVE") * 6 + 2147483648 ))
DOCKER_ROOT=$(sudo docker info --format '{{.DockerRootDir}}')
FREE=$(sudo df -B1 --output=avail "$DOCKER_ROOT" | tail -n 1 | tr -d ' ')
test "$FREE" -ge "$NEEDED" # conservative estimate, not a guarantee
if sudo docker image inspect artboard-api:artboard-phase1-1f46856c95 >/dev/null 2>&1; then
  test "$(sudo docker image inspect artboard-api:artboard-phase1-1f46856c95 --format '{{.Id}}')" = 'sha256:59ce431a73e3e2b6abb2aa2ef4d7f72ba7ca52a472fbb35337f48300ae165526' || { echo 'Existing candidate tag identity mismatch: STOP'; exit 1; }
fi
if sudo docker image inspect artboard-web:artboard-phase1-1f46856c95 >/dev/null 2>&1; then
  test "$(sudo docker image inspect artboard-web:artboard-phase1-1f46856c95 --format '{{.Id}}')" = 'sha256:c4bade7aea3b3517a6e34ee0ce01f3c11aa8cecbfd69be9cd5d121824fb2da26' || { echo 'Existing candidate tag identity mismatch: STOP'; exit 1; }
fi
if sudo docker image inspect artboard-migrator:artboard-phase1-1f46856c95 >/dev/null 2>&1; then
  test "$(sudo docker image inspect artboard-migrator:artboard-phase1-1f46856c95 --format '{{.Id}}')" = 'sha256:02463d18a827d7c82c9cd6f65350dce61f32c6672480594a777420b46a65e1da' || { echo 'Existing candidate tag identity mismatch: STOP'; exit 1; }
fi
if sudo docker image inspect artboard-bootstrap:artboard-phase1-1f46856c95 >/dev/null 2>&1; then
  test "$(sudo docker image inspect artboard-bootstrap:artboard-phase1-1f46856c95 --format '{{.Id}}')" = 'sha256:601f65755ece4b3f6d35ed779bbc950561a382b2ff5141862a00ac1e7da272c7' || { echo 'Existing candidate tag identity mismatch: STOP'; exit 1; }
fi
if sudo docker image inspect artboard-render-smoke:artboard-phase1-1f46856c95 >/dev/null 2>&1; then
  test "$(sudo docker image inspect artboard-render-smoke:artboard-phase1-1f46856c95 --format '{{.Id}}')" = 'sha256:f3cb211f61f01837f8970cb32e4ffb1aa7b2a6289d585cda94752607799dd361' || { echo 'Existing candidate tag identity mismatch: STOP'; exit 1; }
fi
timeout --signal=TERM --kill-after=15s 600s sudo docker image load --input "$ARCHIVE"
API_ID='sha256:59ce431a73e3e2b6abb2aa2ef4d7f72ba7ca52a472fbb35337f48300ae165526'
SMOKE_ID='sha256:f3cb211f61f01837f8970cb32e4ffb1aa7b2a6289d585cda94752607799dd361'
WEB_ID='sha256:c4bade7aea3b3517a6e34ee0ce01f3c11aa8cecbfd69be9cd5d121824fb2da26'
MIGRATOR_ID='sha256:02463d18a827d7c82c9cd6f65350dce61f32c6672480594a777420b46a65e1da'
BOOTSTRAP_ID='sha256:601f65755ece4b3f6d35ed779bbc950561a382b2ff5141862a00ac1e7da272c7'
for IMAGE in "$API_ID" "$SMOKE_ID" "$WEB_ID" "$MIGRATOR_ID" "$BOOTSTRAP_ID"; do
  test "$(sudo docker image inspect "$IMAGE" --format '{{.Id}} {{.Os}} {{.Architecture}}')" = "$IMAGE linux amd64"
done
EVIDENCE=$(mktemp -d "$HOME/artboard-native-n37r3.XXXXXXXX")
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
timeout --signal=TERM --kill-after=10s 120s sudo docker run --rm --pull=never --network none --read-only --user 999:987 --cap-drop ALL \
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
timeout --signal=TERM --kill-after=10s 120s sudo docker run --rm --pull=never --network none --read-only --user 999:987 --cap-drop ALL \
  --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
  --cpus 0.5 --memory 128m --memory-swap 128m --pids-limit 32 \
  --entrypoint node "$SMOKE_ID" -e 'process.stdout.write(require("fs").readFileSync("deployment/vps/test/browser-free.cjs","utf8"))' > "$EVIDENCE/browser-free.cjs"
test "$(stat -c '%a' "$EVIDENCE/browser-free.cjs")" = 600
test "$(stat -c '%a' "$EVIDENCE")" = 700
# Pass public source as a Node argument; do not relax this file's permissions.
BROWSER_PROBE='{const fs=require("fs"),a=require("assert/strict");a.equal(fs.readFileSync("/proc/self/attr/current","utf8").replace(/\0/g,"").trim(),"docker-default (enforce)");}'
BROWSER_PROBE+="$(cat "$EVIDENCE/browser-free.cjs")"

BROWSER_PROBE+='
{const f=require("fs"),c=require("crypto"),a=require("assert/strict"),kind=process.argv[1];for(const p of ["typescript","tsx","ts-node","ts-node-dev",...(kind==="migrator"?[]:["prisma"])])a.equal(f.existsSync("/app/node_modules/"+p),false,p);if(["migrator","bootstrap","render-smoke"].includes(kind))for(const [p,h]of Object.entries({"roles.sql":"3205e2256ff1faa0811cb753f40e4271371dab2644eb74b7f1ed216b80f0d30b","grants.sql":"9a2094d2f2e6959a9081d1e3b229c198225a98d32838f2261d239b0199ff49f5"}))a.equal(c.createHash("sha256").update(f.readFileSync("/app/deployment/vps/"+p)).digest("hex"),h);a.equal(process.getuid(),kind==="web"?997:999);a.equal(process.getgid(),kind==="web"?986:987);}'

BROWSER_PROBE+='
{const f=require("fs"),c=require("crypto"),a=require("assert/strict"),kind=process.argv[1],files=kind==="migrator"?{"apps/api/prisma/migrations/20261220170000_upload_quarantine/migration.sql":"f7abdfd0b1dbdeea97af58e406b00d885643b27fd2bbc576ad026fe62a2995df"}:(["api","bootstrap","render-smoke"].includes(kind)?{"apps/api/dist/src/common/uploads/content.js":"0077574f950839e3e1a2d07668028ec1fec71f558fde8efc07e508d7c5c61483","apps/api/dist/src/common/uploads/content-worker.js":"57a983b44aa7285e288a4c1a7a745056aa204d1561f6e64f78c9cd38d3d00d25"}:{});for(const [p,h]of Object.entries(files))a.equal(c.createHash("sha256").update(f.readFileSync("/app/"+p)).digest("hex"),h);}'
for KIND in api web migrator bootstrap render-smoke; do
  IDENTITY=999:987
  case "$KIND" in
    api) IMAGE="$API_ID";;
    web) IMAGE="$WEB_ID"; IDENTITY=997:986;;
    migrator) IMAGE="$MIGRATOR_ID";;
    bootstrap) IMAGE="$BOOTSTRAP_ID";;
    render-smoke) IMAGE="$SMOKE_ID";;
    *) exit 1;;
  esac
  CID=$(sudo docker create --pull=never --name "$TOKEN-$KIND-browser-free" --label "$OWN_LABEL" \
    --network none --read-only --user "$IDENTITY" --cap-drop ALL \
    --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
    --cpus 0.5 --memory 256m --memory-swap 256m --pids-limit 64 \
    --tmpfs /tmp:rw,noexec,nosuid,nodev,size=32m \
    --entrypoint node "$IMAGE" -e "$BROWSER_PROBE" "$KIND")
  [[ "$CID" =~ ^[0-9a-f]{64}$ ]]
  IDS+=("$CID")
  sudo docker inspect "$CID" > "$EVIDENCE/$KIND-browser-free-constraints.json"
  timeout --signal=TERM --kill-after=10s 120s sudo docker start --attach "$CID" > "$EVIDENCE/$KIND-browser-free.log" 2>&1
  test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Running}}')" = '0 false false'
  cat "$EVIDENCE/$KIND-browser-free.log"
done

for SUITE in native-promotions unit rendering; do
  NAME="$TOKEN-$SUITE"
  CID=$(sudo docker create --pull=never --name "$NAME" --label "$OWN_LABEL" --network none \
    --read-only --user 999:987 --cap-drop ALL \
    --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
    --cpus 2 --memory 3g --memory-swap 3g --pids-limit 256 --shm-size 512m \
    --tmpfs /tmp:rw,noexec,nosuid,nodev,size=768m,uid=999,gid=987,mode=0700 \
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
const expected={"apps/api/dist/src/modules/promotions/promotion.generator.js":"fdc4ee429b00bb5722e0839145cd030822652d3e9e6fb9291822c007cdae6bd6","packages/promotion-renderer/native-text.cjs":"d3448117c807f25a42b1411dcb5fb4d45a2f23473b2fae3c6c6b507386fbf543","packages/promotion-renderer/svg-fallback-metrics.json":"3d4e5bf34e48a19157557ca9944c09ebdb8d7cd2a4df9da2321c71756e618677","apps/web/app/fonts/Alcyone-Regular.woff2":"096101e2f37aef4f3f57dd35f737b38900ee7ceb904fb05d3a7e575d533386d9","apps/web/public/generator-fonts/DejaVuSans-Bold.ttf":"e6476c1b80502924294eed40894c5b18e06c181444ca953e5334262df9c27724","apps/web/public/generator-fonts/DejaVuSans.ttf":"7da195a74c55bef988d0d48f9508bd5d849425c1770dba5d7bfc6ce9ed848954","apps/api/dist/src/config/deployment-profile.js":"87635b0924328ca51c9dca6478e9ecfb811920b3536573a4cb768eef080955ce","deployment/vps/test/native-promotions.cjs":"a80171c31467cd0c08d0f9d9fc6ac0c536a4f533de1210665c517f6a3a0a3ea3","deployment/vps/test/unit.cjs":"34adcb26e4977c83021a4740fa76021879d915776c244ddeaa0e10c95dd33b5a","deployment/vps/test/rendering.cjs":"813b07efa5f123a0685a0e5ce3c02d833209fb851834376b4702ae4bf68ed863"};
a.deepEqual(hashes,expected);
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
# Reviewed synthetic upload test source enters stdin, never a writable source mount.
CID=$(sudo docker create --interactive --pull=never --name "$TOKEN-upload-content" --label "$OWN_LABEL" \
  --network none --read-only --user 999:987 --cap-drop ALL \
  --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
  --cpus 1 --memory 768m --memory-swap 768m --pids-limit 64 \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m,uid=999,gid=987,mode=0700 \
  --entrypoint node "$API_ID" -)
[[ "$CID" =~ ^[0-9a-f]{64}$ ]]
IDS+=("$CID")
sudo docker inspect "$CID" > "$EVIDENCE/upload-content-constraints.json"
timeout --signal=TERM --kill-after=10s 120s sudo docker start --attach --interactive "$CID" < "$CONTRACT" > "$EVIDENCE/upload-content.log" 2>&1
test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Running}}')" = '0 false false'
grep -F '# pass 7' "$EVIDENCE/upload-content.log" >/dev/null
grep -F '# fail 0' "$EVIDENCE/upload-content.log" >/dev/null
cat "$EVIDENCE/upload-content.log"

cleanup_containers
test -z "$(sudo docker ps -aq --filter "label=$OWN_LABEL")"
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
echo "STOP FOR REVIEW. Evidence: $EVIDENCE"
```

## C. Result review / acceptance criteria

Share the protected evidence directory after reviewing for host identifiers.
It contains only offline image/test/security/resource evidence, no configured
application ENV or provider payloads. Expected:

- All five exact image IDs/amd64, API-layer prefix equality and test/font
  hashes match the transferred bundle. Inspect constraints: NetworkMode none,
  ReadonlyRootfs true, API/tools User999:987 and Web997:986, CapDrop ALL, no CapAdd, NNP, AppArmor
  docker-default, no explicit seccomp override, bounded CPU/RAM/swap/PIDs/tmpfs/SHM.
- Each test reports `security: PASS`, enforced AppArmor and Seccomp mode 2, all
  capability masks zero. No dropped safety check or fallback LSM assertion.
- Generator: **31 variants / 51 palettes / 409 slides**, 1080 x1440 PNG, ordered
  outputs, size checks, Latin/Cyrillic inputs, source immutability,
  abort/cancellation, **browser package/binary absence**. Portfolio PDF, Guest snapshot/PDF/live preview, 12 QR cards, both decoded formats and 1,396 aliases pass.
- Unit suite has zero failed/cancelled tests. The intentional unsafe-drain test
  logs `drain failed`; its test must pass. This message alone is not a failure.
- All five browser-free probes, all three renderer/unit suites and7 upload-content tests exit zero, OOM false, no timeout or leftover labelled container.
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
do not run prune or remove shared images. Keep all archives, images and evidence after this run. The EXIT trap already performs the only cleanup required here. It does not remove host files, networks, volumes or services. If SSH disconnects or the shell is killed before its trap runs, inspect labels and exact saved container IDs before removing any remaining test container; never remove containers by a broad name pattern.

## E. R3 gates after offline native acceptance

This block does NOT connect to host PostgreSQL, R2, email or payment services,
apply migrations/grants or activate workers. The41-scenario upload/privacy fixture
and database/auth/restore tests passed locally; native reproduction needs a
separately authorized disposable PostgreSQL/provider-mock fixture. Offline tests
do not replace Nginx/body/slow-client qualification, actual R2 conditional PUT/CORS
tests, historical public-PDF inventory/removal or security-owner disposition of
seven remaining CVEs and bundled native SBOM limits.

One additive migration20261220170000_upload_quarantine is required for later
deployment; do not run it in this block. R1 additive-schema reads passed locally,
but R1 cannot serve new private R3 originals. Preserve an R3-compatible reader
for rollback after writes. See N37-R3-PRODUCTION-CONTRACT.md and complete
UPLOAD-REVIEW.md / UPLOAD-LAUNCH-DECISION.md. STOP after local/native evidence
review; public launch remains NO-GO. Image load is not deployment approval.
