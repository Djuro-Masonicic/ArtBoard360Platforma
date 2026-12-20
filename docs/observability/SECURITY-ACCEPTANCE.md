# Final candidate source acceptance - 20 December2026

Local branch feat/observability-analytics only. No production build/deployment,
credentials, shared TEST ENV, provider request or production database was used.
Raw synthetic fixture results are ignored under .data/artboard-security-*.

## Executable checks and identity boundaries

- `npm run build --workspace @artboard/api`
- `npx tsc --noEmit --incremental false --project apps/web/tsconfig.json`
- `node --test apps/api/test/activation-security.test.cjs`
- `node apps/api/test/security-acceptance.cjs`
- `node apps/api/test/observability.postgres.cjs`

The security runner reuses existing Linux amd64 PG18 and migrator tool images
BY ID, verified against the untouched frozen receipt/source fingerprint in the
sibling frozen worktree. Candidate compiled JS, generated Prisma clients, schema
and reviewed tests are readonly mounts. This proves candidate source behavior on
Linux libraries, NOT a new candidate image receipt, native Netcup test, or complete
future pruned-image package verification. It never builds, pulls or retags images.

It creates a UUID-labelled internal network, no published ports, synthetic TLS CA/
server/wrong CA and RAM-only PG state. Nonroot999:987, readonly root, cap-drop ALL,
NNP, default Docker seccomp/AppArmor, no socket mount. PG:1CPU/512MiB/96PIDs;
app:2CPU/1536MiB/128PIDs,128MiB tmpfs, init for production-like signal semantics.
Private CA keys stay inside the disposable PG tmpfs; only nonsensitive CA certs
reach ignored evidence. Cleanup verifies exact names/ownership labels and removes
only owned containers/network. No image/prune/global cleanup operation exists.

## Coverage and limits

The full AppModule/real Prisma matrix covers OFF (telemetry tables temporarily
absent), audit-only, operational DB logging, analytics-only and combined enablement.
SessionVersion migration remains mandatory regardless of feature flags.
Both Prisma clients use strict TLS and restricted runtime role. Actual native
Prisma migrator/JS bootstrap CLIs exercise canonical roles, wrong/missing CA,
identity/target/URL downgrade negatives and bootstrap idempotency. Separate unit
cases cover malformed PEM and all padded/unknown profiles/unset TEST behavior.

Real activation cases: 24h token/hash-only storage, repeated read-only inspection,
resend invalidation, two simultaneous completes with one success, replay/expiry/
revoke/inactive/malformed/rate denial, legacy403 restrictions and valid change,
new session vs revoked old session, concurrent password-reset single use. Mail SDK
is mocked and no real delivery is certified. Existing admin auth is exercised by
real login and allowlisted private log/analytics endpoints. Malicious provider
error/content tests inspect stdout/stderr, persisted-safe event/audit serialization
and actual HTTP responses with capture ON/OFF.

A real native1080x1440 PNG job uses actual PostgreSQL claim/lease/fenced READY/file
rows and account quota/idempotency while ApplicationError is exclusively locked.
The actual telemetry lock timeout does not prevent business success. Exactly one
READY/file/quota consumption and no duplicate object write are checked; memory
storage replaces R2 transport only. Actual30s queue cooldown recovery is awaited.
Real statement timeout, single-connection pool contention and refused port are
negative-tested. Separate Docker network disconnect/reconnect tests actual Prisma
failure/recovery. Linux SIGTERM runs a live ManagedWorker DB task and checks both
Prisma disconnects occur after it finishes; it is not a native-render-in-flight
SIGTERM/OOM/kill-9 claim.

PG dump/restore checks AuditLog owner, INSERT/DELETE grants and preserved evidence.
DBA disables bootstrap LOGIN; this is not runtime role-management permission.
Unmodified frozen API image is separately identified by its receipt and performs
business Prisma reads/HTTP under additive schema and restricted grants; no new
source mounts modify that image. Auth downgrade caveats remain in role runbook.

## Required incomplete acceptance / release blockers

- Native Netcup candidate-image identity, cgroup peaks, CVE/secret/SBOM scans and
  package/browser absence must be checked after separate build authorization.
- Real authenticated Next app navigation, filters, consent accept/revoke/hidden
  tab, keyboard/screen-reader and mobile interaction are NOT certified by API
  HTTP tests or the existing12 SSR screenshots. Keep a full browser exercise open.
- 30s mixed HTTP read/write/native PNG samples are bounded local diagnostics, not
  capacity/SLO/overhead guarantees. Long soak, multiple replicas, large cohorts,
  retention backlog, concurrent PDF/QR workload and total host/container budgets
  remain open. No pathological indefinitely-stalled native driver guarantee.
- Active PNG+telemetry lock timeout and independent network/SIGTERM cases are
  covered separately; simultaneous render+network-partition+termination and
  expired-lease recovery under that compound fault remain a distinct gate.
- Authorized provider delivery/tracking and real production catalogue/HBA/restore
  qualification remain open. Test extension/owner catalogue matches reviewed
  source; unexpected production extension ownership must abort the role transition.
- Upload launch blockers and unresolved bundled/native CVE applicability are
  retained in UPLOAD-REVIEW.md and FROZEN-CVE-REACHABILITY.md.

## Final local outcomes

20 December 2026 final complete security-acceptance.cjs run: PASS (exit0).
All five AppModule flag modes, both30s mixed samples, the actual Prisma connection
pool saturation test, telemetry-lock/native-job recovery, network partition,
SIGTERM143 with init, dump/restore, bootstrap NOLOGIN and unchanged frozen API
rollback completed. Only owned fixture resources were removed.

The initial frozen rollback harness returned500 for /artists because it omitted
the production ValidationPipe and therefore pagination DTO defaults. The harness
now installs the same transform/whitelist/forbid pipe as main.ts. No frozen source,
image, business assertion, runtime security constraint or grant was weakened.
The complete suite was then repeated successfully, rather than suppressing500.

- API TypeScript build and Web typecheck (incremental disabled): PASS.
- Final offline aggregate:100 tests,99 PASS,0 FAIL,1 Windows-only Linux signal skip.
  The actual Linux SIGTERM test above independently passes; the skip remains visible.
- Additional mocked mail/routing/frame/receipt + activation rerun:38 PASS.
- Mail privacy capture-OFF:9 PASS; native Generator/PDF regressions:42 PASS.
- Entire SQL-chain PG18 observability/analytics fixture: PASS, including metadata
  constraints, role/audit denial, retention and legacy query compatibility.
- Role SQL drift/column-ACL/default-grants negatives: PASS in both targeted and
  final complete runs. No protected source/worktree or frozen image was changed.

Measurements are reported in PERFORMANCE.md without an overhead/capacity promise.
No full-browser, current-scan, new-image, provider or native-VPS PASS is claimed.
