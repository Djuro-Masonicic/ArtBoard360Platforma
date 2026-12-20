# N3.7.R3 final local qualification and operator handoff

20 December2026. **Local functional/upload/privacy acceptance PASS. GO for separately
authorized isolated native VPS qualification. Public launch NO-GO.** This is not
deployment approval. No VPS connection, push, merge, provider call, production
secret/DB/object access, shared TEST change or production worker activation.

## Source and immutable artifacts

Branch `feat/observability-analytics`, worktree `.data/observability-analytics`.
Built source `f675adf29bc3d9e551caa2b530742bae848b7adc`; release **`artboard-phase1-1f46856c95`**;
fingerprint **`403afdcb3069c56bbc360629e6cd67acd9a230df42819b16fbc5db1851bcd38e`**. Local targeted source commits:00d3492a66d4b24b9fa857950b750448e9253b21,
8996e7d662ccc862a761e47d1fb3a7b93f0fd9e7 andf675adf29bc3d9e551caa2b530742bae848b7adc.
The final documentation-only commit is a descendant, recorded in final-git-handoff.json
and the user handoff. It does not replace the built-source receipt or change its
fingerprint. Both identities must be distinguished during transfer.

| linux/amd64 image | Exact Docker image ID |
|---|---|
| api | `sha256:59ce431a73e3e2b6abb2aa2ef4d7f72ba7ca52a472fbb35337f48300ae165526` |
| web | `sha256:c4bade7aea3b3517a6e34ee0ce01f3c11aa8cecbfd69be9cd5d121824fb2da26` |
| migrator | `sha256:02463d18a827d7c82c9cd6f65350dce61f32c6672480594a777420b46a65e1da` |
| bootstrap | `sha256:601f65755ece4b3f6d35ed779bbc950561a382b2ff5141862a00ac1e7da272c7` |
| render-smoke | `sha256:f3cb211f61f01837f8970cb32e4ffb1aa7b2a6289d585cda94752607799dd361` |

Receipt:`deployment/vps/results/build-receipts/artboard-phase1-1f46856c95.json`.
Public build origins both https://artstudio360.me, public payment key empty.
Five-image archive (no PostgreSQL fixture/source-tests/ENV/database/provider data):
`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n37-r3-artboard-phase1-1f46856c95-20261220T182226Z\artboard-n37-r3-f675adf29bc3.tar`.
Size **519403520bytes**; SHA256 **`914e0c63a7d887ed1dec7275faeb1aa6152acaf82949e436ed898823855f3514`**.
Manifest verified to contain exactly the five receipt tags. Export directory is
outside OneDrive/Git; existing-file, free-space and reparse-point checks passed.
Companion synthetic content test:`artboard-n37-r3-upload-contract.cjs`,
SHA256`d9eed2d4c41aba6f6b7df2e5116b6bc2e093b35aa544e507affc7d67f2f7dadd`. This companion is not an application source
mount or production credential. R1/R2/frozen archives, receipts and images remain.

## Three upload blockers: implemented scope

1. Signed PUT goes only to a random private incoming key <=300seconds, binding
   MIME/length. Authenticated completion verifies ownership, actual content/size,
   creates a separate conditional sealed key and immutable SHA256, commits business
   reference +publication intent, then copies verified images to a public key.
   Client cannot sign/write sealed or public keys. SDK signing uses WHEN_REQUIRED
   checksum mode only here, avoiding an empty-body checksum on a nonempty PUT.
2. New submission/revision originals stay private. Original PDF is admin-only,
   attachment/no-store/nosniff/CSP/no-referrer through current-reference-checked
   API and cookie BFF; revision images use a valid one-use token in POST body.
   Approval publishes only selected images, never PDF. Historic public PDF URLs
   cannot be revoked by source changes; inventory/remediation remains a gate.
3. Pending/failed submissions create no public objects. Durable OPEN/COMMITTED/
   CLEANING/CLEANED journals, row-lock fencing, immutable content/path triggers,
   a retryable publication outbox and exact-owned-private-key cleanup recover
   partial failures. Retained tombstones reap late provider PUTs. COMMITTED/foreign
   objects are never collected. No public Delete or list-bucket inference.

Full native decode runs in one fixed child at a time,30s/64MiB V8 heap/512MiB
observed RSS budget, stripped provider/DB ENV and generic bounded failures.
This is NOT an OS sandbox against same-UID native RCE. JPEG/PNG/WebP/AVIF original
bytes/quality/dimensions are preserved; encrypted PDF structure is recognized but
operators cannot be inspected without a password. No AV/CDR claim or universal
new pixel ceiling. Approved image copies preserve EXIF/embedded metadata.

## Final actual-image regression evidence

- 41 upload/privacy scenarios PASS, actual compiled API-derived smoke +final Web,
  disposable PostgreSQL18.7 TLS, fake storage/provider methods, real application
  services/auth/transactions. Evidence `.data/artboard-security-26c6a739-e5e6-4571-9728-435b8057e7ce/`.
  28x10MiB201 (293607877HTTP bytes,19.680s), three concurrent maximum requests
  201/503/503,25 revision files201, Guest33images200, editor64images200, both via
  compiled Web/API. API cgroup peak912289792bytes/PIDpeak40; Web323854336bytes/
  PIDpeak18. Native render overlapping max upload passed. No OOM in these runs.
- Auth before expensive routes, forged signature/mismatched MIME/corruption,
  oversized/chunked/malformed/aborted input and recovery passed. Anonymous/private
  artist401, admin200, foreign404. Incoming replacement after validation did not
  change sealed/public bytes. Concurrent completion201/503 +retry:one artwork.
  Expiry404; stalled private body cancellation32ms; invalid actual content400.
  Failed public write503 retained committed intent; retry recovered; overwrite
  collision rejected; expired cleanup/late PUT reaping did not delete active or
  foreign content. Admin approval failure returned publicationPending then
  recovered26selected images, no public PDF; audit row present.
- 7 actual-API content/parser/CSV tests PASS, including aliases, encrypted PDF,
  malformed marker-only files, unset TEST and invalid explicit profile behavior.
  Log:`deployment/vps/results/n37-r3/content-final.log`.
- Final Linux-only pipeline44 commands all exit0, exact final receipts, no rebuild:
  `deployment/vps/results/artboard-phase1-581ab7738f/commands.json`.
  Full migration/tool closure/grants,20-case profile/TLS matrix across both Prisma
  adapters/migrator/bootstrap, wrong CA/identity/target/plaintext, intentional
  failure cleanup, bootstrap idempotency/negative input and22 worker/runtime units
  pass. Source-tests suites pass. API/Web startup/health/DB outage/restart pass;
  production workers disabled. Default Docker seccomp, nonroot, cap-drop ALL,
  NNP, read-only and bounded tmpfs/resources retained.
- Native Generator31variants/51palettes/409slides PASS,1080x1440PNG, cancellation,
  no browser lookup, no DB/storage/email. Portfolio456472bytes/5preview pages,
  Guest69312bytes/4preview pages,12QRcards/both decoded formats,1396legacy aliases
  PASS. No template/font/layout/quality modifications.156 measured compiled
  renderer/font/test/SQL inputs also match earlier C1 exactly; final tests were
  still executed on the final IDs. No Chromium runtime in all five images.
- Security runtime flags off/audit/logs/analytics/runtime-all, real-Prisma
  activation/reset expiry/revocation/concurrent single use, admin ACL/audit,
  privacy/error overload, real DB/pool/lock/network failures and recovery PASS.
  Active PNG job/quota/idempotency survived telemetry timeout. SIGTERM completed
  active job before both Prisma clients closed. Backup/restore retained owners,
  grants and audit. Log:`deployment/vps/results/n37-r3/security-final.log`;
  fixture `.data/artboard-security-fa8c6c97-37f7-4af5-8ced-c2fd0c099d5d/`.
- Final API/Web browser45page/width checks PASS, zero runtime page errors,
  actual login/HTTP-only secure cookies, one-use activation and admin/artist
  mobile/tablet/desktop shells. Local Chrome159.0.8154.112 only; external browser
  requests blocked. No browser was added to production images. Evidence
  `.data/artboard-security-f057fd2d-5837-47e1-b58f-6b42c36386cd/`.
- Preserved actual R1 image business reads/HTTP on R3 additive schema PASS:
  `.data/artboard-security-c9100e32-ee1d-487b-82ff-d22ee879d35c/`.
  This does not make R1's missing private-original reader functionally compatible.

Measurements use small valid images/PDFs padded to byte ceilings, synthetic data
and mocked storage. They do not establish every codec/high-resolution/slow-client
case, public Nginx capacity or native Netcup performance. Concurrent local tests
add CPU/IO noise. Docker Desktop/WSL evidence is not native VPS acceptance.
Existing pg client deprecation warning was observed; pinned behavior passed,
not silently refactored. No provider payload/error/secret was required for tests.

Two preliminary R3 candidates were retained after tests found PDF task cleanup
and Prisma advisory-query return-type defects; signed SDK empty-body checksum
was also corrected before final build. C1/C2 failures remain evidence, not PASS.
First final Trivy attempt timed out; no successful scan was claimed for it. The
same images/DB were rescanned with explicit15m bounds and both scanners enabled.

## Final scans, SBOM and CVE matrix

Scanner `aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36`,v0.77.0; offline current DB UpdatedAt
2026-12-20T07:12:13.438584139Z, NextUpdate2026-12-21T07:12:13.438583839Z, database SHA256
`ef4497533c8a14fea289206d0797eca4c92827b9c672107e0b55cb27d92ff1c4`. No ignore/suppression file; scanners vuln+secret,
all packages retained in JSON, CycloneDX for every image. Scanner success does
NOT mean zero vulnerabilities or security-owner risk acceptance.

| image | CRITICAL rows | HIGH rows | secrets | SBOM components |
|---|---|---|---|---|
| api | 1 | 9 | 0 | 588 |
| web | 1 | 9 | 0 | 435 |
| migrator | 1 | 9 | 0 | 720 |
| bootstrap | 1 | 9 | 0 | 588 |
| render-smoke | 1 | 9 | 0 | 589 |

Seven unique HIGH/CRITICAL IDs across repeated package/image rows. Complete
vendor tracker/function/input-path/mitigation/patch/residual/FIX-MITIGATE-ACCEPT-
BLOCK matrix:[CVE-REACHABILITY-R3.md](CVE-REACHABILITY-R3.md). Nonroot is not the
reachability argument. No risky platform/ABI upgrade was introduced. csv-parse
7.0.2 compatibility/prototype tests pass; CVE-2026-85063 absent from final scans.

Per-image JSON +CycloneDX reports and hashes:`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n37-r3-artboard-phase1-1f46856c95-20261220T182226Z\reports` and
`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n37-r3-artboard-phase1-1f46856c95-20261220T182226Z\scan-summary.json`. Native suppliers/binary SHA256/ldd/versions and
component comparison:`deployment/vps/results/n37-r3/r3-final-component-inspection.json`
and `component-comparison.json`. Static Skia/bundled native SBOM completeness
still needs vendor/security-owner review. NPM-only scanning is not complete
native dependency clearance. Seven unpatched findings are not silently waived.

## R1 differences, migrations, rollback and ENV

R3 vs R2: only quarantine/validation/privacy/recovery adapters, additive schema,
strict grants, focused regressions and documentation. No new dependency, bucket,
service or app-facing limits. R1 additionally differs by the previously qualified
R2 upload admission/body/auth controls and csv-parse6.2.1->7.0.2 supported fix.
No Railway/Vercel, payment/AllSecure/billing business logic, renderer package,
font/layout/output quality or Guest snapshot redesign. Exact final path inventory
is in final-git-handoff.json; built-source diff against R1 had60paths.

**New migrations: YES, exactly one:**20261220170000_upload_quarantine adds two
upload journal tables, indexes and integrity trigger/function. No historical data
rewrite/destructive migration. Do NOT rerun initial roles.sql on a transitioned
R1 database; separately authorized migrator +reviewed grants/ownership checks.
SQL additive compatibility passed with actual R1; functional rollback after new
private R3 writes requires an R3-compatible reader or maintenance. Never drop
journals/down-migrate or restore an older backup over later accepted content.

**ENV delta:**only optional API `UPLOAD_RECOVERY_WORKER_ENABLED=false` (unset false,
explicit true/false only in VPS). Existing private bucket/credentials reused.
Worker30s tick must be separately enabled/operated/monitored. All production
workers remain false initially. No new mandatory TEST variable or deployed TEST
config change. Full inherited contract:[ENVIRONMENT.md](../../deployment/vps/ENVIRONMENT.md).
Exact R3 Nginx/Web/BFF raw API/upload/generator paths, methods, auth, limits/timeouts,
TLS mounts/target, Resend senders and administrative recipient parameters:
[N37-R3-PRODUCTION-CONTRACT.md](../../deployment/vps/N37-R3-PRODUCTION-CONTRACT.md).

## Remaining gates / operator handoff

1. Native Netcup offline acceptance on EXACT transferred identities with default
   seccomp/AppArmor, no added privileges. No host/service changes in offline block.
2. Authorized native disposable DB/provider-mock reproduction and realistic
   codec/slow-client/mixed-workload capacity; local tests are not server evidence.
3. Actual Nginx/raw API/BFF/JSON body/time/rate/auth/private-media contracts and
   actual R2 signed PUT/CORS/conditional creation/privacy. No provider contacted.
4. Historical public PDF inventory +separately approved migration/delete/CDN
   invalidation, or proof none exist. Historical public orphans not auto-deleted.
5. Security-owner disposition of seven CVEs and static native supplier/SBOM gap;
   no automatic acceptance or scanner suppression.
6. Operated/monitored private cleanup and publication recovery after explicit
   activation; keep workers false/maintenance503 until independently approved.
   Real Resend deliverability/verified sender/link tracking is a separate provider
   acceptance; no email/payment or billing behavior changed here.

Complete transfer/native commands:[N37-R3-NATIVE-ACCEPTANCE.md](../../deployment/vps/N37-R3-NATIVE-ACCEPTANCE.md).
The archive is READY for separately authorized isolated qualification, despite
public launch NO-GO. No push/merge/deployment/VPS connection/production migration
or worker activation was performed. STOP after this local handoff.

Protected clean worktrees/heads remain main9b6c2663d8f51fb49a905fa3ddedb7cdd37999be,
Phase1ad09c1caeb632b973d41246386867a32265b0f5e and frozen
 e37fa9c2ed434714bccc0376fd6da44ab000dd59; R1/R2/frozen image identities unchanged.
