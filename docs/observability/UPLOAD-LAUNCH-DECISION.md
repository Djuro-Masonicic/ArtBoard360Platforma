# N3.7.R3 upload launch decision

**GO for separately authorized isolated native VPS qualification. NO-GO for public
launch.** Final local upload/privacy acceptance passed against compiled API/Web
release `artboard-phase1-1f46856c95`, built source
`f675adf29bc3d9e551caa2b530742bae848b7adc`, fingerprint
`403afdcb3069c56bbc360629e6cd67acd9a230df42819b16fbc5db1851bcd38e`.
This does not authorize a VPS connection, deployment, provider access or worker
activation. The R3 transfer bundle has been exported after final local regressions and all
five exact-image scans/SBOMs passed. Its manifest/SHA256 and native runbook are
recorded in RELEASE-ACCEPTANCE-R3.md. Public-launch gates below remain open.

| Gate | R3 evidence / decision | Remaining closure |
|---|---|---|
| Signed upload bypass | CLOSED IN NEW VPS SOURCE + LOCAL QUALIFICATION: private incoming PUT <=300s with MIME/length binding, authenticated owner completion, full actual-byte validation, immutable separate sealed copy; overwritten incoming bytes do not alter accepted bytes. Concurrent201/503 and replay produce one artwork. | Actual authorized R2/browser CORS, signature/content-length and conditional-write semantics. No real provider was contacted. |
| Public original submission PDF | CLOSED FOR NEW VPS SUBMISSIONS: private original; admin-only current-reference reader and cookie BFF; anonymous/artist401, admin200, foreign404; no-store/nosniff/attachment/CSP. Approval does not publish PDF. | Inventory old public PDF keys; separately authorize copy/verify/reference update/delete/CDN invalidation, or prove no affected historical objects. Changing response URLs alone cannot revoke old public URLs. |
| Failed/abandoned public objects | CLOSED FOR NEW SUBMISSION FLOW: zero public writes while pending; failure test zero public/private orphans after cleanup. OPEN expiry, row-lock fencing, conditional seals, durable publication intent, private-key-only collector and retained tombstone reaping tested. | Approve operation/monitoring of cleanup worker or scheduled manual recovery. Initial worker remains false. Existing historical public orphans are not automatically inventoried/deleted. |
| Content/MIME | Full PNG/JPEG/WebP/AVIF decode and PDF structure/operator parse; forged-signature PNG400; corrupted/truncated and MIME lies rejected. Original bytes not resized/re-encoded. JPEG aliases preserved. | PDF validation is not AV/CDR; encrypted originals have recognized encryption structure but opaque operators. Same-UID native decoder is not an OS sandbox; vendor codec/SBOM risk needs owner disposition. |
| Legitimate limits / memory | 28x10MiB201 (293607877 HTTP bytes),25 revision201,33 Guest and64 editor200. Three maximum submissions201/503/503. API cgroup peak912289792 bytes (~870MiB), PIDpeak40; Web peak323854336 bytes, PIDpeak18; no OOM in these runs. Abort/recovery, fake content, auth/ownership before costly routes, signed expiry/stream abort/outbox recovery all passed. | Synthetic fixtures and mocked provider retention are not worst-case native-host benchmarks. Native slow client/codec mix/rate/ingress and multi-process admission qualification remains. No lower counts or quality. |
| Additive SQL / rollback | One migration `20261220170000_upload_quarantine`, two tables +integrity trigger/function; no historical rewrite. | R1 SQL reads remain compatible, but R1 cannot serve R3 private pending files. After R3 writes preserve an R3-compatible reader or maintenance; no down migration/drop/old-backup overwrite. |
| Ingress / JSON / media | Exact raw API +Web/BFF routing, methods, auth, body/time budgets in N37-R3-PRODUCTION-CONTRACT.md. | Host Nginx, JSON/data-URI branches, public media headers, private bucket non-publicness and actual provider behavior require independently authorized validation; no production config was inspected. |
| Seven CVEs / native SBOM | Exact five-image scans and vendor matrix in CVE-REACHABILITY-R3.md / release report, no suppression. | Security-owner FIX/MITIGATE/explicit ACCEPT decisions and bundled native provenance limits remain public-launch gates. Nonroot alone is not non-reachability proof. |

Full implementation and measured evidence: UPLOAD-QUARANTINE-R3.md,
UPLOAD-REVIEW.md, RELEASE-ACCEPTANCE-R3.md and the identity-bound native runbook.
No other account, upload UI, business limits, renderer fidelity, billing/payment,
Guest snapshot design or shared TEST defaults changed. No real mail/payment/R2/DB
provider call or production secret was used. Keep maintenance503 active.

---

## Preserved R2 decision (historical, superseded for new R3 uploads)

# N3.7.R2 public upload launch decision

**NO-GO for unrestricted launch.** Local source remediation and byte-envelope
qualification passed; content/privacy/retention gates are not closed. No operator
or security-owner risk acceptance was inferred. R1 source-only decision remains
preserved in its original evidence directory. Read complete UPLOAD-REVIEW.md.

| Gate | Evidence and present state | Minimum next decision / closure |
|---|---|---|
| Aggregate RAM and concurrency | FIXED/LOCALLY QUALIFIED: full28x10MiB submission201, concurrent201/503/503;64-editor and33-Guest max pass; abort/recovery pass. VPS-only API+Web per-process admission and budgets. | Native-host resource/slow-client/ingress qualification; keep API/Web image IDs and limits from release receipt. No capacity claim for every codec or multiple API processes. |
| Authentication before costly buffering | FIXED/LOCALLY QUALIFIED for four saved-portfolio aliases; existing guarded routes reject anonymous requests before multipart. Ownership retained in services. | Do not weaken existing owner checks. Native/test policy should retain exact canonical profile and rerun final-image negative cases. |
| Ordinary MIME mismatch | IMPROVED, NOT fully closed: HTML-as-PNG rejected before write. Signature-only fabricated PNG still201. | Approve a bounded original-content validation policy preserving legitimate resolution/quality, or an explicit restricted launch/content-security exception. Universal40M limit is NOT pre-approved. |
| Direct signed PUT compatibility | OPEN LAUNCH BLOCKER: public object before byte validation; declared size not bound in PutObject. | Explicitly authorize disabling unused compatibility API if all supported callers permit it, OR approve private staging/verification/commit. Route was not removed; no major direct-to-R2 rewrite. Test actual policy later with authorization. |
| Submission source PDFs | OPEN LAUNCH BLOCKER: original PDF publicly addressable despite admin-only review intent; attachment metadata does not provide auth. | Approve private source-PDF write +authorized admin download and backward compatibility policy, or explicit business/privacy approval of public delivery. Test stranger denial, admin access, URL/header leakage, retries and old reference compatibility. |
| Partial-batch orphan objects | OPEN: failed submission creates zero DB record but retains seven public mock objects. deleteFile intentionally defers for reference safety. | Approve coordinated temporary object/retention/ref-safe collector policy and abuse bounds. Never eager-delete an object merely because this request failed. Test crash/retry/references/purchased immutability/collector fencing. |
| Native codec / decompression policy | Existing normalizers reject81M pixels; full originals do not share one agreed pixel/decoder policy. Static Skia SBOM incomplete. | Security-owner/vendor review and approved decode/pixel policy; measure worst supported real images and native mix. Missing binary/Chromium is not non-reachability proof. |
| Public media / ingress / raw JSON | OFFLINE NOT VERIFIED: live bucket/CDN/nosniff/headers/rate/timeout policies not accessed. Nonmultipart BFF .text() branches not covered by new multipart helper. | DevOps/provider-authorized inspection, privacy headers, bounded JSON/data-URI reads and rate/ingress limits compatible with327,647,232-byte largest API envelope; investigate before public exposure. |
| Seven HIGH/CRITICAL CVEs | Scanned and vendor reachability assessed in CVE-REACHABILITY-R2.md; no suppression, not all patched. | Explicit security-owner disposition/vendor patches and complete native supplier coverage; current scans do not mean zero risk. |

Minimum acceptable unblock path must resolve the content, signed-PUT and source-PDF
privacy gates (or explicitly disable affected functionality with approval), decide
orphan/abuse policy, disposition remaining CVEs/native coverage and obtain native
VPS acceptance. A deadline alone is not a closure criterion. Do not silently
reduce counts, quality/resolution or remove supported business flows to claim PASS.

Preserved:28 submission files,25 revision works,33 Guest images,64 editor images,
10MiB default originals,1MiB normalized inputs, original formats and renderer
quality, authorization, purchased snapshots, queue lease/fencing/quota, TEST defaults.
New operational bounds:120s API multipart parse deadline;120s Web body/action
budget;20s per Put attempt (existing two attempts); one admitted upload/process,
503 Retry-After:2. Slow-network/provider verification remains open. Increasing
MAX_UPLOAD_FILE_SIZE_BYTES requires reviewed matching Web/edge budgets; no arbitrary
new environment default was deployed.

**Release disposition:** local changes can be preserved for review; no transfer
archive, deployment, worker activation, public cutover or provider action is
approved by this report. Stop source expansion for decisions above. Optional
analytics/UI/storage redesign is deferred.
