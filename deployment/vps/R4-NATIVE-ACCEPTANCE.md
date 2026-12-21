# R4 identity-bound transfer and native acceptance

Prepared only; no VPS access/execution has occurred. Requires operator approval before transfer and test execution. This runbook does not deploy/recreate production containers or authorize public launch. Consolidated release `artboard-phase1-18c5c32181`, built source `0ddf843b915c2f2d3e3a03bde7fdd6bd275f5c32`, fingerprint `7b13e080df50662f8c27bffceee486420e6a6eaf5e0007198605305d1c1c8d4b`. R3/frozen fallback are preserved. Full qualification/security/ENV delta: R4-RELEASE-HANDOFF.md.

## A. Local Windows PowerShell — verified transfer only

Existing archive is outside OneDrive/Git at `C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n310-r4-systemic-artboard-phase1-18c5c32181-20261221T002208Z`. It is already exported; do not recreate or overwrite it. Required destination free space is checked again on VPS before image load. The transfer also carries artboard-r4-review-evidence.zip (complete security/SBOM and safe evidence); its SHA256 is covered by the pinned manifest. Normal SSH known-host verification stays enabled. Enter an approved deploy@hostname only after separate operational authorization; no credentials belong in commands or files. Copy this entire block without replacing values inside it.

```powershell
$ErrorActionPreference = 'Stop'
$Base = 'C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n310-r4-systemic-artboard-phase1-18c5c32181-20261221T002208Z'
$ExpectedManifest = 'f67a2bf955864e788e5a7b5483c358d84d75deb4402a3193cdadca39f9bb7c0a'
if (-not (Test-Path -LiteralPath $Base -PathType Container)) { throw 'Missing R4 archive folder' }
if ($Base -match '(?i)OneDrive') { throw 'Archive must remain outside OneDrive' }
if ((Get-FileHash -LiteralPath (Join-Path $Base 'TRANSFER-SHA256SUMS') -Algorithm SHA256).Hash.ToLowerInvariant() -ne $ExpectedManifest) { throw 'Manifest mismatch' }
Get-Content -LiteralPath (Join-Path $Base 'TRANSFER-SHA256SUMS') | ForEach-Object {
  if ($_ -notmatch '^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$') { throw 'Invalid checksum entry' }
  $Expected = $Matches[1]; $File = Join-Path $Base $Matches[2]
  if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Expected) { throw ('Checksum mismatch: ' + $File) }
}
# Deliberate operator action only: no connection has been made by Codex.
$Target = Read-Host 'Approved VPS SSH destination (deploy@hostname)'
if ($Target -notmatch '^deploy@[A-Za-z0-9][A-Za-z0-9.-]*$') { throw 'Invalid destination' }
$Remote = 'artboard-r4-artboard-phase1-18c5c32181'
$NativeFiles = @('artboard-r4-0ddf843b915c.tar','build-receipt.json','bundle.json','TRANSFER-SHA256SUMS','r4-private-files.cjs','r4-origin-compiled.cjs','r4-upload-contract.cjs','r4-native-acceptance.sh','artboard-r4-review-evidence.zip')
# Fails if target directory already exists. Never use a production/config directory.
$RemotePreflight = 'set -eu; umask 077; test ! -e ~/artboard-r4-artboard-phase1-18c5c32181; test $(df -k --output=avail ~ | tail -n 1) -gt 4194304; mkdir -m 700 -- ~/artboard-r4-artboard-phase1-18c5c32181'
ssh $Target $RemotePreflight
if ($LASTEXITCODE -ne 0) { throw 'Remote directory/free-space preflight failed' }
$NativeFiles | ForEach-Object {
  scp (Join-Path $Base $_) "${Target}:$Remote/$_"
  if ($LASTEXITCODE -ne 0) { throw 'Transfer failed; do not run native tests' }
}
Write-Host 'Transfer only completed. Native test execution is a separate operator action.'

```

## B. Native Debian — verify and run isolated offline suites

Log in as the deploy user using your approved SSH procedure. Before this block, verify that R3 remains healthy privately and public maintenance503 is active; the script also requires the public503. No production ENV, mounts, external network, DB, R2, Resend or AllSecure credentials are provided to test containers. It creates one uniquely labeled internal network only for the two synthetic HTTP fixtures, with no published ports or connection to artboard-prod. Other probes use network:none. All run nonroot, cap_dropALL, readonly, no-new-privileges, AppArmor docker-default and unchanged Docker default seccomp. No namespace/security workaround is allowed. Stop if host policy differs.

```bash
set -Eeuo pipefail
umask 077
cd -- "$HOME/artboard-r4-artboard-phase1-18c5c32181"
test "$(stat -c %a .)" = 700
printf '%s  %s\n' 'f67a2bf955864e788e5a7b5483c358d84d75deb4402a3193cdadca39f9bb7c0a' 'TRANSFER-SHA256SUMS' | sha256sum --check --strict
sha256sum --check --strict TRANSFER-SHA256SUMS
printf '%s  %s\n' 'aa8350e07f5d93ca64fe36d287325e6a6841c3a276e2816176f61bcfb17f1836' 'r4-native-acceptance.sh' | sha256sum --check --strict
timeout --signal=TERM --kill-after=30s 1800s bash ./r4-native-acceptance.sh
```

The companion private fixture retains an inherited diagnostic comment/runtime label mentioning R3/Docker Desktop. The **immutable R4 image IDs, sourceSha, tested compiled files and captured native Docker/kernel evidence** identify the execution. That old string is not evidence of a different binary and is not native acceptance by itself. This fixture intentionally mocks DB/auth/S3; it executes actual compiled private controller/services/guards/filter/R2 reader and actual compiled Web BFF. No AppModule workers or real provider actions start. Maximum28x10MiB payloads, multi-admin/revision, overload/timeout/abort/auth/integrity/read-recovery are assertions, not success inferred from a healthy container. Unlike the separately recorded local HTTPS Nginx test, this portable network:none probe uses HTTP loopback plus production HTTPS forwarding headers; it does not claim native TLS/proxy acceptance. The standalone Origin probe asserts78 legitimate operations,624 invalid-origin rejections,78 missing-Fetch-Metadata cases and5 authentication failures with synthetic upstream and no payment calls. Full actual-database/auth/activation/upload44/42-case suites were qualified locally; this offline native script does not repeat production migrations or pretend to run a real provider acceptance.

## C. Result review / PASS criteria / STOP

Script prints a unique `$HOME/artboard-r4-native.XXXXXXXX` evidence directory (mode0700) and retains it. images.json alone is0644 for the nonroot inspection bind; its parent remains0700. No secrets are in this file. It records immutable identities, server and kernel details, hashes, security probes, suite logs, docker inspect limits, sampled CPU/memory/PID/tmpfs/shm and cgroup peaks. The strict AppArmor enforce assertion is intentionally unqualified on local WSL (observed attr/current=kernel); it must pass on Debian. Local syntax, five-image hash/browser-free probes and uploaded-test stdin invocation passed separately. API3GiB/2CPU/PIDs256/tmp768MiB/shm512MiB; Web1.5GiB/1.5CPU/PIDs128/tmp128MiB. No container swap allowance beyond its RAM. Host swap/security configuration is not modified.

PASS requires every exit0, OOMKilled=false, every image/file hash, security assertion and all tests passing; Origin log contains R4_ORIGIN_PASS with78 legitimate and624 rejected operations, private log contains R4_COMPLETE with12 passing scenarios and sourceSha `0ddf843b915c2f2d3e3a03bde7fdd6bd275f5c32`; max storage concurrency<=2, all maximum-file hashes match, unauthorized401/no read, wrong object404, transient Retry-After retained, integrity never retried, abort/timeout capacity recovers, and safe codes without UNKNOWN. Review resource peaks and maintenance503 again. A script PASS is **offline native application evidence**, not real production/provider acceptance or risk approval.

STOP after collecting results for review. No automated rollout, no worker activation or emails/payments. After separately approved deployment, DevOps must verify actual migrated profiles and the existing pending submission `efcd2656-82b6-4ee9-9d29-ca97ef2c24c3`, including authorized PDF and all photos, behind maintenance bypass. The real ID was never used by local tests. Keep CVE dispositions, static native SBOM gaps, configured public checkout key and provider/ingress/privacy gates explicit.

## D. Cleanup — only test-owned resources

EXIT trap removes only recorded container IDs with the exact run label and that run's internal network. All image tags, R3/fallback, archives/evidence, production services, DB/volumes and R2 objects stay intact. If interrupted so trap cannot run, use this recovery block: it asks only for the printed evidence directory and validates every owned label/ID. It never enumerates arbitrary containers for deletion and never prunes.

```bash
set -Eeuo pipefail
umask 077
read -r -p 'Exact printed R4 evidence directory: ' EVIDENCE
EVIDENCE=$(realpath -e -- "$EVIDENCE")
case "$EVIDENCE" in "$HOME"/artboard-r4-native.*) ;; *) echo 'Unexpected directory' >&2; exit 1;; esac
test -d "$EVIDENCE"; test "$(stat -c %a "$EVIDENCE")" = 700
TOKEN=${EVIDENCE##*/}
if test -f "$EVIDENCE/owned-container-ids.txt"; then
 while IFS= read -r CID; do
  [[ "$CID" =~ ^[0-9a-f]{64}$ ]]
  if sudo docker inspect "$CID" >/dev/null 2>&1; then
   test "$(sudo docker inspect "$CID" --format '{{.Id}}')" = "$CID"
   test "$(sudo docker inspect "$CID" --format '{{index .Config.Labels "artboard.r4-native"}}')" = "$TOKEN"
   sudo docker rm --force "$CID"
  fi
 done < "$EVIDENCE/owned-container-ids.txt"
fi
if test -f "$EVIDENCE/owned-network-id.txt"; then
 read -r NETWORK < "$EVIDENCE/owned-network-id.txt"
 [[ "$NETWORK" =~ ^[0-9a-f]{64}$ ]]
 if sudo docker network inspect "$NETWORK" >/dev/null 2>&1; then
  test "$(sudo docker network inspect "$NETWORK" --format '{{index .Labels "artboard.r4-native"}}')" = "$TOKEN"
  sudo docker network rm "$NETWORK"
 fi
fi
```

## Exact transferred native script (pinned SHA256 above)

No manual edits or substitutions. Run the checksummed file in B, not a changed security profile. This complete copy is provided for review/recovery; save with LF UTF-8 if reconstructing, then require the same hash.

```bash
#!/usr/bin/env bash
# Prepared only. Execute on native VPS only after separate operator approval.
set -Eeuo pipefail
umask 077
BASE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
cd -- "$BASE"
test "$(uname -m)" = x86_64
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
sudo -v
test "$(sudo docker version --format '{{.Server.Version}} {{.Server.GitCommit}}')" = '29.10.2 d47b472'
sudo docker info --format '{{json .SecurityOptions}}' | grep -F 'name=seccomp,profile=builtin' >/dev/null
awk '/MemAvailable:/ {if ($2 < 5242880) exit 1; found=1} END {if (!found) exit 1}' /proc/meminfo
# Fail on an existing conflicting tag BEFORE load. Never replace R3/fallback.
API_ID=sha256:43f1f111f658c70ebcc23e7fe89b01c8fd00d66070bf3978627a631283830b9f
WEB_ID=sha256:0e40bf808e84d08e8aa583ad6a4627817d2d7d11546649043ce65156287f2777
MIGRATOR_ID=sha256:85db288500282ed07dbf5361fa58705a6b38e9033dc959eba36fbe679272e748
BOOTSTRAP_ID=sha256:2c86d2270324449039dfb048b3b3880a7418ce01ee103ecdfddd54cbbcdf6d8c
SMOKE_ID=sha256:e682408042da705dc08b55f970fc7d8874d9ec00f9d32ca3ed0439a2c7ea96b4
RELEASE=artboard-phase1-18c5c32181
ARCHIVE=artboard-r4-0ddf843b915c.tar
PRIVATE_TEST=r4-private-files.cjs
ORIGIN_TEST=r4-origin-compiled.cjs
UPLOAD_TEST=r4-upload-contract.cjs
for KIND in api web migrator bootstrap render-smoke; do
 case "$KIND" in api) EXPECT="$API_ID";; web) EXPECT="$WEB_ID";; migrator) EXPECT="$MIGRATOR_ID";; bootstrap) EXPECT="$BOOTSTRAP_ID";; render-smoke) EXPECT="$SMOKE_ID";; esac
 TAG="artboard-$KIND:$RELEASE"
 if sudo docker image inspect "$TAG" >/dev/null 2>&1; then test "$(sudo docker image inspect "$TAG" --format '{{.Id}}')" = "$EXPECT"; fi
done

sha256sum --check --strict <<'ARTBOARD_INPUT_SHA256'
a5911de35574183e75abc9829df000f179bc9bc8a8bf5c19ebae19a3426660cd  artboard-r4-0ddf843b915c.tar
92b85a558da187e4f40f94ad53b504a2c862e6ddda3697f4689dbcabe48be576  r4-private-files.cjs
364689972236a5c7e43118a911a8ab31f7326917918e5301cc678452cfda5b05  r4-origin-compiled.cjs
d9eed2d4c41aba6f6b7df2e5116b6bc2e093b35aa544e507affc7d67f2f7dadd  r4-upload-contract.cjs
ARTBOARD_INPUT_SHA256
DOCKER_ROOT=$(sudo docker info --format '{{.DockerRootDir}}')
FREE=$(sudo df -B1 --output=avail "$DOCKER_ROOT" | tail -n 1 | tr -d ' ')
NEEDED=$(( $(stat -c %s "$ARCHIVE") * 6 + 2147483648 ))
test "$FREE" -ge "$NEEDED"
timeout --signal=TERM --kill-after=15s 600s sudo docker image load --input "$ARCHIVE"
for IMAGE in "$API_ID" "$WEB_ID" "$SMOKE_ID" "$MIGRATOR_ID" "$BOOTSTRAP_ID"; do
 test "$(sudo docker image inspect "$IMAGE" --format '{{.Id}} {{.Os}} {{.Architecture}}')" = "$IMAGE linux amd64"
done
EVIDENCE=$(mktemp -d "$HOME/artboard-r4-native.XXXXXXXX")
test "$(stat -c %a "$EVIDENCE")" = 700
printf 'Evidence: %s\n' "$EVIDENCE"
uname -a > "$EVIDENCE/kernel.txt"
sudo docker info --format '{{json .SecurityOptions}}' > "$EVIDENCE/docker-security.json"
TOKEN=${EVIDENCE##*/}
IDS=(); NETWORK=''
cleanup() {
 local cid
 for cid in "${IDS[@]}"; do
  if sudo docker inspect "$cid" >/dev/null 2>&1; then
   test "$(sudo docker inspect "$cid" --format '{{index .Config.Labels "artboard.r4-native"}}')" = "$TOKEN" || return 1
   test "$(sudo docker inspect "$cid" --format '{{.Id}}')" = "$cid" || return 1
   sudo docker rm --force "$cid" >/dev/null
  fi
 done
 if test -n "$NETWORK"; then
  test "$(sudo docker network inspect "$NETWORK" --format '{{index .Labels "artboard.r4-native"}}')" = "$TOKEN" || return 1
  sudo docker network rm "$NETWORK" >/dev/null
 fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
sudo docker version --format '{{json .Server}}' > "$EVIDENCE/docker-server.json"
sudo docker image inspect "$API_ID" "$SMOKE_ID" > "$EVIDENCE/images.json"
# ONLY this non-sensitive inspection file is made container-readable.
chmod 0644 -- "$EVIDENCE/images.json"
test "$(stat -c %a "$EVIDENCE")" = 700
timeout 60s sudo docker run --rm --pull=never --network none --read-only --user 999:987 --cap-drop ALL \
 --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
 --memory 128m --memory-swap 128m --cpus 0.5 --pids-limit 32 \
 --mount "type=bind,src=$EVIDENCE/images.json,dst=/tmp/images.json,readonly" --entrypoint node "$SMOKE_ID" -e '
const a=require("assert/strict"),f=require("fs"),[api,smoke]=JSON.parse(f.readFileSync("/tmp/images.json"));
a.equal(api.Config.User,"999:987");a.deepEqual(smoke.RootFS.Layers.slice(0,api.RootFS.Layers.length),api.RootFS.Layers);a(smoke.RootFS.Layers.length>api.RootFS.Layers.length);console.log("Exact API/test image layer identity PASS");'
COMMON=(--pull=never --read-only --cap-drop ALL --security-opt no-new-privileges:true --security-opt apparmor=docker-default --label "artboard.r4-native=$TOKEN")
SECURITY='const f=require("fs"),a=require("assert/strict"),s=f.readFileSync("/proc/self/status","utf8");for(const k of ["CapInh","CapPrm","CapEff","CapBnd","CapAmb"])a.match(s,new RegExp("^"+k+":\\s+0+$","m"));a.match(s,/^NoNewPrivs:\s+1$/m);a.match(s,/^Seccomp:\s+2$/m);a.equal(f.readFileSync("/proc/self/attr/current","utf8").replace(/\0/g,"").trim(),"docker-default (enforce)");a.throws(()=>f.writeFileSync("/app/must-not-write","x"));'
HASH_PROBE=$(cat <<'ARTBOARD_HASH_JS'
(()=>{
'use strict';
// Run inside each final runtime image. No application initialization or network.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const packages=[],browsers=[];let files=0;
function walk(dir){
  if(!fs.existsSync(dir))return;
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);if(entry.isSymbolicLink())continue;
    if(entry.isDirectory())walk(file);
    else{
      files++;
      if(/^(?:chrome|chromium|chromium-browser|chrome-headless-shell|headless_shell|firefox|pw_run\.sh)(?:\.exe)?$/i.test(entry.name))browsers.push(file);
      if(entry.name==='package.json'){
        try{const p=JSON.parse(fs.readFileSync(file,'utf8'));if(/^(?:@playwright\/|playwright(?:-core)?$|puppeteer(?:-core)?$|@puppeteer\/)/.test(p.name||''))packages.push({file,name:p.name});}catch{}
      }
    }
  }
}
for(const root of ['/app','/opt','/usr/local','/usr/bin'])walk(root);
for(const dir of ['/opt/artboard-browsers','/ms-playwright','/root/.cache/ms-playwright','/home/node/.cache/ms-playwright','/usr/local/lib/node_modules/npm','/usr/local/lib/node_modules/corepack'])assert(!fs.existsSync(dir),dir);
assert.deepEqual(browsers,[]);assert.deepEqual(packages,[]);
for(const file of ['CapInh','CapPrm','CapEff','CapBnd','CapAmb'])assert.match(fs.readFileSync('/proc/self/status','utf8'),new RegExp('^'+file+':\\s+0+$','m'));
assert.match(fs.readFileSync('/proc/self/status','utf8'),/^NoNewPrivs:\s+1$/m);
assert.match(fs.readFileSync('/proc/self/status','utf8'),/^Seccomp:\s+2$/m);
console.log(JSON.stringify({browserFree:'PASS',filesInspected:files,browserPackages:packages.length,browserExecutables:browsers.length,uid:process.getuid(),gid:process.getgid(),capabilities:'NONE',noNewPrivileges:true,seccomp:2,node:process.version}));

})();
(()=>{const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto'),kind=process.argv[1],hashes={"deployment/vps/test/native-promotions.cjs": "a80171c31467cd0c08d0f9d9fc6ac0c536a4f533de1210665c517f6a3a0a3ea3", "deployment/vps/test/unit.cjs": "34adcb26e4977c83021a4740fa76021879d915776c244ddeaa0e10c95dd33b5a", "deployment/vps/test/rendering.cjs": "813b07efa5f123a0685a0e5ce3c02d833209fb851834376b4702ae4bf68ed863", "apps/api/dist/src/config/deployment-profile.js": "87635b0924328ca51c9dca6478e9ecfb811920b3536573a4cb768eef080955ce", "apps/api/dist/src/modules/promotions/promotion.generator.js": "fdc4ee429b00bb5722e0839145cd030822652d3e9e6fb9291822c007cdae6bd6", "apps/web/app/fonts/Alcyone-Regular.woff2": "096101e2f37aef4f3f57dd35f737b38900ee7ceb904fb05d3a7e575d533386d9", "apps/web/public/generator-fonts/DejaVuSans.ttf": "7da195a74c55bef988d0d48f9508bd5d849425c1770dba5d7bfc6ce9ed848954", "apps/web/public/generator-fonts/DejaVuSans-Bold.ttf": "e6476c1b80502924294eed40894c5b18e06c181444ca953e5334262df9c27724", "packages/promotion-renderer/native-text.cjs": "d3448117c807f25a42b1411dcb5fb4d45a2f23473b2fae3c6c6b507386fbf543", "packages/promotion-renderer/svg-fallback-metrics.json": "3d4e5bf34e48a19157557ca9944c09ebdb8d7cd2a4df9da2321c71756e618677", "deployment/vps/grants.sql": "9a2094d2f2e6959a9081d1e3b229c198225a98d32838f2261d239b0199ff49f5", "deployment/vps/roles.sql": "3205e2256ff1faa0811cb753f40e4271371dab2644eb74b7f1ed216b80f0d30b", "apps/api/dist/src/common/uploads/content.js": "0077574f950839e3e1a2d07668028ec1fec71f558fde8efc07e508d7c5c61483", "apps/api/dist/src/common/uploads/content-worker.js": "57a983b44aa7285e288a4c1a7a745056aa204d1561f6e64f78c9cd38d3d00d25", "apps/api/dist/src/common/private-file-delivery.js": "3ecc0538177050392c6ca9c6b0a4cbc7757e63f5ba2b76414d0c6b4796100a28", "apps/api/dist/src/common/private-file-errors.js": "2ca8fdb0b6bc3d0f3bed38632cce529c6ac0b56869b702456498241c5bfaa921", "apps/api/dist/src/storage/r2-storage.service.js": "ce4412ad5e1812d483f119d8259b87d70378bb0638553afac5692d72e32d60e5"};
for(const [file,expected]of Object.entries(hashes)){
 const smokeOnly=file.startsWith('deployment/vps/test/');
 const sql=file.endsWith('.sql');
 if(kind==='web'){if(!file.startsWith('packages/promotion-renderer/')&&!file.startsWith('apps/web/public/generator-fonts/'))continue;}
 else if(smokeOnly&&kind!=='render-smoke')continue;
 else if(sql&&!['migrator','bootstrap','render-smoke'].includes(kind))continue;
 const bytes=fs.readFileSync('/app/'+file);a.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected,file);
}
a.equal(process.getuid(),kind==='web'?997:999);a.equal(process.getgid(),kind==='web'?986:987);console.log('R4 compiled hashes PASS '+kind);})();
ARTBOARD_HASH_JS
)
for KIND in api web migrator bootstrap render-smoke; do
 case "$KIND" in api) IMAGE="$API_ID"; IDENTITY=999:987;; web) IMAGE="$WEB_ID"; IDENTITY=997:986;; migrator) IMAGE="$MIGRATOR_ID"; IDENTITY=999:987;; bootstrap) IMAGE="$BOOTSTRAP_ID"; IDENTITY=999:987;; render-smoke) IMAGE="$SMOKE_ID"; IDENTITY=999:987;; esac
 CID=$(sudo docker create "${COMMON[@]}" --network none --user "$IDENTITY" --memory 256m --memory-swap 256m --cpus 0.5 --pids-limit 64 \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=32m --entrypoint node "$IMAGE" -e "$SECURITY$HASH_PROBE" "$KIND")
 [[ "$CID" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$CID"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
 timeout --signal=TERM --kill-after=10s 120s sudo docker start --attach "$CID" > "$EVIDENCE/$KIND-integrity.log" 2>&1
 test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}}')" = '0 false'
done
sample() {
 local cid=$1
 sudo docker stats --no-stream --format '{{json .}}' "$cid" >> "$EVIDENCE/resources.jsonl" || true
 sudo docker exec "$cid" node -e 'const f=require("fs"),read=p=>{try{return f.readFileSync(p,"utf8").trim()}catch{return null}},used=p=>{const s=f.statfsSync(p);return Number(s.bsize)*Number(s.blocks-s.bfree)};console.log(JSON.stringify({at:new Date().toISOString(),memoryPeak:read("/sys/fs/cgroup/memory.peak"),pidsPeak:read("/sys/fs/cgroup/pids.peak"),cpu:read("/sys/fs/cgroup/cpu.stat"),tmpBytes:used("/tmp"),shmBytes:used("/dev/shm")}));' >> "$EVIDENCE/cgroup-resources.jsonl" 2>/dev/null || true
}
for SUITE in unit native-promotions rendering; do
 CID=$(sudo docker create "${COMMON[@]}" --network none --user 999:987 --memory 3g --memory-swap 3g --cpus 2 --pids-limit 256 --shm-size 512m \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=768m,uid=999,gid=987,mode=0700 --entrypoint node "$SMOKE_ID" "deployment/vps/test/$SUITE.cjs")
 [[ "$CID" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$CID"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
 sudo docker inspect "$CID" > "$EVIDENCE/$SUITE-constraints.json"
 timeout --signal=TERM --kill-after=10s 300s sudo docker start --attach "$CID" > "$EVIDENCE/$SUITE.log" 2>&1 & RUNNER=$!
 while kill -0 "$RUNNER" 2>/dev/null; do sample "$CID"; sleep 2; done
 wait "$RUNNER"
 test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}}')" = '0 false'
 printf '%s PASS\n' "$SUITE" >> "$EVIDENCE/summary.txt"
done
# Fixed content-validation regression; synthetic buffers only, no AppModule/provider.
CID=$(sudo docker create -i "${COMMON[@]}" --network none --user 999:987 --memory 768m --memory-swap 768m --cpus 1 --pids-limit 128 \
 --tmpfs /tmp:rw,nosuid,nodev,size=128m,uid=999,gid=987,mode=0700 --entrypoint node "$API_ID" -)
[[ "$CID" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$CID"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
timeout --signal=TERM --kill-after=10s 120s sudo docker start --attach --interactive "$CID" < "$UPLOAD_TEST" > "$EVIDENCE/upload-contract.log" 2>&1
test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}}')" = '0 false'
grep -E '^# fail 0$' "$EVIDENCE/upload-contract.log" >/dev/null
printf '%s\n' 'Upload content regression PASS' >> "$EVIDENCE/summary.txt"

# Actual compiled Web Origin guard; synthetic API echo is inside network:none.
CID=$(sudo docker create -i "${COMMON[@]}" --network none --user 997:986 --memory 1536m --memory-swap 1536m --cpus 1.5 --pids-limit 128 \
 --tmpfs /tmp:rw,nosuid,nodev,size=128m,uid=997,gid=986,mode=0700 --entrypoint node "$WEB_ID" -)
[[ "$CID" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$CID"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
timeout --signal=TERM --kill-after=10s 60s sudo docker start --attach --interactive "$CID" < "$ORIGIN_TEST" > "$EVIDENCE/origin.log" 2>&1
test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}}')" = '0 false'
grep -F 'R4_ORIGIN_PASS ' "$EVIDENCE/origin.log" >/dev/null
# New task-owned internal network, never the external production bridge.
NETWORK=$(sudo docker network create --internal --label "artboard.r4-native=$TOKEN" "$TOKEN-private")
printf '%s\n' "$NETWORK" > "$EVIDENCE/owned-network-id.txt"
WEB=$(sudo docker create "${COMMON[@]}" --no-healthcheck --network "$NETWORK" --network-alias a2-web --user 997:986 \
 --memory 1536m --memory-swap 1536m --cpus 1.5 --pids-limit 128 \
 --tmpfs /tmp:rw,nosuid,nodev,size=128m,uid=997,gid=986,mode=0700 \
 -e NODE_ENV=production -e ARTBOARD_DEPLOYMENT_PROFILE=vps -e SITE_BASE_URL=https://artstudio360.me \
 -e NODE_OPTIONS=--max-old-space-size=768 -e INTERNAL_API_BASE_URL=http://a2-api:4000 "$WEB_ID")
[[ "$WEB" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$WEB"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"; sudo docker start "$WEB" >/dev/null
API=$(sudo docker create -i "${COMMON[@]}" --no-healthcheck --network "$NETWORK" --network-alias a2-api --user 999:987 \
 --memory 3g --memory-swap 3g --cpus 2 --pids-limit 256 --shm-size 512m \
 --tmpfs /tmp:rw,nosuid,nodev,size=768m,uid=999,gid=987,mode=0700 \
 -e NODE_ENV=production -e APP_ENV=production -e ARTBOARD_DEPLOYMENT_PROFILE=vps -e OBSERVABILITY_ENABLED=true \
 -e UPLOAD_RECOVERY_WORKER_ENABLED=false -e R4_BROWSER_REQUIRED=false -e R4_SOURCE_SHA=0ddf843b915c2f2d3e3a03bde7fdd6bd275f5c32 \
 -e NODE_OPTIONS=--max-old-space-size=1536 --entrypoint node "$API_ID" -)
[[ "$API" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$API"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
printf '%s\n' "$NETWORK" > "$EVIDENCE/owned-network-id.txt"
sudo docker inspect "$API" "$WEB" > "$EVIDENCE/private-constraints.json"
timeout --signal=TERM --kill-after=10s 150s sudo docker start --attach --interactive "$API" < "$PRIVATE_TEST" > "$EVIDENCE/private-api.log" 2>&1 & RUNNER=$!
while kill -0 "$RUNNER" 2>/dev/null; do sample "$API"; sample "$WEB"; sleep 2; done
wait "$RUNNER"
test "$(sudo docker inspect "$API" --format '{{.State.ExitCode}} {{.State.OOMKilled}}')" = '0 false'
grep -F 'R4_COMPLETE ' "$EVIDENCE/private-api.log" >/dev/null
sudo docker logs "$WEB" > "$EVIDENCE/private-web.log" 2>&1
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
printf '%s\n' 'Native offline R4 suites PASS. STOP for evidence review; no deployment/public launch approval.' | tee -a "$EVIDENCE/summary.txt"
printf 'Evidence: %s\n' "$EVIDENCE"
# EXIT removes only recorded task-owned containers/network. Keep all files/images.

```
