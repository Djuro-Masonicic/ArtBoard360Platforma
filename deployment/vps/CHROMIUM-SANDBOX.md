> **Historical report ? superseded for deployment.** The approved current release is browser-free. Browser installation, custom seccomp candidates, browser ENV and Chromium acceptance instructions in this document must not be applied. Use RELEASE-ACCEPTANCE.md, ENVIRONMENT.md and NATIVE-GENERATOR-ACCEPTANCE.md. Historical findings remain unchanged below.

# Chromium sandbox investigation and later VPS smoke

19.12.2026. Local Docker Desktop/WSL investigation, supplemented by operator-provided
native Debian evidence. No agent VPS access or host profile/sysctl/capability/
privilege changes. Generator stays disabled in production examples.

**Latest addendum:** [NATIVE-SANDBOX-REVIEW.md](NATIVE-SANDBOX-REVIEW.md) records
native namespace EPERM, exact Docker29.10.2 source mapping, complete review-only
candidate profiles, scoped syscall rules, tests and rollback. Namespace failure
is not WSL-only. No new profile has been applied and native Chromium is NOT RUN.

## What is established

Locked Playwright is 1.64.1, managed Chromium revision 1248; API installs that exact
browser with its OS dependencies. Container user is 999:987, executable and
`chrome_sandbox` helper are root:root 0755. The helper is not setuid. Launch uses
`chromiumSandbox:true`, with no fallback binary or sandbox-disabling switch.
Actual failed launch arguments are preserved in test logs.

Local daemon: Docker Engine 29.1.3, Docker Desktop WSL2 kernel
6.6.87.2-microsoft-standard-WSL2. Docker reports built-in seccomp. The diagnostic
container reports NoNewPrivs=1, effective caps=0, Seccomp=2, two outer filter layers;
`unshare --user --map-root-user true` returns EPERM. The namespace limit is 31181.
`kernel.unprivileged_userns_clone` and AppArmor userns restriction knobs are absent.
AppArmor module reports N, process label kernel: **AppArmor is not the local cause**.
Writable, bounded /tmp is verified. Readonly rootfs and nosuid tmpfs are preserved.

Confirmed proximate failure: Chromium cannot establish a usable sandbox in this
environment. User namespace creation is denied; setuid fallback is unavailable
with this helper/NNP contract. Granting setuid alone would not override NNP.
This does not prove a Chromium bug or that WSL itself disables namespaces.

For the local29.1.3 daemon, strong hypothesis: built-in seccomp denies the required namespace syscalls with
all capabilities dropped. Upstream Moby profile source has CAP_SYS_ADMIN-dependent
namespace rules and permits ordinary clone without namespace flags. The exact
compiled 29.1.3 daemon profile was not extracted, nor was a syscall trace obtained;
the exclusive denying layer is therefore **not conclusively attributed**. Additional
kernel/container restrictions remain possible. No relaxed-profile comparison was
performed. The same default policy can also block a native Debian host.

The application container is Debian12 and uses the host kernel. The operator's
native Debian13.8 diagnostic now confirms: host userns works; a nonroot, capless,
NNP Docker container returns EPERM, with docker-default AppArmor enforce. The VPS
daemon29.10.2 source maps to seccomp v0.3.0, which blocks these calls at Bounding=[];
this establishes a source-level seccomp blocker, not the sole runtime denying layer.
No Chromium binary has been tested on that VPS. Changing hosts alone is not a fix.

## Options — proposals only

| Option | Security / complexity / compatibility | Recommendation |
|---|---|---|
| A. Same image and constraints on native Debian 13 | Native namespace diagnostics already fail; actual application image/browser still needs testing | Do not expect a host-only fix or enable worker on a build-only result |
| B. Dedicated seccomp policy derived from daemon's matching default | Small namespace syscall exception broadens reachable kernel surface; retain default-deny, all other denied syscalls, caps=0 and NNP. Architecture/clone ABI and clone3 pointer arguments require review | If A fails, propose a pinned/hash-reviewed minimal diff and disposable validation; not applied here |
| C. Chromium user namespace sandbox | Desired internal sandbox; compatible with NNP/nonroot, but needs host namespace support and B if Docker policy denies it. Not an alternative to seccomp policy | Verify namespace AND Chromium seccomp layers; no setuid workaround or global sysctl change |
| D. Separate renderer service | Keeps browser and its kernel exceptions away from DB/R2/mail/payment credentials; higher deployment/auth/queue/lifecycle overhead and new resource budget | Better isolation if namespace exceptions are required long term; separate authorization, no refactor here |

A proposed B must start from the **exact daemon-version default**, retain its other
rules, and allow only observed required clone/unshare/setns operations after
tracing. Prefer argument masks where they can be expressed correctly. Do not copy
a short `defaultAction=ALLOW` profile or blindly allow clone3; classic seccomp
cannot inspect clone3's pointed-to flags. Review fallback/ENOSYS behavior and x86_64
ABI. Test denial of unrelated mount/ptrace/bpf operations as well as browser success.
Complete review-only seccomp JSON candidates are now prepared from the exact VPS
source baseline (see addendum); none has been installed or activated. No AppArmor
replacement is proposed. The namespace candidate deliberately retains the base's
chroot denial, which may be a later Chromium blocker. It is not a working-browser
claim or authorization to apply security exceptions to the API.

Playwright's documented nonroot sandbox option uses a default-derived namespace
exception; its example allows clone/setns/unshare broadly and is a starting point
for review, not an applied least-privilege proof. References:
[Playwright Docker](https://playwright.dev/docs/docker),
[Moby profile source](https://github.com/moby/profiles/blob/main/seccomp/default_linux.go),
[Docker seccomp](https://docs.docker.com/engine/security/seccomp/).

## Disposable smoke — commands for a later approved VPS session

Use an already built, inspected **local image ID/digest** from the approved source.
There must be no private credentials baked into that image. Run from the release
root. This does not start API, connect to a database, or mount ENV/state/host secrets.
No internet or public ports are available to the render process.

```sh
# Replace only with the approved locally present API image ID; do not use latest.
test_image='sha256:APPROVED_LOCAL_API_IMAGE_ID'
docker image inspect "$test_image" --format '{{.Id}} {{.Architecture}} {{.Config.User}}'
test_name="artboard-sandbox-$(date +%s)-$$"
trap 'docker rm -f "$test_name" >/dev/null 2>&1 || true' EXIT INT TERM
docker run --pull=never --interactive --rm --name "$test_name" \
  --network none --init --read-only --user 999:987 --cap-drop ALL \
  --security-opt no-new-privileges:true \
  --memory 3g --memory-swap 3g --cpus 2 --pids-limit 256 --shm-size 512m \
  --tmpfs /tmp:rw,nosuid,nodev,size=768m,uid=999,gid=987,mode=0700 \
  --entrypoint node "$test_image" - \
  < deployment/vps/test/sandbox-smoke.cjs
```

Capture the command's actual exit code before any cleanup command; do not pipe
through `tee` without pipefail. Success requires JSON result PASS, offline HTML
screenshot, forbidden-argument check, chrome://sandbox report and renderer process
sandbox evidence. Mere browser launch or an outer Docker Seccomp=2 is insufficient.
If proc namespace evidence is inaccessible, investigate the test result; do not
claim sandbox proof from a missing diagnostic. No global Docker cleanup is used.

With Node already available on the operator machine, the equivalent recorded
runner is `node deployment/vps/test/run-sandbox-smoke.cjs "$test_image"` (or append
`--diagnostic-only` for preflight, which does **not** prove rendering). It records
exact args, output, status and scoped cleanup in ignored results. The script runs
through stdin; it does not need to be included in the API runtime image.

Production worker remains `PROMOTION_WORKER_ENABLED=false` until an authorized
native test and reviewed sandbox strategy pass. This document is not deployment
authorization and does not relax API security settings.
