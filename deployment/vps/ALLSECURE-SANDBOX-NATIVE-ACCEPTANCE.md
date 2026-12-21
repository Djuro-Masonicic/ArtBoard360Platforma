# AllSecure sandbox - identity-bound transfer and isolated native acceptance

Prepared, not executed on VPS. Follow only after independent operator authorization. No app rollout, public opening, production ENV, migration, provider request or worker activation is part of this script. Keep HTTPS maintenance503. Source commit `e1b55aac7e3b54f4836879d5d15b8079a8085b5f`, release `artboard-phase1-d9d6409ba9`, fingerprint `310750840b45fb6b5cabc410896ca720cb19c740554ca86f9f11d89b4df05a07`.

## A. Windows PowerShell (verify then transfer; no registry or Git push)

The SSH destination is intentionally requested at execution time from the operator; no guessed IP or unverified SSH host key. First verify its known_hosts fingerprint using the existing trusted DevOps channel. The block refuses existing remote directories and local checksum mismatches. It selects only the manifest file list, never scanner caches, ENV files or unrelated archives.

```powershell
$ErrorActionPreference = 'Stop'
$Package = 'C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\allsecure-sandbox-artboard-phase1-d9d6409ba9-20261221T085935Z'
$ExpectedManifest = 'b6eb47449c97d813945b31f88182260b11a441c0f99729d9a9996723439f80a5'
$Archive = 'artboard-allsecure-sandbox-e1b55aac7e3b.tar'
$Remote = 'artboard-allsecure-d9d6409ba9-20261221T085935Z'
if (-not (Test-Path -LiteralPath $Package -PathType Container)) { throw 'Package directory missing' }
if ($Package -match '(?i)OneDrive' -or $Package.StartsWith('C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-allsecure-sandbox', [StringComparison]::OrdinalIgnoreCase)) { throw 'Package must be outside OneDrive/worktree' }
$ManifestPath = Join-Path $Package 'TRANSFER-SHA256SUMS'
if ((Get-FileHash -LiteralPath $ManifestPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $ExpectedManifest) { throw 'Manifest identity mismatch' }
$Files = @($ManifestPath)
foreach ($Line in Get-Content -LiteralPath $ManifestPath) {
    if ($Line -notmatch '^([0-9a-f]{64})  ([A-Za-z0-9_.-]+)$') { throw 'Malformed manifest entry' }
    $Expected = $Matches[1]; $Name = $Matches[2]
    $File = Join-Path $Package $Name
    if (-not (Test-Path -LiteralPath $File -PathType Leaf)) { throw "Missing $Name" }
    if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Expected) { throw "Hash mismatch: $Name" }
    $Files += $File
}
if ((Get-Item -LiteralPath (Join-Path $Package $Archive)).Length -ne 519431168) { throw 'Archive size mismatch' }
Write-Host 'Local archive, receipt, companions, evidence and manifest verified.'
$Vps = Read-Host 'Approved SSH destination (deploy@host from DevOps)'
if ($Vps -notmatch '^deploy@[A-Za-z0-9.-]+$') { throw 'Invalid SSH destination' }
& ssh -o StrictHostKeyChecking=yes $Vps "set -eu; umask 077; test ! -e '$Remote'; mkdir -m 700 -- '$Remote'"
if ($LASTEXITCODE -ne 0) { throw 'Remote preflight/directory creation failed; do not overwrite an existing transfer' }
& scp -o StrictHostKeyChecking=yes @Files "${Vps}:${Remote}/"
if ($LASTEXITCODE -ne 0) { throw 'Transfer incomplete; do not execute native test' }
Write-Host 'Transferred. Continue with Debian block only after separate acceptance authorization.'
```

## B. Native Netcup Debian (copy-paste only after approval)

Existing host Docker expected29.10.2/d47b472; non-WSL Debian amd64, builtin seccomp and AppArmor must match. If version/policy differs, stop for review; do not edit assertions to obtain PASS. No source checkout/ENV file is needed. At least5GiB available RAM and Docker free disk >=6x TAR size +2GiB are required by the script. Container limits: API tests3GiB/2CPU/PIDs256/tmp768MiB/shm512MiB; Web1.5GiB/1.5CPU/PIDs128/tmp128MiB; lighter probes128-768MiB. These are limits, not new measured VPS consumption. Private mocks share only a fresh internal network; all other probes network:none. Ports are never published.

```bash
set -Eeuo pipefail
umask 077
cd -- "$HOME/artboard-allsecure-d9d6409ba9-20261221T085935Z"
printf '%s  %s\n' 'b6eb47449c97d813945b31f88182260b11a441c0f99729d9a9996723439f80a5' TRANSFER-SHA256SUMS | sha256sum --check --strict
sha256sum --check --strict TRANSFER-SHA256SUMS
test "$(stat -c %s 'artboard-allsecure-sandbox-e1b55aac7e3b.tar')" = '519431168'
sudo -v
timeout --signal=TERM --kill-after=20s 1800s bash ./allsecure-native-acceptance.sh
```

The script verifies all five image IDs/platforms before use and refuses conflicting pre-existing tags before load. It does not start production entrypoints or migrate/bootstrap a DB. Synthetic tests assert native Generator/Portfolio/Guest/QR and browser-free content, exact sandbox6/6, upload validation, systemic Origin/auth matrix and private delivery/retry/cancellation limits. Public-key digest is checked in Web static JS without printing its value. Result files include logs, constraints, docker/kernel/security, resource samples and final summary. AppArmor must actually report docker-default(enforce), capabilities0, NNP1 and seccomp2; it never disables browser sandbox/security or changes host policy.

## C. Results and cleanup

The script prints its unique evidence directory (`$HOME/artboard-allsecure-native.XXXXXXXX`). Preserve it and send its summary/logs through the approved channel. After success, check summary.txt, sandbox-policy.log (6 pass/0 fail), origin.log (R4_ORIGIN_PASS), private-api.log (R4_COMPLETE), unit/native-promotions/rendering logs and integrity logs. Exact log markers inherited from R4 are intentional; the image, archive and companion hashes are new and verified. Missing cgroup samples on short-lived processes do not mean zero memory use; no OOM and all exit checks are mandatory.

EXIT cleanup removes only exact recorded container IDs and the network with the matching unique task label. It preserves all images, transfer files, prior evidence and production resources. On interrupted SSH/session or forced termination, use this guarded cleanup block; choose only the printed evidence directory. No prune, recursive delete, production network or image deletion is allowed.

```bash
set -Eeuo pipefail
umask 077
read -r -p 'Exact evidence directory printed by this test: ' EVIDENCE
EVIDENCE=$(realpath -e -- "$EVIDENCE")
case "$EVIDENCE" in "$HOME"/artboard-allsecure-native.*) ;; *) echo 'Wrong evidence path' >&2; exit 1;; esac
test -d "$EVIDENCE"
test -O "$EVIDENCE"
TOKEN=${EVIDENCE##*/}
test "$(stat -c %a "$EVIDENCE")" = 700
sudo -v
if test -f "$EVIDENCE/owned-container-ids.txt"; then
 while IFS= read -r CID; do
  [[ "$CID" =~ ^[0-9a-f]{64}$ ]]
  if sudo docker inspect "$CID" >/dev/null 2>&1; then
   test "$(sudo docker inspect "$CID" --format '{{index .Config.Labels "artboard.allsecure-native"}}')" = "$TOKEN"
   test "$(sudo docker inspect "$CID" --format '{{.Id}}')" = "$CID"
   sudo docker rm --force "$CID" >/dev/null
  fi
 done < "$EVIDENCE/owned-container-ids.txt"
fi
if test -s "$EVIDENCE/owned-network-id.txt"; then
 NETWORK=$(cat "$EVIDENCE/owned-network-id.txt")
 [[ "$NETWORK" =~ ^[0-9a-f]{64}$ ]]
 if sudo docker network inspect "$NETWORK" >/dev/null 2>&1; then
  test "$(sudo docker network inspect "$NETWORK" --format '{{index .Labels "artboard.allsecure-native"}}')" = "$TOKEN"
  sudo docker network rm "$NETWORK" >/dev/null
 fi
fi
echo 'Only this test owned resources removed; evidence and images retained.'
```

PASS requires every script assertion, expected test result and OOM=false check, exact identities, native enforced policy, maintained503 and cleanup. FAIL/timeouts/policy mismatch keep maintenance and stop for evidence review. No automatic promotion/rollout. Known local64/65 CV discrepancy remains open even if native smoke passes; the native test does not run that entire DB payment suite and does not convert it to65/65. Current security/provider/ingress/risk gates remain as in final handoff.

## Reviewed acceptance sources (documentation only; execute manifest-pinned files)

The following exact sources are recorded here for Git review without adding new build inputs. Markdown is excluded by the existing source-fingerprint contract. Operator must use the checksum-verified files above, not old R4 scripts.

### allsecure-native-acceptance.sh

SHA256 `2483d841bed140d17123cc6424c1e51bc2e3407e8a93c0ec19c0754fee2c1502`.

```bash
#!/usr/bin/env bash
# Prepared only. Execute on native VPS only after separate operator approval.
set -Eeuo pipefail
umask 077
BASE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
cd -- "$BASE"
test "$(uname -m)" = x86_64
! uname -r | grep -Eiq 'microsoft|wsl'
test "$(. /etc/os-release; printf '%s' "$ID")" = debian
test "$(curl --max-time 15 --silent --output /dev/null --write-out '%{http_code}' https://artstudio360.me/)" = 503
sudo -v
test "$(sudo docker version --format '{{.Server.Version}} {{.Server.GitCommit}}')" = '29.10.2 d47b472'
sudo docker info --format '{{json .SecurityOptions}}' | grep -F 'name=seccomp,profile=builtin' >/dev/null
sudo docker info --format '{{json .SecurityOptions}}' | grep -F 'name=apparmor,profile=default' >/dev/null
awk '/MemAvailable:/ {if ($2 < 5242880) exit 1; found=1} END {if (!found) exit 1}' /proc/meminfo
# Fail on an existing conflicting tag BEFORE load. Never replace R3/fallback.
API_ID=sha256:eca2a67dea9ee2b3d43a4a4c10ca0e469b2defd5e935c6d08f41decc13c378d4
WEB_ID=sha256:e1cc94012688c2ad740600acd70290e139287f142000e7584aaf65ab45786a1e
MIGRATOR_ID=sha256:6cc9deaa6c8d0d60b7600d96793ec5c7d820867e218b9efb8b0c8524f472c658
BOOTSTRAP_ID=sha256:8f05a2296e0720e46cc10bf0230b713407b0153c2be0deb2c8e62dd42ded721c
SMOKE_ID=sha256:1f43580520d01771c45648aa0158df65203029f8d2fe91df29790da0bbe06765
RELEASE=artboard-phase1-d9d6409ba9
ARCHIVE=artboard-allsecure-sandbox-e1b55aac7e3b.tar
PRIVATE_TEST=sandbox-private-files.cjs
ORIGIN_TEST=sandbox-origin.cjs
UPLOAD_TEST=sandbox-upload-contract.cjs
for KIND in api web migrator bootstrap render-smoke; do
 case "$KIND" in api) EXPECT="$API_ID";; web) EXPECT="$WEB_ID";; migrator) EXPECT="$MIGRATOR_ID";; bootstrap) EXPECT="$BOOTSTRAP_ID";; render-smoke) EXPECT="$SMOKE_ID";; esac
 TAG="artboard-$KIND:$RELEASE"
 if sudo docker image inspect "$TAG" >/dev/null 2>&1; then test "$(sudo docker image inspect "$TAG" --format '{{.Id}}')" = "$EXPECT"; fi
done

sha256sum --check --strict <<'ARTBOARD_INPUT_SHA256'
14536b7531b4ae8f0e080cec76622dcd8f27e32a59e4cb0d37aa3c23306c2174  artboard-allsecure-sandbox-e1b55aac7e3b.tar
69a683a1184594a4ab2db9a4a142dd6b5b6b310ea5d502ad0aac7007e5d99203  sandbox-private-files.cjs
7198b2a182e8e9f4644bd182b4e01f44ef74eb626f87517f6de258a4d9fbe156  sandbox-origin.cjs
d9eed2d4c41aba6f6b7df2e5116b6bc2e093b35aa544e507affc7d67f2f7dadd  sandbox-upload-contract.cjs
381af576aec81dd71eb314de088fc8cfd7f5a986a7a31b192f9bedf6a138ace7  sandbox-policy.cjs
2e92fd4f17c9b9f945e7ef26d5de296cdbac2af6537601dcb5ff9db434fd2c0d  build-receipt.json
ARTBOARD_INPUT_SHA256
DOCKER_ROOT=$(sudo docker info --format '{{.DockerRootDir}}')
FREE=$(sudo df -B1 --output=avail "$DOCKER_ROOT" | tail -n 1 | tr -d ' ')
NEEDED=$(( $(stat -c %s "$ARCHIVE") * 6 + 2147483648 ))
test "$FREE" -ge "$NEEDED"
timeout --signal=TERM --kill-after=15s 600s sudo docker image load --input "$ARCHIVE"
for IMAGE in "$API_ID" "$WEB_ID" "$SMOKE_ID" "$MIGRATOR_ID" "$BOOTSTRAP_ID"; do
 test "$(sudo docker image inspect "$IMAGE" --format '{{.Id}} {{.Os}} {{.Architecture}}')" = "$IMAGE linux amd64"
done
EVIDENCE=$(mktemp -d "$HOME/artboard-allsecure-native.XXXXXXXX")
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
   test "$(sudo docker inspect "$cid" --format '{{index .Config.Labels "artboard.allsecure-native"}}')" = "$TOKEN" || return 1
   test "$(sudo docker inspect "$cid" --format '{{.Id}}')" = "$cid" || return 1
   sudo docker rm --force "$cid" >/dev/null
  fi
 done
 if test -n "$NETWORK"; then
  test "$(sudo docker network inspect "$NETWORK" --format '{{index .Labels "artboard.allsecure-native"}}')" = "$TOKEN" || return 1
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
CID=$(sudo docker create -i --label "artboard.allsecure-native=$TOKEN" --pull=never --network none --read-only --user 999:987 --cap-drop ALL \
 --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
 --memory 128m --memory-swap 128m --cpus 0.5 --pids-limit 32 \
 --mount "type=bind,src=$EVIDENCE/images.json,dst=/tmp/images.json,readonly" --entrypoint node "$SMOKE_ID" -e '
const a=require("assert/strict"),f=require("fs"),[api,smoke]=JSON.parse(f.readFileSync("/tmp/images.json"));
a.equal(api.Config.User,"999:987");a.deepEqual(smoke.RootFS.Layers.slice(0,api.RootFS.Layers.length),api.RootFS.Layers);a(smoke.RootFS.Layers.length>api.RootFS.Layers.length);console.log("Exact API/test image layer identity PASS");')
[[ "$CID" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$CID"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
timeout --signal=TERM --kill-after=10s 60s sudo docker start --attach "$CID" > "$EVIDENCE/layer-identity.log" 2>&1
test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}}')" = '0 false'

COMMON=(--pull=never --read-only --cap-drop ALL --security-opt no-new-privileges:true --security-opt apparmor=docker-default --label "artboard.allsecure-native=$TOKEN")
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
(()=>{const fs=require('fs'),a=require('assert/strict'),crypto=require('crypto'),kind=process.argv[1],hashes={"deployment/vps/test/native-promotions.cjs": "a80171c31467cd0c08d0f9d9fc6ac0c536a4f533de1210665c517f6a3a0a3ea3", "deployment/vps/test/unit.cjs": "34adcb26e4977c83021a4740fa76021879d915776c244ddeaa0e10c95dd33b5a", "deployment/vps/test/rendering.cjs": "813b07efa5f123a0685a0e5ce3c02d833209fb851834376b4702ae4bf68ed863", "apps/api/dist/src/config/deployment-profile.js": "87635b0924328ca51c9dca6478e9ecfb811920b3536573a4cb768eef080955ce", "apps/api/dist/src/modules/promotions/promotion.generator.js": "fdc4ee429b00bb5722e0839145cd030822652d3e9e6fb9291822c007cdae6bd6", "apps/web/app/fonts/Alcyone-Regular.woff2": "096101e2f37aef4f3f57dd35f737b38900ee7ceb904fb05d3a7e575d533386d9", "apps/web/public/generator-fonts/DejaVuSans.ttf": "7da195a74c55bef988d0d48f9508bd5d849425c1770dba5d7bfc6ce9ed848954", "apps/web/public/generator-fonts/DejaVuSans-Bold.ttf": "e6476c1b80502924294eed40894c5b18e06c181444ca953e5334262df9c27724", "packages/promotion-renderer/native-text.cjs": "d3448117c807f25a42b1411dcb5fb4d45a2f23473b2fae3c6c6b507386fbf543", "packages/promotion-renderer/svg-fallback-metrics.json": "3d4e5bf34e48a19157557ca9944c09ebdb8d7cd2a4df9da2321c71756e618677", "deployment/vps/grants.sql": "9a2094d2f2e6959a9081d1e3b229c198225a98d32838f2261d239b0199ff49f5", "deployment/vps/roles.sql": "3205e2256ff1faa0811cb753f40e4271371dab2644eb74b7f1ed216b80f0d30b", "apps/api/dist/src/common/uploads/content.js": "0077574f950839e3e1a2d07668028ec1fec71f558fde8efc07e508d7c5c61483", "apps/api/dist/src/common/uploads/content-worker.js": "57a983b44aa7285e288a4c1a7a745056aa204d1561f6e64f78c9cd38d3d00d25", "apps/api/dist/src/common/private-file-delivery.js": "3ecc0538177050392c6ca9c6b0a4cbc7757e63f5ba2b76414d0c6b4796100a28", "apps/api/dist/src/common/private-file-errors.js": "2ca8fdb0b6bc3d0f3bed38632cce529c6ac0b56869b702456498241c5bfaa921", "apps/api/dist/src/storage/r2-storage.service.js": "ce4412ad5e1812d483f119d8259b87d70378bb0638553afac5692d72e32d60e5", "apps/api/dist/src/config/allsecure-sandbox-policy.js": "d91b66867f8a3ae2068accc9aa0a51cb9e0af722dcf98cfb9dc25b73b351d537", "apps/api/dist/src/config/env.js": "aa41162a2c929cc94976189792eb79451d38992715a65b769aaf311e5e1aad0a", "apps/api/dist/src/config/runtime-policy.js": "61351c363255ef19b9538453fd27aafddf5f3abcd37f6ea4b50e5acec6f79dd4", "apps/api/dist/src/config/payment-availability.js": "b523f0dd5620ab3acd4a68aeb06faa2a1ad5bb721d315f5831671032844c41de", "apps/api/dist/src/modules/payments/allsecure-gateway.service.js": "840c52883ce60ce7592e149346666535bd42a3837e6bcca8afbbb4e0c80ee612", "apps/api/dist/src/modules/payments/allsecure-webhook.guard.js": "b5d53a0b87421488e517b45e3b9dd427ee12eb15d56e4d09c5866f85a13cec42", "apps/api/dist/src/modules/payments/premium-billing.service.js": "289fa55d840faae8fda6b4b3fcfaa84e7eb336c2526ae00ac12b9f32afb7887e", "apps/api/dist/src/modules/payments/premium-card.service.js": "8f713044d7c7670ce5d82a9160073970534778b12d87c8f3181b7338036bc82d", "apps/api/dist/src/modules/payments/premium-sandbox-review.js": "107e169ddb6c60409f814bf20451a87def440219be0e1b9ad250799f81eacea0", "apps/api/dist/src/modules/portfolio-projects/portfolio-payment-context.service.js": "07eab61e1832c89f9c7cbfd3b1e5c615de3991a68ce3d1edd2ed5bfe7652f369"};
for(const [file,expected]of Object.entries(hashes)){
 const smokeOnly=file.startsWith('deployment/vps/test/');
 const sql=file.endsWith('.sql');
 if(kind==='web'){if(!file.startsWith('packages/promotion-renderer/')&&!file.startsWith('apps/web/public/generator-fonts/'))continue;}
 else if(smokeOnly&&kind!=='render-smoke')continue;
 else if(sql&&!['migrator','bootstrap','render-smoke'].includes(kind))continue;
 const bytes=fs.readFileSync('/app/'+file);a.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected,file);
}

if(kind==='web'){
 let matches=0,bundles=0;const expected='25809965722489f689c6253dbf647922c3559f57668670edf5e22645b72977e7';
 function walk(p){for(const e of fs.readdirSync(p,{withFileTypes:true})){const q=require('path').join(p,e.name);if(e.isDirectory())walk(q);else if(e.isFile()&&q.endsWith('.js')){bundles++;const text=fs.readFileSync(q,'utf8');for(const m of text.matchAll(/(["'])([A-Za-z0-9_-]{20})\1/g)){if(crypto.createHash('sha256').update(m[2]).digest('hex')===expected)matches++;}}}}
 walk('/app/apps/web/.next/static');a(matches>0,'Existing public integration key must be present');console.log(JSON.stringify({publicKeySha256:expected,matches,bundles}));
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

# Compiled sandbox policy/transport regressions. Every provider is synthetic.
CID=$(sudo docker create -i "${COMMON[@]}" --network none --user 999:987 --workdir /app/apps/api --memory 768m --memory-swap 768m --cpus 1 --pids-limit 128 \
 --tmpfs /tmp:rw,nosuid,nodev,size=128m,uid=999,gid=987,mode=0700 -e ARTBOARD_COMPILED_TEST=true --entrypoint node "$API_ID" -)
[[ "$CID" =~ ^[0-9a-f]{64}$ ]]; IDS+=("$CID"); printf '%s\n' "${IDS[@]}" > "$EVIDENCE/owned-container-ids.txt"
timeout --signal=TERM --kill-after=10s 120s sudo docker start --attach --interactive "$CID" < sandbox-policy.cjs > "$EVIDENCE/sandbox-policy.log" 2>&1
test "$(sudo docker inspect "$CID" --format '{{.State.ExitCode}} {{.State.OOMKilled}}')" = '0 false'
grep -E '^# pass 6$' "$EVIDENCE/sandbox-policy.log" >/dev/null
grep -E '^# fail 0$' "$EVIDENCE/sandbox-policy.log" >/dev/null
printf '%s\n' 'Compiled sandbox policy 6/6 PASS; no real provider operations' >> "$EVIDENCE/summary.txt"

# New task-owned internal network, never the external production bridge.
NETWORK=$(sudo docker network create --internal --label "artboard.allsecure-native=$TOKEN" "$TOKEN-private")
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
 -e UPLOAD_RECOVERY_WORKER_ENABLED=false -e R4_BROWSER_REQUIRED=false -e R4_SOURCE_SHA=e1b55aac7e3b54f4836879d5d15b8079a8085b5f \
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
printf '%s\n' 'Native isolated AllSecure package suites PASS. STOP for evidence review; no deployment/public launch approval.' | tee -a "$EVIDENCE/summary.txt"
printf 'Evidence: %s\n' "$EVIDENCE"
# EXIT removes only recorded task-owned containers/network. Keep all files/images.

```

### sandbox-policy.cjs

SHA256 `381af576aec81dd71eb314de088fc8cfd7f5a986a7a31b192f9bedf6a138ace7`.

```javascript
'use strict';
// Synthetic configuration and mocked transports only. Never load dotenv/AppModule.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const compiled=process.env.ARTBOARD_COMPILED_TEST==='true';
if(!compiled)require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
require('reflect-metadata');
const base=compiled?'/app/apps/api/dist/src/':'../src/';
const policy=()=>({NODE_ENV:'production',APP_ENV:'production',ARTBOARD_DEPLOYMENT_PROFILE:'vps',
  VPS_RESOURCE_ACKNOWLEDGEMENT:'dedicated-production-resources',ADMIN_AUTO_SEED:'false',
  PROMOTION_WORKER_ENABLED:'false',PORTFOLIO_RECOVERY_WORKER_ENABLED:'false',BILLING_WORKER_ENABLED:'false',
  ALLSECURE_SANDBOX_ENABLED:'true',ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT:'sandbox-only-no-real-charges',PREMIUM_RECURRING_ENABLED:'true',
  ALLSECURE_API_ORIGIN:'https://asxgw.paymentsandbox.cloud',ALLSECURE_API_KEY:'synthetic-only',ALLSECURE_API_USERNAME:'synthetic-user',
  ALLSECURE_API_PASSWORD:'synthetic-password',ALLSECURE_SHARED_SECRET:'synthetic-shared-secret',
  DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',
  R2_BUCKET_NAME:'fixture-production-public',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-production-private',R2_PUBLIC_URL:'https://media.example.invalid',
  WEB_ORIGIN:'https://site.example.invalid',SITE_BASE_URL:'https://site.example.invalid',ADMIN_AUTH_SECRET:'0123456789abcdef'.repeat(4)});
Object.assign(process.env,policy());
global.fetch=async()=>{throw Error('No real provider requests allowed')};
const {readRuntimePolicy}=require(base+'config/runtime-policy');
const {env}=require(base+'config/env');
const {allsecureSandboxPaymentsEnabled,oneTimePaymentsEnabled}=require(base+'config/payment-availability');
const {AllSecureGatewayService}=require(base+'modules/payments/allsecure-gateway.service');
const {AllSecureWebhookGuard}=require(base+'modules/payments/allsecure-webhook.guard');
const {PremiumBillingService}=require(base+'modules/payments/premium-billing.service');
const {PortfolioPaymentContextService}=require(base+'modules/portfolio-projects/portfolio-payment-context.service');
const {buildPaymentReceipt}=require(base+'modules/payments/payment-receipt');
const {createAllSecureSignature}=require(base+'modules/payments/allsecure-signature');
const audit={record:async()=>{},markSignature:()=>{},payload:v=>v,body:()=>({}),};

test('VPS explicit sandbox preserves production policy, all other initial workers stay off',()=>{
  const p=readRuntimePolicy(policy());assert.equal(p.vps,true);assert.equal(p.allsecureVpsSandboxEnabled,true);
  assert.equal(p.autoSeedAdmin,false);assert.equal(p.promotionWorkerEnabled,false);assert.equal(p.portfolioRecoveryWorkerEnabled,false);
  assert.equal(env.appEnv,'production');assert.equal(env.premiumRecurringEnabled,true);assert.equal(env.billingWorkerEnabled,false);
  assert.equal(allsecureSandboxPaymentsEnabled(),true);assert.equal(oneTimePaymentsEnabled(),true);
  new AllSecureGatewayService(audit).assertConfigured();
  new PremiumBillingService().enabled();
  const catalog=new PortfolioPaymentContextService().catalog();assert.equal(catalog.allsecureSandboxEnabled,true);assert.equal(catalog.checkoutAvailable,true);
  assert.equal(buildPaymentReceipt({result:'OK'},'synthetic-order','PAID',490,new Date(),'PORTFOLIO').sandbox,true);
});

test('missing/invalid acknowledgement and non-sandbox endpoints fail closed',()=>{
  for(const [key,values]of Object.entries({ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT:[undefined,'',' sandbox-only-no-real-charges','sandbox-only-no-real-charges ','live'],
    ALLSECURE_API_ORIGIN:['https://live.example.invalid','http://asxgw.paymentsandbox.cloud','https://asxgw.paymentsandbox.cloud/','https://asxgw.paymentsandbox.cloud.evil.invalid'],
    ALLSECURE_SANDBOX_ENABLED:['false',undefined],PREMIUM_RECURRING_ENABLED:[undefined,'yes'],ARTBOARD_DEPLOYMENT_PROFILE:[undefined,' vps','VPS']})){
    for(const value of values)assert.throws(()=>readRuntimePolicy({...policy(),[key]:value}),key);
  }
  const disabled={...policy(),ALLSECURE_SANDBOX_ENABLED:'false',PREMIUM_RECURRING_ENABLED:'false'};
  delete disabled.ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT;
  assert.equal(readRuntimePolicy(disabled).allsecureVpsSandboxEnabled,false);
  assert.throws(()=>readRuntimePolicy({...disabled,BILLING_WORKER_ENABLED:'true'}));
});

test('explicit sandbox never relaxes TEST routing, TLS profile, startup seeding or accelerated billing bans',()=>{
  for(const [key,value]of Object.entries({EMAIL_TEST_RECIPIENT:'fixture@example.invalid',PAYMENT_TEST_COPY_EMAIL:'fixture@example.invalid',
    ADMIN_AUTO_SEED:'true',ADMIN_SEED_PASSWORD:'synthetic',APP_ENV:'staging',NODE_ENV:'test',
    R2_BUCKET_NAME:'artboard-platform',R2_PRIVATE_PDF_BUCKET_NAME:'fixture-production-public',
    PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED:'true',PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE:'true'}))assert.throws(()=>readRuntimePolicy({...policy(),[key]:value}),key);
  assert.equal(readRuntimePolicy({...policy(),BILLING_WORKER_ENABLED:'true'}).allsecureVpsSandboxEnabled,true);
});

test('legacy TEST defaults need no new variable, production without the explicit exception stays disabled',()=>{
  assert.equal(readRuntimePolicy({NODE_ENV:'production',APP_ENV:'staging'}).allsecureVpsSandboxEnabled,false);
  const saved=env.runtimePolicy;
  try{env.runtimePolicy={...saved,allsecureVpsSandboxEnabled:false};
    assert.equal(allsecureSandboxPaymentsEnabled(),false);assert.equal(oneTimePaymentsEnabled(),false);
    assert.throws(()=>new AllSecureGatewayService(audit).assertConfigured());assert.throws(()=>new PremiumBillingService().enabled());
    env.appEnv='staging';assert.equal(allsecureSandboxPaymentsEnabled(),true);
  }finally{env.runtimePolicy=saved;env.appEnv='production';}
});

test('gateway refuses live origin and missing credentials even after startup',()=>{
  const gateway=new AllSecureGatewayService(audit);
  for(const key of ['allsecureApiUsername','allsecureApiPassword','allsecureApiKey','allsecureSharedSecret','allsecureApiOrigin']){
    const old=env[key];try{env[key]=undefined;assert.throws(()=>gateway.assertConfigured());}finally{env[key]=old;}
  }
  const old=env.allsecureApiOrigin;try{env.allsecureApiOrigin='https://live.example.invalid';assert.throws(()=>gateway.assertConfigured());}finally{env.allsecureApiOrigin=old;}
});

test('VPS sandbox accepts a signed callback; unsigned, altered and disabled callbacks fail',async()=>{
  const body=Buffer.from(JSON.stringify({result:'OK',merchantTransactionId:'00000000-0000-4000-8000-000000000001'}));
  const date=new Date().toUTCString(),contentType='application/json',requestUri='/payments/allsecure/webhook';
  const signature=createAllSecureSignature({method:'POST',requestUri,body,date,contentType,sharedSecret:env.allsecureSharedSecret});
  const request={method:'POST',originalUrl:requestUri,rawBody:body,body:JSON.parse(body),headers:{'content-type':contentType,'x-date':date,'x-signature':signature}};
  const context={switchToHttp:()=>({getRequest:()=>request})},guard=new AllSecureWebhookGuard(audit);
  assert.equal(await guard.canActivate(context),true);
  request.rawBody=Buffer.from('{}');await assert.rejects(()=>guard.canActivate(context),e=>e.getStatus()===401);
  request.rawBody=body;delete request.headers['x-signature'];await assert.rejects(()=>guard.canActivate(context),e=>e.getStatus()===401);
  const old=env.runtimePolicy;try{env.runtimePolicy={...old,allsecureVpsSandboxEnabled:false};await assert.rejects(()=>guard.canActivate(context),e=>e.getStatus()===503);}finally{env.runtimePolicy=old;}
});

```

### sandbox-origin.cjs

SHA256 `7198b2a182e8e9f4644bd182b4e01f44ef74eb626f87517f6de258a4d9fbe156`.

```javascript
'use strict';
// Run against immutable compiled Web through an isolated Nginx TLS reverse proxy.
// All API/auth/analytics/mail/payment operations terminate in this synthetic echo.
const http=require('http'),https=require('https'),fs=require('fs'),assert=require('assert/strict');
const id='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002',origin='https://artstudio360.me',calls=[],results=[];
const cookie='artboard_artist_session=synthetic-artist; artboard_admin_session=synthetic-admin; portfolio_delivery_'+id+'='+'a'.repeat(64);
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const rows=[];
const add=(method,path,target,body={},options={})=>rows.push({method,path,target,body,...options});
for(const[method,path,target,body]of[
 ['PATCH','/artist/profile','/artists/'+id,{}],['POST','/artist/change-password','/auth/artist/change-password',{}],
 ['PATCH','/artist/artworks/'+id,'/artworks/'+id,{}],['DELETE','/artist/artworks/'+id,'/artworks/'+id,{}],
 ['POST','/artist/opportunities/'+id+'/apply','/opportunities/'+id+'/apply',{}],
 ['DELETE','/artist/portfolio-projects/'+id,'/portfolio-projects/me/'+id,{}],['POST','/artist/portfolio-projects/from-profile','/portfolio-projects/from-profile',{}],
 ['POST','/admin/opportunities','/opportunities',{}],['PATCH','/admin/opportunities/'+id,'/opportunities/'+id,{}],['DELETE','/admin/opportunities/'+id,'/opportunities/'+id,{}],
 ['PATCH','/admin/submissions/'+id,'/artist-submissions/'+id,{}],['POST','/admin/submissions/'+id+'/request-revision','/artist-submissions/'+id+'/request-revision',{}],
 ['POST','/admin/portfolios/'+id+'/generate-pdf','/admin/portfolio-projects/'+id+'/generate-pdf',{}],
 ['PATCH','/artist/dashboard/profile','/artist/dashboard/profile',{}],['PATCH','/artist/dashboard/preferences','/artist/dashboard/preferences',{}],['POST','/artist/dashboard/deletion-request','/artist/dashboard/deletion-request',{}],
 ['POST','/artist/collections','/artist/collections',{}],['PUT','/artist/collections/snapshot','/artist/collections/snapshot',{}],['PUT','/artist/collections/order','/artist/collections/order',{}],['PUT','/artist/collections/membership','/artist/collections/membership',{}],
 ['PATCH','/artist/collections/'+id,'/artist/collections/'+id,{}],['DELETE','/artist/collections/'+id,'/artist/collections/'+id,{}],['PUT','/artist/collections/'+id+'/artworks/order','/artist/collections/'+id+'/artworks/order',{}],
 ['POST','/artist/collections/'+id+'/cover','/artist/collections/'+id+'/cover',{}],
 ['PUT','/artist/promotions/draft','/artist/promotions/draft',{}],['POST','/artist/promotions/generations','/artist/promotions/generations',{}],['POST','/artist/promotions/purchases','/artist/promotions/purchases',{}],
 ['PUT','/artist/qr-cards/draft','/artist/qr-cards/draft',{}],['POST','/artist/qr-cards/exports','/artist/qr-cards/exports',{}],
 ['POST','/artist/subscription','/artist-subscriptions/platinum-request',{}],['DELETE','/artist/subscription','/artist-subscriptions/platinum-request',{}],['POST','/artist/subscription/cancel','/artist-subscriptions/cancel',{}],['POST','/artist/subscription/reactivate','/artist-subscriptions/reactivate',{}],
 ['POST','/artist/subscription/billing/intents','/artist-subscriptions/billing/intents',{}],['POST','/artist/subscription/billing/amount','/artist-subscriptions/billing/amount',{}],['POST','/artist/subscription/billing/card-removals','/artist-subscriptions/billing/card-removals',{}],['POST','/artist/subscription/billing/sandbox-renewal','/artist-subscriptions/billing/sandbox-renewal',{}],
 ['POST','/artist/subscription/billing/attempts/'+id+'/allsecure-payment','/payments/allsecure/premium/attempts/'+id+'/debit',{}],
 ['POST','/artist/promotions/purchases/'+id+'/allsecure-payment','/payments/allsecure/generator/purchases/'+id+'/debit',{}],['POST','/artist/promotions/purchases/'+id+'/retry','/payments/allsecure/generator/purchases/'+id+'/retry',{}],
 ['POST','/portfolio-commerce/purchases/'+id+'/allsecure-payment','/payments/allsecure/purchases/'+id+'/debit',{}],['POST','/portfolio-commerce/purchases/'+id+'/retry','/payments/allsecure/purchases/'+id+'/retry',{}],
 ['POST','/portfolio-commerce/purchases/'+id+'/email-access','/portfolio-commerce/purchases/'+id,{token:'a'.repeat(64)}],
 ['PATCH','/portfolio-projects/'+id,'/portfolio-projects/public/'+id,{}],['PATCH','/portfolio-projects/'+id+'/actions/artworks/'+other,'/portfolio-projects/public/'+id+'/artworks/'+other,{}],
 ['POST','/portfolio-projects/'+id+'/actions/share','/portfolio-projects/me/'+id+'/share',{}],['DELETE','/portfolio-projects/'+id+'/actions/share','/portfolio-projects/me/'+id+'/share',{}],
 ['POST','/portfolio-projects/'+id+'/actions/collections/commands','/portfolio-projects/me/'+id+'/collections/commands',{}],['POST','/portfolio-projects/'+id+'/actions/collections/preview-pdf','/portfolio-projects/me/'+id+'/collections/preview-pdf',{}],
 ['POST','/portfolio-projects/'+id+'/actions/collections/live-preview','/portfolio-projects/me/'+id+'/collections/live-preview',{}],
 ['POST','/portfolio-projects/'+id+'/actions/collections/'+other+'/cover','/portfolio-projects/me/'+id+'/collections/'+other+'/cover',{}],
 ['POST','/portfolio-projects/'+id+'/actions/live-preview?paged=1','/portfolio-projects/public/'+id+'/live-preview?paged=1',{}],
 ['POST','/portfolio-projects/'+id+'/actions/generate-pdf','/portfolio-projects/public/'+id+'/generate-pdf',{}],
 ['POST','/portfolio-editor/live-preview?paged=1','/portfolio-projects/editor/live-preview?paged=1',{}],
 ...['save','preview','detailed-preview','test-export'].map(action=>['POST','/portfolio-editor/'+action,'/portfolio-projects/editor/'+action,{}]),
 ['POST','/portfolio-commerce/projects/'+id+'/purchase','/portfolio-commerce/projects/'+id+'/purchase',{deliverySecret:'a'.repeat(64)}],
 ['POST','/auth/artist/resend-activation','/auth/artist/resend-activation',{email:'synthetic@example.invalid'}],['POST','/auth/artist/forgot-password','/auth/artist/forgot-password',{}],['POST','/auth/artist/reset-password','/auth/artist/reset-password',{}],
 ['POST','/opportunities/'+id+'/view','/opportunities/'+id+'/view',{}],['POST','/contact','/contact',{}]
])add(method,'/api'+path,target,body);
for(const [path,target]of[
 ['/artist/profile-image','/artists/'+id+'/profile-image'],['/artist/artworks/upload','/artworks/upload'],['/artist/artworks/'+id+'/image','/artworks/'+id+'/image'],
 ['/admin/artworks/upload','/admin/artworks/upload'],['/opportunities/submit','/opportunities/submit'],
 ['/portfolio-editor/live-preview?paged=1','/portfolio-projects/editor/live-preview?paged=1'],
 ['/portfolio-commerce/guest/preview','/portfolio-commerce/guest/preview'],['/portfolio-commerce/guest/live-preview?paged=1','/portfolio-projects/editor/standalone-preview?paged=1'],['/portfolio-commerce/guest/purchase','/portfolio-commerce/guest/purchase'],
 ...['artworks/upload','profile-image','cover-image','collection-cover'].map(s=>['/portfolio-projects/'+id+'/actions/'+s,'/portfolio-projects/public/'+id+'/'+s])
])add('POST','/api'+path,target,{}, {multipart:true});
add('POST','/api/analytics/page','/internal/analytics/page',{id,visitorId:other,sessionId:id,page:'home'},{analytics:true});
function encoded(row){if(!row.multipart)return{bytes:Buffer.from(JSON.stringify(row.body)),type:'application/json'};
 const boundary='artboard-synthetic-boundary',head=Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="fixture.png"\r\nContent-Type: image/png\r\n\r\n'),tail=Buffer.from('\r\n--'+boundary+'\r\nContent-Disposition: form-data; name="deliverySecret"\r\n\r\n'+'a'.repeat(64)+'\r\n--'+boundary+'--\r\n');return{bytes:Buffer.concat([head,png,tail]),type:'multipart/form-data; boundary='+boundary};}
function request(row,variation={}){
 const encodedBody=encoded(row),headers={'host':'artstudio360.me','x-forwarded-host':'artstudio360.me','x-forwarded-proto':'https','x-forwarded-port':'443','content-type':encodedBody.type,'content-length':encodedBody.bytes.length,'sec-fetch-site':'same-origin','origin':origin,'idempotency-key':id,'user-agent':'R4-qualified-client','cookie':cookie,...variation};
 if(row.analytics)headers.cookie='artboard_cookie_consent='+encodeURIComponent(JSON.stringify({version:'2026-10-10',analytics:true,updatedAt:new Date().toISOString()}));
 for(const k of Object.keys(headers))if(headers[k]===null)delete headers[k];
 return new Promise((resolve,reject)=>{const q=http.request({hostname:'127.0.0.1',port:3000,path:row.path,method:row.method,headers},r=>{const chunks=[];r.on('data',b=>chunks.push(b));r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,body:Buffer.concat(chunks).toString('utf8')}))});q.setTimeout(20000,()=>q.destroy(Error('HTTPS request deadline')));q.on('error',reject);q.end(encodedBody.bytes);});
}
const server=http.createServer(async(r,s)=>{
 const chunks=[];for await(const c of r)chunks.push(c);const body=Buffer.concat(chunks);
 if(r.url==='/fixture/status'){s.setHeader('Content-Type','application/json');return s.end(JSON.stringify({calls: calls.map(x=>({path:x.path,method:x.method})),results,ready:true}));}
 assert(!r.headers.referer,'No-referrer request must not invent Referer');
 calls.push({path:r.url,method:r.method,auth:r.headers.authorization||null,delivery:!!r.headers['x-portfolio-delivery']});
 let output={syntheticTransport:true,id,deliverySecret:'a'.repeat(64),status:'PAID',token:'synthetic-refreshed',accepted:true,user:{id,artistId:id,fullName:'Synthetic Artist',mustChangePassword:false},message:'Synthetic'};
 if(r.url==='/auth/artist/me')assert.equal(r.headers.authorization,'Bearer synthetic-artist');
 if(r.url==='/auth/admin/me')assert.equal(r.headers.authorization,'Bearer synthetic-admin');
 if(r.url==='/contact')assert.equal(r.headers['idempotency-key'],id);
 s.setHeader('Content-Type','application/json');s.end(JSON.stringify(output));
});
let child;
(async()=>{await new Promise(ok=>server.listen(4000,'0.0.0.0',ok));
 child=require('child_process').spawn(process.execPath,[require('module').createRequire('/app/apps/web/package.json').resolve('next/dist/bin/next'),'start','/app/apps/web','--hostname','0.0.0.0','--port','3000'],{cwd:'/app',env:{...process.env,NODE_ENV:'production',ARTBOARD_DEPLOYMENT_PROFILE:'vps',SITE_BASE_URL:origin,INTERNAL_API_BASE_URL:'http://127.0.0.1:4000',ANALYTICS_VISITORS_ENABLED:'true',ANALYTICS_INGEST_SECRET:'z'.repeat(64)},stdio:'ignore'});
 for(let i=0;i<120;i++){try{const r=await request({method:'GET',path:'/health/live',body:{}});if(r.status===200)break}catch{}if(i===119)throw Error('TLS proxy/Web readiness failed');await new Promise(ok=>setTimeout(ok,200));}
 for(const row of rows){
  const before=calls.length,result=await request(row);assert(result.status>=200&&result.status<300,row.method+' '+row.path+' got '+result.status+' '+result.body.slice(0,160));/* No Nginx response policy in portable network:none probe; missing Referer is asserted by the mock. */
  const sent=calls.slice(before);assert(sent.some(c=>c.path===row.target),row.path+' wrong upstream '+JSON.stringify(sent));
  results.push({method:row.method,path:row.path,kind:row.multipart?'multipart':'json',status:result.status,target:row.target});
  for(const v of [{origin:'https://evil.invalid'},{origin:'null'},{origin:null},{origin:'https://0.0.0.0:3000'},{origin:'http://artstudio360.me'},{origin:'https://artstudio360.me.evil.invalid'},{origin:'https://www.artstudio360.me'},{'sec-fetch-site':'cross-site'}]){
   const count=calls.length,r=await request(row,v);assert.equal(r.status,403,'Untrusted origin accepted '+row.path+' '+JSON.stringify(v));assert.equal(calls.length,count,'Rejected request touched upstream '+row.path);
  }
  const siteAbsent=await request(row,{'sec-fetch-site':null});assert.equal(siteAbsent.status,row.analytics?403:result.status,row.path+' missing Fetch Metadata');
 }
 for(const row of [rows.find(x=>x.path==='/api/artist/collections/snapshot'),rows.find(x=>x.path==='/api/admin/submissions/'+id),rows.find(x=>x.path==='/api/artist/promotions/generations'),rows.find(x=>x.path==='/api/artist/qr-cards/draft'),rows.find(x=>x.path==='/api/artist/subscription/billing/amount')]){
  const count=calls.length,r=await request(row,{cookie:null});assert.equal(r.status,401,row.path);assert.equal(calls.length,count);
 }
 const retired=await request({method:'POST',path:'/api/artist/subscription/checkout',body:{}},{origin:'https://evil.invalid'});assert.equal(retired.status,404);
 console.log('R4_ORIGIN_PASS '+JSON.stringify({result:'PASS',rows:results,legitimate:rows.length,crossOriginBlocked:rows.length*8,referrerSent:false,certificateVerified:false,transport:"network:none HTTP with production HTTPS forwarding headers",missingFetchMetadata:rows.length,unauthenticated:5,providerCalls:0,databaseConnections:0,sourceSha:process.env.R4_SOURCE_SHA}));
 if(process.env.R4_BROWSER_REQUIRED==='true'){console.log('R4_HTTPS_BROWSER_READY');const end=Date.now()+180000;while(!fs.existsSync('/tmp/browser-complete')&&Date.now()<end)await new Promise(ok=>setTimeout(ok,100));assert(fs.existsSync('/tmp/browser-complete'));}
})().catch(e=>{console.error(e.name+': '+e.message);process.exitCode=1}).finally(async()=>{if(child){child.kill('SIGTERM');await Promise.race([new Promise(ok=>child.once('exit',ok)),new Promise(ok=>setTimeout(ok,4000))]);if(child.exitCode===null)child.kill('SIGKILL');}server.close();});

```

### sandbox-private-files.cjs

SHA256 `69a683a1184594a4ab2db9a4a142dd6b5b6b310ea5d502ad0aac7007e5d99203`.

```javascript
'use strict';
// Diagnostic only: unchanged R3 compiled controller/service/storage/guard/filter.
// Synthetic in-memory DB rows, synthetic auth issuer and S3 GetObject transport.
// No application bootstrap, ENV files, DB connections, providers or object writes.
const fs=require('fs'),Module=require('module'),assert=require('assert/strict');
const {randomUUID,createHash}=require('crypto'),{Readable}=require('stream');
const req=Module.createRequire('/app/apps/api/package.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
const root='/app/apps/api/dist/src/';
const env={maxUploadFileSizeBytes:10*1024*1024,r2BucketName:'fixture-public',r2PrivatePdfBucketName:'fixture-private',
 runtimePolicy:{shutdownTimeoutMs:30000},siteBaseUrl:'https://example.invalid'};
class PrismaService {}
class ResendMailService {}
class AuthService {
 async getAuthenticatedAdminUser(token) {
  if(!['synthetic-admin-1','synthetic-admin-2'].includes(token))throw new (req('@nestjs/common').UnauthorizedException)();
  return {id:token.endsWith('1')?'10000000-0000-4000-8000-000000000001':'10000000-0000-4000-8000-000000000002'};
 }
}
let uploads,secondReference;
class SubmissionRevisionsService {
 async context(token){assert.equal(token,'a'.repeat(64));const sub=submissions.values().next().value;return{name:sub.fullName,message:'Synthetic revision',expiresAt:new Date(Date.now()+3600000).toISOString(),artworks:sub.artworks.map(w=>({...w,flagged:false}))}}
 async readFile(token,id,signal){if(token!=='a'.repeat(64))throw new (req('@nestjs/common').UnauthorizedException)();return uploads.privateFile(rows.get(id)?.reference,id,signal)}
}
const originalLoad=Module._load;
Module._load=function(id,parent,isMain){
 if(/(?:^|\/)config\/env(?:\.js)?$/.test(id))return {env};
 if(/(?:^|\/)prisma\/prisma.service(?:\.js)?$/.test(id))return {PrismaService};
 if(/(?:^|\/)mail\/resend-mail.service(?:\.js)?$/.test(id))return {ResendMailService};
 if(/(?:^|\/)auth.service(?:\.js)?$/.test(id))return {AuthService};
 if(/(?:^|\/)submission-revisions.service(?:\.js)?$/.test(id))return {SubmissionRevisionsService};
 return originalLoad.apply(this,arguments);
};
const {Module:NestModule,NotFoundException,ServiceUnavailableException}=req('@nestjs/common');
const {NestFactory}=req('@nestjs/core');
const {ArtistSubmissionsController}=require(root+'modules/artist-submissions/artist-submissions.controller');
const {ArtistSubmissionsService}=require(root+'modules/artist-submissions/artist-submissions.service');
const {AdminAuthGuard}=require(root+'modules/auth/admin-auth.guard');
const {SubmissionRevisionGuard}=require(root+'modules/artist-submissions/submission-revision.guard');
const {UploadLifecycleService}=require(root+'storage/upload-lifecycle.service');
const {R2StorageService}=require(root+'storage/r2-storage.service');
const {GlobalHttpExceptionFilter}=require(root+'common/filters/http-exception.filter');
const telemetry=require(root+'observability/telemetry');
const {requestContext}=require(root+'observability/request-context');
const errors=[];telemetry.attachErrorSink(e=>errors.push(e));
const rows=new Map(),submissions=new Map();let lookups=0,active=0,maxActive=0,reads=0,delay=120,fault=null;
const db={artistSubmissionRevisionRequest:{findMany:async()=>[]},$transaction:async a=>Promise.all(a),artistSubmission:{findMany:async()=>[...submissions.values()].slice(0,1),count:async()=>1,async findUnique({where:{id}}){return submissions.get(id)||null}},
 async $queryRaw(strings,...values){lookups++;const row=rows.get(values[0]);return row&&row.reference===values[1]?[row]:[]}};
const storage=new R2StorageService();
const sleep=n=>new Promise(r=>setTimeout(r,n));
let png,pdf;
storage.createClient=()=>({async send(command,{abortSignal}){
 assert.equal(command.constructor.name,'GetObjectCommand','Only GetObject is permitted');
 const {Bucket,Key}=command.input;assert.equal(Bucket,'fixture-private');
 const row=[...rows.values()].find(r=>r.sealedKey===Key);if(!row)throw Error('Synthetic missing object');
 active++;maxActive=Math.max(maxActive,active);reads++;
 try {await sleep(delay);if(fault==='storage')throw Error('Synthetic provider failure');
  const body=fault==='integrity'?Buffer.alloc(row.fileSizeBytes):row.mimeType==='application/pdf'?pdf:png;
  const stream=Readable.from([body]);let released=false;
  const release=()=>{if(!released){released=true;active--}};
  const destroy=stream.destroy.bind(stream);stream.destroy=(...args)=>{release();return destroy(...args)};stream.once('end',release);stream.once('close',release);
  return {Body:stream,ContentLength:body.length};
 }catch(e){active--;throw e}
}});
uploads=new UploadLifecycleService(db,storage);
const service=new ArtistSubmissionsService(db,storage,new ResendMailService(),uploads);
const revision=new SubmissionRevisionsService();
class App {}
NestModule({controllers:[ArtistSubmissionsController],providers:[
 {provide:ArtistSubmissionsService,useValue:service},{provide:SubmissionRevisionsService,useValue:revision},
 {provide:AuthService,useValue:new AuthService()},AdminAuthGuard,SubmissionRevisionGuard]})(App);
const results=[];function record(name,data){results.push({name,...data});console.log('R4 '+JSON.stringify(results.at(-1)))}
async function run(){
 const small=await req('sharp')({create:{width:32,height:32,channels:3,background:'#498fca'}}).png().toBuffer();
 png=Buffer.alloc(10*1024*1024);small.copy(png);
 await req('sharp')(png).raw().toBuffer();
 pdf=await new Promise(resolve=>{const d=new(req('pdfkit'))(),chunks=[];d.on('data',c=>chunks.push(c));d.on('end',()=>{
  const body=Buffer.concat(chunks),offset=body.lastIndexOf(Buffer.from('startxref'));
  resolve(Buffer.concat([body.subarray(0,offset),Buffer.alloc(10*1024*1024-body.length,32),body.subarray(offset)]));
 });d.text('Synthetic maximum-size private acceptance PDF');d.end()});
 const reference=randomUUID();secondReference=randomUUID();
 const op=randomUUID(),ids=Array.from({length:28},()=>randomUUID());
 for(const [i,id]of ids.entries())rows.set(id,{id,reference,operationId:op,sealedKey:`upload-quarantine/v3/${op}/${id}/sealed`,
  fileSizeBytes:png.length,mimeType:i===27?'application/pdf':'image/png',sha256:sha(i===27?pdf:png),validatedAt:new Date()});
 const mapped=ids.map(id=>rows.get(id));
 submissions.set(reference,{id:reference,profilePhotoStoragePath:mapped[0].sealedKey,coverPhotoStoragePath:mapped[1].sealedKey,
  portfolioPdfStoragePath:mapped[27].sealedKey,artworks:mapped.slice(2,27).map(r=>({storagePath:r.sealedKey}))});
 const secondId=randomUUID(),secondOp=randomUUID();rows.set(secondId,{...mapped[0],id:secondId,reference:secondReference,operationId:secondOp,sealedKey:`upload-quarantine/v3/${secondOp}/${secondId}/sealed`});
 submissions.set(secondReference,{id:secondReference,profilePhotoStoragePath:rows.get(secondId).sealedKey,artworks:[]});
 for(const sub of submissions.values())Object.assign(sub,{fullName:'Synthetic applicant',email:'applicant@example.invalid',phone:null,city:'Podgorica',biography:'Synthetic biography',artistStatement:'',motto:'',mottoAuthor:'',showEmailPublic:false,presentationForms:[],blogUrl:'',notes:'',confirmedRules:true,containsNsfw:false,status:'PENDING',createdAt:new Date(),updatedAt:new Date(),adminNotes:'',approvedArtist:null,portfolioLinks:[],socialLinks:[],disciplines:[]});
 for(const sub of submissions.values())for(const [i,w]of sub.artworks.entries())Object.assign(w,{id:mapped[i+2]?.id,originalFileName:'Synthetic artwork '+(i+1),mimeType:'image/png',fileSizeBytes:png.length,orderIndex:i});
 let browserReady=false,browserDone=false;
 const app=await NestFactory.create(App,{logger:false});
 app.use((r,s,next)=>requestContext.run({requestId:randomUUID()},()=>next()));
 app.use((r,s,next)=>{
 if(r.path==='/fixture/status')return s.json({reference,ids,reads,active,maxActive,results,ready:browserReady});
 if(r.path==='/fixture/browser-origin'){const origin=String(r.query.origin||'');assert(/^http:\/\/localhost:\d+$/.test(origin));env.siteBaseUrl=origin;for(const sub of submissions.values()){sub.profilePhotoUrl=origin+'/api/admin/submissions/'+sub.id+'/files/'+(sub.id===reference?ids[0]:secondId);sub.coverPhotoUrl=origin+'/api/admin/submissions/'+reference+'/files/'+ids[1];for(const w of sub.artworks)w.imageUrl=origin+'/api/admin/submissions/'+reference+'/files/'+w.id;}return s.json({ok:true});}
 if(r.path==='/fixture/browser-done'){browserDone=true;return s.json({ok:true});}
 if(r.path==='/auth/me'){if(!r.headers.authorization?.startsWith('Bearer synthetic-admin-'))return s.status(401).json({});return s.json({user:{id:'10000000-0000-4000-8000-000000000001',name:'Synthetic reviewer',email:'reviewer@example.invalid'}});}
 next();});
 app.useGlobalPipes(new(req('@nestjs/common').ValidationPipe)({transform:true}));app.useGlobalFilters(new GlobalHttpExceptionFilter());await app.listen(4000,'0.0.0.0');
 let peak=0;const timer=setInterval(()=>peak=Math.max(peak,process.memoryUsage().rss),10);
 const direct='http://127.0.0.1:4000',web='http://a2-web:3000';
 const paths=ids.map((id,i)=>`/artist-submissions/${reference}/files/${i===27?'portfolio-pdf':id}`);
 async function get(path,{bff=false,auth='synthetic-admin-1',signal}={}){
  const started=performance.now();const r=await fetch((bff?web:direct)+(bff?path.replace('/artist-submissions/','/api/admin/submissions/'):path),
   {headers:auth?(bff?{Cookie:'artboard_admin_session='+auth}:{Authorization:'Bearer '+auth}):{},signal:signal||AbortSignal.timeout(30000)});
  const body=Buffer.from(await r.arrayBuffer());
  return {status:r.status,retryAfter:r.headers.get('retry-after'),cache:r.headers.get('cache-control'),mime:r.headers.get('content-type'),bytes:body.length,sha256:sha(body),ms:Math.round(performance.now()-started),message:r.status>=400?JSON.parse(body).message:undefined,code:r.status>=400?JSON.parse(body).code:undefined};
 }
 try {
  let ready=false;for(let i=0;i<100;i++){try{const r=await fetch(web+'/api/admin/submissions/'+reference+'/files/'+ids[0],{signal:AbortSignal.timeout(1000)});await r.arrayBuffer();if(r.status===401){ready=true;break}}catch{}await sleep(200)}assert(ready,'Web readiness');
  const before=reads;for(const auth of [null,'invalid-token'])assert.equal((await get(paths[0],{auth})).status,401);
  assert.equal((await get(paths[0],{auth:null,bff:true})).status,401);assert.equal(reads,before);
  assert.equal((await get(`/artist-submissions/${secondReference}/files/${ids[0]}`)).status,404);
  record('authentication-and-reference-boundary',{unauthorized:401,foreignObject:404,unauthorizedStorageReads:0});
  const burst=await Promise.all(paths.map(p=>get(p)));assert(burst.every(r=>r.status===200));assert(maxActive<=2);
  for(const [i,r]of burst.entries())assert.equal(r.sha256,sha(i===27?pdf:png));
  record('28-parallel-max-size-private-files-direct',{success:28,totalBytes:28*png.length,hashes:true,maximumStorageConcurrency:maxActive,maxMs:Math.max(...burst.map(r=>r.ms))});
  const bff=await Promise.all(paths.map(p=>get(p,{bff:true})));assert(bff.every(r=>r.status===200));
  for(const [i,r]of bff.entries())assert.equal(r.sha256,sha(i===27?pdf:png));
  record('28-parallel-actual-Web-BFF',{success:28,totalBytes:28*png.length,hashes:true,maxMs:Math.max(...bff.map(r=>r.ms))});
  const overlap=await Promise.all([...paths.slice(0,12).map(p=>get(p)),get(`/artist-submissions/${secondReference}/files/${secondId}`,{auth:'synthetic-admin-2'}),fetch(direct+'/artist-submissions/revisions/files/'+secondId,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'a'.repeat(64)})}).then(async r=>{await r.arrayBuffer();return{status:r.status}})]);assert(overlap.every(r=>[200,201].includes(r.status)),JSON.stringify(overlap));record('multi-admin-revision-shared-FIFO',{success:overlap.length,maximumStorageConcurrency:maxActive});
  delay=400;const overloaded=await Promise.all(Array.from({length:40},(_,i)=>get(paths[i%paths.length],{bff:true})));const busy=overloaded.filter(r=>r.status===503);assert(busy.length>=6);assert(busy.every(r=>r.code==='PRIVATE_FILE_BUSY'&&r.retryAfter==='2'));delay=120;assert.equal((await get(paths[0])).status,200);record('bounded-queue-full-and-wait-deadline',{statuses:overloaded.reduce((o,r)=>(o[r.status]=(o[r.status]||0)+1,o),{}),retryAfterPreserved:true,recovered:true});
  delay=4300;const slow=await Promise.all([get(paths[0]),get(paths[1]),get(paths[2])]);assert.equal(slow[2].code,'PRIVATE_FILE_BUSY');assert(slow[2].ms>=3900&&slow[2].ms<6000);delay=120;assert.equal((await get(paths[0])).status,200);record('4-second-wait-timeout',{waitStatus:slow[2].status,waitMs:slow[2].ms,recovery:200});
  for(const [mode,code]of [['storage','PRIVATE_FILE_READ_UNAVAILABLE'],['integrity','PRIVATE_FILE_INTEGRITY_MISMATCH']]){fault=mode;const r=await get(paths[0],{bff:true});assert.equal(r.code,code);assert.equal(r.retryAfter,mode==='storage'?'2':null);fault=null;assert.equal((await get(paths[0])).status,200);}record('typed-storage-integrity-and-BFF-retry-contract',{success:true});
  env.r2PrivatePdfBucketName='';assert.equal((await get(paths[0])).code,'PRIVATE_FILE_CONFIGURATION');env.r2PrivatePdfBucketName='fixture-private';
  delay=700;const holds=[get(paths[0]),get(paths[1])];await sleep(80);const beforeAbort=reads,cancel=new AbortController();const waiting=get(paths[2],{signal:cancel.signal}).catch(()=>null);await sleep(30);cancel.abort();await waiting;await Promise.all(holds);assert.equal(reads,beforeAbort);delay=120;assert.equal((await get(paths[0])).status,200);record('waiting-cancellation-before-R2',{noReadForCancelledWaiter:true,recovery:true});
  delay=700;const admitted=new AbortController();const abandoned=get(paths[0],{signal:admitted.signal}).catch(()=>null);await sleep(50);admitted.abort();const survivors=await Promise.all([get(paths[1]),get(paths[2])]);await abandoned;assert(survivors.every(r=>r.status===200));assert(maxActive<=2);delay=120;record('admitted-cancellation-holds-until-read-settles',{maximumStorageConcurrency:maxActive,recovery:true});
  const http=req('node:http');const slowClient=()=>new Promise((resolve,reject)=>{const r=http.get(direct+paths[0],{headers:{Authorization:'Bearer synthetic-admin-1'}},res=>{res.pause();resolve({r,res});});r.on('error',reject)});
  const clients=await Promise.all([slowClient(),slowClient()]);const wait=await get(paths[2]);assert.equal(wait.code,'PRIVATE_FILE_BUSY');await sleep(28000);for(const c of clients)c.r.destroy();assert.equal((await get(paths[0])).status,200);record('slow-consumer-overall-deadline',{boundedAtMs:27000,waiting503:true,recovery:true});
  const originHeaders={host:'artstudio360.me','x-forwarded-host':'artstudio360.me','x-forwarded-proto':'https','x-forwarded-port':'443','content-type':'application/json','sec-fetch-site':'same-origin'};
  const originCases=[];for(const [path,method]of [['/api/artist/promotions/generations','POST'],['/api/artist/promotions/draft','PUT'],['/api/portfolio-editor/live-preview?paged=1','POST']])for(const origin of ['https://artstudio360.me','https://0.0.0.0:3000','https://attacker.invalid',null]){const r=await fetch(web+path,{method,headers:{...originHeaders,...(origin?{origin}:{})},body:'{}'});await r.arrayBuffer();assert.equal(r.status,origin==='https://artstudio360.me'?401:403);originCases.push({path,origin:origin||'UNSET',status:r.status});}record('actual-compiled-Next-Origin-CSRF',{cases:originCases});
  const failures=errors.filter(e=>e.eventName==='http.failed'&&e.metadata.statusCode===503);assert(failures.length);assert(failures.every(e=>['PRIVATE_FILE_BUSY','PRIVATE_FILE_READ_UNAVAILABLE','PRIVATE_FILE_INTEGRITY_MISMATCH','PRIVATE_FILE_CONFIGURATION'].includes(e.errorCode)));record('safe-observability-categories',{categories:[...new Set(failures.map(e=>e.errorCode))],events:failures.length});
  if(process.env.R4_BROWSER_REQUIRED!=='false'){png=small;pdf=await new Promise(resolve=>{const d=new(req('pdfkit'))(),parts=[];d.on('data',b=>parts.push(b));d.on('end',()=>resolve(Buffer.concat(parts)));d.text('Synthetic private browser PDF');d.end()});for(const row of rows.values()){row.fileSizeBytes=row.mimeType==='application/pdf'?pdf.length:png.length;row.sha256=sha(row.mimeType==='application/pdf'?pdf:png);}}browserReady=true;console.log('R4_BROWSER_READY '+JSON.stringify({reference,ids}));
  if(process.env.R4_BROWSER_REQUIRED!=='false'){const browserDeadline=Date.now()+240000;while(!browserDone&&Date.now()<browserDeadline)await sleep(100);assert(browserDone,'Browser driver did not complete');}
  console.log('R4_COMPLETE '+JSON.stringify({sourceSha:process.env.R4_SOURCE_SHA,results,resources:{peakRssBytes:peak,memoryPeak:fs.readFileSync('/sys/fs/cgroup/memory.peak','utf8').trim(),pidsPeak:fs.readFileSync('/sys/fs/cgroup/pids.peak','utf8').trim()},runtime:'Isolated compiled fixture; host qualification recorded separately',realProviders:false,databaseConnections:0}));
 }finally{clearInterval(timer);await app.close()}
}
run().catch(e=>{console.error('R4_FAILED '+e.stack);process.exitCode=1});

```

### sandbox-upload-contract.cjs

SHA256 `d9eed2d4c41aba6f6b7df2e5116b6bc2e093b35aa544e507affc7d67f2f7dadd`.

```javascript
﻿'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{createRequire}=require('node:module'),fs=require('node:fs');
const api=createRequire(path.resolve('apps/api/package.json'));
process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';
const {validateSourceContent}=require(path.resolve('apps/api/dist/src/common/uploads/content.js'));
test('VPS signature checks reject wrong declared type, truncated markers and false size',async()=>{
 for(const [mime,body] of [['image/png',Buffer.from('<html>synthetic</html>')],['image/jpeg',Buffer.from('not a jpeg')],['application/pdf',Buffer.from('%PDF-truncated')]])await assert.rejects(validateSourceContent(body,mime,body.length));
 await assert.rejects(validateSourceContent(Buffer.from('%PDF-1.4\n%%EOF'),'application/pdf',1));
});
test('VPS supported original image bytes and PDF bytes pass without re-encoding',async()=>{
 const sharp=api('sharp');for(const format of ['png','jpeg','webp','avif']){const body=await sharp({create:{width:4,height:7,channels:3,background:'#ab3d67'}})[format]().toBuffer(),copy=Buffer.from(body);await validateSourceContent(body,'image/'+format,body.length);assert.deepEqual(body,copy)}
 const jpeg=await sharp({create:{width:4,height:7,channels:3,background:'#ab3d67'}}).jpeg().toBuffer();for(const alias of ['image/jpg','image/pjpeg'])await validateSourceContent(jpeg,alias,jpeg.length);
 const PDF=api('pdfkit');const pdf=await new Promise(resolve=>{const doc=new PDF(),chunks=[];doc.on('data',b=>chunks.push(b));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.text('Synthetic content validation');doc.end()});await validateSourceContent(pdf,'application/pdf',pdf.length);
 const encrypted=await new Promise(resolve=>{const doc=new PDF({userPassword:'Synthetic-only-password'}),chunks=[];doc.on('data',b=>chunks.push(b));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.text('Private encrypted original');doc.end()});await validateSourceContent(encrypted,'application/pdf',encrypted.length);
 const fake=Buffer.alloc(40);Buffer.from([137,80,78,71,13,10,26,10]).copy(fake);fake.write('IEND',20);await assert.rejects(validateSourceContent(fake,'image/png',fake.length));
 const brokenPdf=Buffer.from('%PDF-1.4\n%%EOF');await assert.rejects(validateSourceContent(brokenPdf,'application/pdf',brokenPdf.length));
});
test('Unset TEST profile retains existing compatibility; invalid explicit profile fails closed',async()=>{
 delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;await validateSourceContent(Buffer.from('synthetic old TEST'),'image/png',18);
 process.env.ARTBOARD_DEPLOYMENT_PROFILE=' vps';await assert.rejects(validateSourceContent(Buffer.from('x'),'image/png',1));process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';
});
test('Security-patched csv parser remains compatible with actual import options and Unicode/newlines',()=>{
 const {parse}=api('csv-parse/sync');const pkg=JSON.parse(fs.readFileSync(path.join(path.dirname(api.resolve('csv-parse/sync')),'../../package.json'),'utf8'));assert.equal(pkg.version,'7.0.2');
 const parsed=parse('name,bio,extra\n"Đuro Masoničić","Prvi red\nDrugi, red",\n\n"Јована","  sadržaj  "\n',{columns:true,skip_empty_lines:true,trim:true,relax_column_count:true});assert.equal(parsed.length,2);assert.equal(parsed[0].name,'Đuro Masoničić');assert.equal(parsed[0].bio,'Prvi red\nDrugi, red');assert.equal(parsed[1].name,'Јована');assert.equal(parsed[1].extra,undefined);
});
test('Patched duplicate proto headers do not replace record prototype or pollute Object.prototype',()=>{
 const {parse}=api('csv-parse/sync');const [row]=parse('__proto__,__proto__,constructor,name\na,b,c,synthetic\n',{columns:true,group_columns_by_name:true});assert.equal(Object.getPrototypeOf(row),Object.prototype);assert.equal(Object.prototype.hasOwnProperty.call(row,'__proto__'),true);assert.deepEqual(row.__proto__,['a','b']);assert.equal({}.synthetic,undefined);assert.equal(row.name,'synthetic');
});
test('Compiled VPS multipart admission is shared, precedes buffering, and recovers after abort',async()=>{
 const {NestFactory}=api('@nestjs/core'),{Controller,Module,Post,Req,UseInterceptors}=api('@nestjs/common');const {FileInterceptor,FilesInterceptor}=require(path.resolve('apps/api/dist/src/common/uploads/multipart.js'));const http=require('node:http');let calls=0;
 class Probe{async first(req){calls++;await new Promise(r=>setTimeout(r,180));return{files:req.file?1:0}} second(req){calls++;return{files:req.files.length}}}
 Controller('upload-test')(Probe);for(const[name,interceptor]of [['first',FileInterceptor('file',{limits:{fileSize:1024*1024}})],['second',FilesInterceptor('images',33,{limits:{fileSize:1024*1024}})]]){const descriptor=Object.getOwnPropertyDescriptor(Probe.prototype,name);Post(name)(Probe.prototype,name,descriptor);Req()(Probe.prototype,name,0);UseInterceptors(interceptor)(Probe.prototype,name,descriptor)}
 class Root{}Module({controllers:[Probe]})(Root);const app=await NestFactory.create(Root,{logger:false});await app.listen(0,'127.0.0.1');const url=await app.getUrl(),target=new URL(url);
 const form=()=>{const f=new FormData();f.set('file',new Blob([Buffer.from('abc')]),'sample.png');return f};
 try{
  const one=fetch(url+'/upload-test/first',{method:'POST',body:form()});await new Promise(r=>setTimeout(r,60));const two=await fetch(url+'/upload-test/second',{method:'POST',body:new FormData()});assert.equal(two.status,503);assert.equal(two.headers.get('retry-after'),'2');assert.equal((await one).status,201);assert.equal(calls,1);
  const f=new FormData();for(let i=0;i<33;i++)f.append('images',new Blob([Buffer.from('x')]),'sample.png');const many=await fetch(url+'/upload-test/second',{method:'POST',body:f});assert.equal(many.status,201);assert.equal((await many.json()).files,33);
  await new Promise(resolve=>{const r=http.request({hostname:target.hostname,port:target.port,path:'/upload-test/first',method:'POST',headers:{'Content-Type':'multipart/form-data; boundary=abort','Content-Length':'1048576'}});r.on('error',()=>resolve());r.write('--abort\r\nContent-Disposition: form-data; name="file"; filename="x.png"\r\nContent-Type: image/png\r\n\r\npartial');setTimeout(()=>r.destroy(),20)});
  await new Promise(r=>setTimeout(r,80));assert.equal((await fetch(url+'/upload-test/first',{method:'POST',body:form()})).status,201);
 }finally{await app.close()}
});

test('Saved portfolio upload ownership runs before multipart; unset TEST guard compatibility retained',async()=>{
 delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;
 Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://synthetic:synthetic@127.0.0.1:1/unused',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture',R2_PUBLIC_URL:'https://fixture.invalid'});
 const {PortfolioUploadGuard}=require(path.resolve('apps/api/dist/src/modules/portfolio-projects/portfolio-access.guard.js'));
 let lookups=0,authenticated=false;const request={params:{id:'10000000-0000-4000-8000-000000000001'}};const context={switchToHttp:()=>({getRequest:()=>request})};
 const auth={canActivate:async()=>{if(!authenticated)throw Error('Unauthenticated');request.artistUser={id:'owner'}}};
 const db={portfolioProject:{findFirst:async query=>{lookups++;assert.equal(query.where.artistAccountId,'owner');return authenticated==='owned'?{id:request.params.id}:null}}};
 const guard=new PortfolioUploadGuard(auth,db);process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';await assert.rejects(guard.canActivate(context));assert.equal(lookups,0);
 authenticated=true;await assert.rejects(guard.canActivate(context));assert.equal(lookups,1);authenticated='owned';assert.equal(await guard.canActivate(context),true);assert.equal(lookups,2);
 delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;authenticated=false;assert.equal(await guard.canActivate(context),true);assert.equal(lookups,2);process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';
});

```
