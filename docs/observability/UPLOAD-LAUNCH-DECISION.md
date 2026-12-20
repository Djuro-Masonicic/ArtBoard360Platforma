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
