> **Historical report ? superseded for deployment.** The approved current release is browser-free. Browser installation, custom seccomp candidates, browser ENV and Chromium acceptance instructions in this document must not be applied. Use RELEASE-ACCEPTANCE.md, ENVIRONMENT.md and NATIVE-GENERATOR-ACCEPTANCE.md. Historical findings remain unchanged below.

# Native Debian evidence and exact-source seccomp proposal

19.12.2026. **REVIEW ONLY — no new security profile has been applied**, locally or
on the VPS. No VPS access, production operation, commit or deployment. This adds
operator-supplied evidence to the existing Phase1 review; it does not rerun its
application audit. Generator remains disabled.

## Evidence and attribution

The operator tested native Netcup KVM Debian13.8, kernel6.12.122+deb13-amd64,
Docker29.10.2. Host user namespaces work; inside postgres:18 used only as a
diagnostic image, unshare user, user+PID and user+network tests return EPERM.
UID/GID999:987, all capability sets zero, NNP1, Seccomp2/filter1, readonly,
networknone, AppArmor docker-default enforce,128MiB/.5CPU/64PIDs. Host namespace
limit31553 and unprivileged_userns_clone1; no relevant logged denials reported.
Cleanup/firewall/network checks passed according to the operator. No actual
Chromium executable was run there. Exact diagnostic image digest was not supplied.
Machine-readable transcription: [native-evidence.json](sandbox-review/native-evidence.json).

Thus the failure class is **not WSL-only**. Local WSL AppArmor=N must not be
carried over to the native host, where docker-default is active. An absent
AppArmor-userns sysctl is not evidence that AppArmor cannot deny an operation.
Seccomp ERRNO denials normally need not emit audit records; missing logs do not
isolate the enforcing layer. Native Chromium/resource behavior is still untested.

## Exact source chain — now resolved

The initial v29.10.2 tag URLs returned404, but the server commit supplied by the
operator resolves. Never substitute the client commit57d3ebd or local29.1.3.

| Item | Reviewed value |
|---|---|
| Reported daemon/package | 29.10.2 / docker-ce5:29.10.2-1~debian.13~trixie, official stable repository |
| Public daemon source | `d47b4722349508a1cdad9fe684a649feedec33de` |
| daemon go.mod dependency | `github.com/moby/profiles/seccomp v0.3.0` |
| Annotated seccomp tag object | `19b749451e678f5920ef2ddf6c965d80817069f5` |
| Dereferenced profiles commit | `4b8214fc4971e06172938a1f1554ccff6647ee80` |
| Original default.json SHA256 | `6416b47770785a41ac59073cdc77d9fe98517df2799dc83ef207e622de3053f6` |
| Reported installed dockerd SHA256 | `5a28b51cf822a8a4f908c4dd5ce818e9e893f2c193f0f48f295986f153b8223a` |

The public daemon's `daemon/seccomp_linux.go` selects GetDefaultProfile; that
module uses DefaultProfile plus capability/architecture/kernel filters. Its
generated JSON is the matching source baseline, with60 rule groups. This establishes
the source mapping. It is not an independent inspection of the installed binary,
loaded OCI configuration or BPF; binary identity/package origin are operator data.
No replacement profile is declared proven effective on the VPS.

Under that source and Bounding=[]: unshare/setns namespace allows gated by
CAP_SYS_ADMIN are omitted, clone namespace bits fail the ordinary clone mask, and
clone3 gets ENOSYS38. This is a **source-confirmed seccomp blocker** consistent
with the reported settings, not proof that AppArmor is not a second blocker.
Filters are selected using the container's bounding caps at creation, not newly
acquired capabilities in a child user namespace.

Sources pinned for review:
[daemon dependency](https://github.com/moby/moby/blob/d47b4722349508a1cdad9fe684a649feedec33de/go.mod),
[daemon selection](https://github.com/moby/moby/blob/d47b4722349508a1cdad9fe684a649feedec33de/daemon/seccomp_linux.go),
[profile definition](https://github.com/moby/profiles/blob/4b8214fc4971e06172938a1f1554ccff6647ee80/seccomp/default_linux.go),
[conditional filter loader](https://github.com/moby/profiles/blob/4b8214fc4971e06172938a1f1554ccff6647ee80/seccomp/seccomp_linux.go).
Public source downloads/API records are preserved under ignored results/sandbox-review.

## Exact candidate, without blanket namespace permissions

Full review artifacts were generated offline from the above bytes:

- [candidate.review-only.json](results/sandbox-review/candidate.review-only.json):
  all60 original rules/properties retained, **four** appended rules.
- [unshare-probe.review-only.json](results/sandbox-review/unshare-probe.review-only.json):
  same baseline with only one added rule, for single-variable attribution.
- Each has a `.record.json` provenance/delta record. Neither has been loaded.
- Versioned [exact delta](sandbox-review/namespace-candidate.rules.json),
  [provenance](sandbox-review/provenance.docker-29.10.2.json),
  [offline preparation tool](sandbox-review/prepare-profile.cjs) and
  [static tests](sandbox-review/profile.test.cjs). Preparation refuses unknown source
  hashes, pending provenance and unexpected clone3 behavior, and never runs Docker.
  The pending manifest is a refusal-test/template, not the resolved source record.

Reviewed output hashes: candidate
`23ca976d558169c9eb39273cc58893d670a18604e0cd1097435618bd8664ce8a`;
one-rule probe `2807e37712442fd83f5c22b8dd4050ba2938f9a3616f44492aaac3021c3eca75`.
Compiled static diagnostic SHA256:
`11630d7bdd51d5fd5cf93735f7b939a0869f1949a17cc517ea7fea55ccc5d355`.
Records are in results/sandbox-review/verification.json; changed artifacts require
new hashes and review, not reuse of these approvals (there is no runtime approval).

| Syscall / amd64 arg0 | Exact added value | Source justification / limitation |
|---|---|---|
| clone | `0x10000011` /268435473 | NEWUSER+SIGCHLD capability probe |
| clone | `0x70000011` /1879048209 | NEWUSER+NEWPID+NEWNET+SIGCHLD launch |
| clone | `0x20000011` /536870929 | Nested PID fork; kernel still enforces namespace ownership/capabilities |
| unshare | `0x10000000` /268435456 | User namespace credentials check |

Each addition uses **SCMP_CMP_EQ** on the entire flags argument, native-host
includes.arches=amd64, excludes.CAP_SYS_ADMIN. No wildcard args or arbitrary
additional flag bits. Original ordinary fork/thread clone behavior stays intact.
This candidate intentionally does not support every possible Chromium fallback or
util-linux combined unshare flag sequence; any additional flags require observed
evidence and a separate small review.

**clone3:** no allow added. Flags live behind a pointer that classic seccomp cannot
dereference; filtering only the structure size is not a flag restriction. Preserve
the base ENOSYS fallback rather than changing it to EPERM or allowing it wholesale.
**setns:** no allow added. The reviewed startup path provides no need to join an
existing namespace. If later needed, type==0 is not an acceptable wildcard; seccomp
also cannot establish which namespace a supplied fd references. Review separately.

Chromium156.0.8078.4 source, not merely upstream main, was inspected:
[credentials](https://github.com/chromium/chromium/blob/156.0.8078.4/sandbox/linux/services/credentials.cc),
[namespace launch](https://github.com/chromium/chromium/blob/156.0.8078.4/sandbox/linux/services/namespace_sandbox.cc),
[clone invocation](https://github.com/chromium/chromium/blob/156.0.8078.4/base/process/launch_posix.cc).
These establish source-derived candidates, not a runtime syscall trace of the
distributed binary. Compiler/build options or another startup path can differ.

**Further blocker:** credentials code uses chroot into a safe process directory.
The exact base permits chroot only with CAP_SYS_CHROOT in the bounding set, absent
here. Neither candidate adds it. Even successful namespace probes can therefore
lead to a later browser failure. Seccomp cannot restrict chroot by pathname; do
not automatically permit it, add a capability or remove the layer. The baseline
also has an amd64 architecture map with x86/x32 compatibility ABIs; includes.arches
selects the host, not per-syscall audit architecture. Review compiled BPF/compat ABI
behavior before authorizing runtime use; no amd64-only-BPF guarantee is claimed.

## Security implications and renderer comparison

Creating child user namespaces grants capabilities **inside the child namespace**;
outer caps remain dropped, but kernel namespace code becomes reachable. NNP and
cap_drop ALL do not eliminate this added attack surface. Limits constrain exhaustion,
not kernel vulnerabilities. A new network namespace does not create host egress
when the container itself has networknone. Keep all mounts, LSM, readonly, resource
limits and seccomp's unrelated rules intact. No trace/diagnostic requires ptrace
capability or a relaxed profile to be granted to production.

| Choice | Consequence | Assessment |
|---|---|---|
| Add candidate to API | Small deployment change, but all API processes can use allowed namespace operations; DB/R2/mail/payment credentials remain in that boundary. chroot/LSM may still block Chromium | Diagnostic proposal only; not recommended for production activation on current evidence |
| Dedicated renderer container | Kernel exceptions, if approved later, limited to renderer; no DB/R2/mail/payment keys or Docker socket, no public ports. Backend supplies bounded normalized inputs and stores results. Same browser/fonts/templates preserve output | Preferred direction if full sandbox needs more exceptions; separate architecture authorization required |

A renderer must still pass sandbox tests. Separation does not itself solve
seccomp/AppArmor. It adds an authenticated private transport, payload/time/concurrency
limits, bounded outputs, shutdown/retry handling and operational monitoring. Do not
make API launch containers via a Docker socket or expose an unauthenticated browser
debugging endpoint. No renderer service implementation was made in this task.

## Isolated positive/negative test plan — NOT AUTHORIZED TO RUN YET

All new-policy kernel tests below remain **NOT RUN**. Preparation/static tests and
probe compilation do not apply a profile. Native baseline evidence was supplied by
the operator, not reproduced by the agent. Keep actual API/production services and
their network/firewall unchanged.

The compiled probe was executed **locally under existing default seccomp only**,
inside the inspected API image with networknone/NNP/capsALL/readonly/resource limits
and a readonly diagnostic executable mount. Six expected-denial checks passed:
unshare-user/clone-user/setns-net/mount/bpf returned EPERM; clone3 returned ENOSYS.
Each diagnostic command exited0 because its expected rejection occurred. Evidence:
results/sandbox-review/local-default-probes.json. This is local Docker29.1.3/WSL
baseline validation, not a VPS test, not a candidate-profile test and not a positive
Chromium result. Only exact random test containers were removed; no custom policy
or host security setting was applied.

1. Verify daemon/server commit, matching package/source/profile hash, candidate
   delta and approved locally present API image digest. Record all hashes and
   Moby/runc/libseccomp versions. First run the unchanged actual Chromium smoke
   from CHROMIUM-SANDBOX.md with default seccomp and docker-default AppArmor.
2. Compile [ns-probe.c](sandbox-review/ns-probe.c) in the disposable compiler target;
   no host packages are installed. Review the resulting static linux/amd64 binary:

   ```sh
   docker build --platform linux/amd64 \
     -f deployment/vps/sandbox-review/probe.Dockerfile \
     --output type=local,dest=deployment/vps/results/sandbox-review/probe-binaries \
     deployment/vps/sandbox-review
   sha256sum deployment/vps/results/sandbox-review/probe-binaries/ns-probe
   ```

3. After **separate approval**, compare default, matching base JSON, one-rule probe
   and candidate with identical AppArmor/UID/caps/NNP/network/readonly/resources.
   Changing one variable distinguishes seccomp contribution; if still EPERM, stop
   and investigate LSM/kernel denials without changing their policy. Matching base
   JSON must reproduce baseline before candidate results can be trusted.

Use this exact per-probe command template only in that approved test session:

```sh
test_image='sha256:APPROVED_LOCAL_API_IMAGE_ID'
probe_binary="$(pwd)/deployment/vps/results/sandbox-review/probe-binaries/ns-probe"
profile="$(pwd)/deployment/vps/results/sandbox-review/candidate.review-only.json"
test_name="artboard-ns-review-$(date +%s)-$$"
trap 'docker rm -f "$test_name" >/dev/null 2>&1 || true' EXIT INT TERM
docker run --pull=never --rm --name "$test_name" --network none --init \
  --read-only --user 999:987 --cap-drop ALL \
  --security-opt no-new-privileges:true --security-opt apparmor=docker-default \
  --security-opt "seccomp=$profile" \
  --memory 3g --memory-swap 3g --cpus 2 --pids-limit 256 --shm-size 512m \
  --tmpfs /tmp:rw,nosuid,nodev,size=768m,uid=999,gid=987,mode=0700 \
  --mount "type=bind,src=$probe_binary,dst=/run/artboard-probes/ns-probe,readonly" \
  --entrypoint /run/artboard-probes/ns-probe "$test_image" clone-user allowed
```

For default comparison **omit** the seccomp option; for source-baseline/one-rule
use their reviewed absolute paths. Replace only the last two probe arguments per
matrix. Each probe is a new container, so namespaces and uid/gid map writes belong
only to that disposable process. Capture stdout/stderr and exit status; do not
pipe away the Docker result. No shared state/real ENV files are mounted. The sole
extra mount is the reviewed diagnostic executable, readonly; it has no SUID bits.

| Probe mode / expectation | Default + source baseline | One-rule unshare | Candidate |
|---|---|---|---|
| unshare-user | eperm | allowed | allowed |
| clone-user | eperm | eperm | allowed |
| clone-user-pid-net | eperm | eperm | allowed |
| nested-pid (user map + child PID) | eperm | eperm | allowed |
| unshare-user-pid, unshare-user-net | eperm | eperm | eperm (not blanket-enabled) |
| unshare-mount, unshare-user-mount | eperm | eperm | eperm |
| clone-user-mount, clone-user-uts, clone-user-ipc | eperm | eperm | eperm |
| clone3 | enosys | enosys | enosys |
| setns-net, setns-any, mount, chroot, bpf | eperm | eperm | eperm |

These expectations come from source analysis, not observed passes. A denial may
also come from the kernel/LSM; these probes alone do not attribute every EPERM to
seccomp. An unexpected baseline invalidates the comparison. For true BPF/ABI
equivalence, review generated OCI/seccomp and libseccomp handling using the exact
versions; static JSON simulation is not a replacement for that step.

4. After the candidate's probe matrix passes, repeat the **real** sandbox-smoke
   stdin command with its one additional `--security-opt seccomp=<candidate>`;
   keep docker-default and every other constraint. Require screenshot content,
   sandbox report, actual child namespaces and Chromium's additional seccomp layer.
   If blocked after namespace setup (e.g. chroot), retain FAILED and stop. Do not
   add permissions to get a green result. Verify runtime HostConfig/status, no
   host/network mounts, no published ports and clean removal of the random test
   container. No DB/R2/email/payment call should exist in this smoke.

## Rollback and acceptance

There is no production change to roll back now. For an approved future diagnostic,
remove only its exact random container; start subsequent tests with default
seccomp (omit custom option). Destroying the container removes its namespace and
filter; never change daemon defaults, host LSM/sysctls or production Compose.
Keep the reviewed profile immutable and retain evidence/hashes, not a mutable
latest profile path. If a future production renderer change is separately approved,
rollback means reverting only that service's reviewed image/config and recreating
it after draining; keep Generator disabled and preserve queue/leases/state.

Pass criteria include verified base equivalence, exact delta, negative tests,
working Chromium sandbox, preserved outer constraints, cleanup and an explicit
security review. Until then: **candidate prepared, not runtime-approved**.
