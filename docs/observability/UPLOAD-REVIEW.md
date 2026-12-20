# N3.7.R3 upload qualification ? current decision

R3 supersedes the R2 decision below for NEW VPS uploads only. The full R2 review
is preserved verbatim as historical evidence. Original reports and images remain
unchanged. See UPLOAD-QUARANTINE-R3.md for the implemented lifecycle,
CVE-REACHABILITY-R3.md for residual native/security risk and the R3 release report
for final exact image identities, measured results and limitations.

The three R2 defects have targeted source changes: signed PUTs now land in the
existing private bucket and require owner-authenticated full validation and a
separate immutable seal; original submission PDFs use current-reference-checked
admin delivery; pending/failed submissions create NO public objects, and a durable
fenced collector deletes only exact expired private keys. Publication of approved
images has a retryable SQL outbox. This is not a redesign of Guest Base64 storage,
payments, generators, user limits or the upload UI.

**Upload/privacy local acceptance PASS; public launch remains NO-GO for external gates.**
Do not infer historical public-PDF removal or native/provider acceptance from
these source changes. Isolated synthetic qualification and a verified transfer
artifact are permitted by the R3 task; they are distinct from deployment approval.

Supported originals retain their exact bytes. JPEG aliases remain accepted.
Encrypted PDF originals remain private attachments after recognized encryption
structure; encrypted operators cannot be inspected without a password. No AV/CDR
or malware-free guarantee. Approved image copies retain embedded metadata/EXIF;
public publication is intentional but is not metadata sanitization. The bounded
same-UID decoder is not a separate OS security boundary against a decoder RCE.

The final API/Web upload fixture passed41 recorded scenarios, plus7 actual-API
content/parser/CSV tests. Evidence:
`.data/artboard-security-26c6a739-e5e6-4571-9728-435b8057e7ce/`.
Maximum submission293607877HTTP bytes201 in19.680s; concurrent maximum201/503/503;
revision25files262149320bytes201; Guest/Web33images34610667bytes200; editor/Web64
images67126505bytes200. Final API cgroup memory.peak912289792bytes/PIDpeak40,
Web323854336bytes/PIDpeak18. Node maxRSS807244KiB is a different sampled measure,
not the total container peak. Real providers=false. Tests use valid padded image/
PDF fixtures (not maximum-resolution diverse artwork), plus damaged, false-MIME,
forged-signature and81M-pixel normalized-input rejection. No universal original
pixel cap was silently introduced. The compiler/build, enabled/disabled profile,
private original, signed replay, late PUT tombstone, publication failure and admin
audit paths are separately recorded in final acceptance.

One additive migration, two upload journal tables and integrity triggers are
required. R1 reads the additive schema but cannot serve R3 private pending files:
SQL compatibility is NOT a full functional rollback. Keep maintenance503 until
native ingress/provider/privacy/security-owner gates are separately closed.

---

## Preserved R2 report

# N3.7.R2 upload qualification and minimal remediation

Decision on 20 December 2026: **NO-GO for unrestricted public uploads**. Memory,
pre-buffer authentication and ordinary MIME mismatch defects have narrowly scoped
fixes and measured regression evidence. Content/privacy/signed-upload and orphan
policy gates below remain open. This report supersedes the earlier source-only
review for R2; the complete R1 copy and original evidence remain unchanged.

Built source `2cff3b18d1351f57b4d8cb555d45f2141404ed2c`, release
`artboard-phase1-f6fba2c9e3`, fingerprint
`6d443ad5c179e2a33186d8c1a3de5bb24f47fd0ebd4e0951545d9bab4eafe070`.
Exact image IDs and scan evidence are in RELEASE-ACCEPTANCE-R2.md. No production
DB, object bucket, provider, deployment or shared TEST environment was accessed.

## Route inventory and boundaries

All eleven multipart controller files now use `common/uploads/multipart.ts`.
The wrapper applies only to exact canonical `vps`; unset TEST invokes the original
Nest interceptors. Invalid explicit profiles fail closed. No source-image quality,
resolution, supported format, artwork count or PDF layout was reduced.

| API surface | Existing file/field limits retained | Access before buffering / qualification |
|---|---|---|
| POST /artist-submissions | Profile + cover +25 works +1 PDF =28 files, 10MiB each by default | Public intentionally. Final real parser/service/SQL accepts all28 at exactly the file-byte ceiling. Shared VPS admission applies. |
| POST /artist-submissions/revisions/resubmit |25 works, default10MiB each | Existing revision bearer guard before parser; missing token410 before body. Valid synthetic revision with25 full files201. Token expiry/reuse and admin flows also have earlier isolated acceptance evidence. |
| POST /opportunities/submit | One cover, min(configured upload ceiling,5MiB) | Public intentionally. Same API admission; Web aggregate/adversarial-parts test. A successful final-image maximum5MiB opportunity business submission was not separately exercised in this upload run. |
| POST /artworks/upload and /artworks/:id/image | One image, default10MiB | Artist auth before parser401; service ownership remains authoritative. Valid BFF upload/recovery201, foreign profile404 without a provider write. |
| POST /admin/artworks/upload | One image, default10MiB | Admin guard before parser401; existing actual-image admin mutation evidence covers target authorization. No new real admin or provider object. |
| POST /artists/:id/profile-image | One image, default10MiB | Artist auth before parser; ownership can still be checked in service after bounded buffering. Foreign profile404, no storage write. |
| PATCH /artist/dashboard/profile | One cover, default10MiB; one payload field64,000 bytes | Artist guard before parser401. Original profile validation/normalization unchanged. |
| POST /artist/collections/:id/cover | One image, default10MiB | Artist guard before parser401; collection ownership remains in service. |
| POST /portfolio-projects/public/:id/{artworks/upload,profile-image,collection-cover,cover-image} | One image, default10MiB | New VPS PortfolioUploadGuard authenticates AND checks owner before buffering; anonymous401, foreign404 before oversized body. Service mutation/revision checks retained. Unset TEST access behavior unchanged. |
| POST /portfolio-projects/me/:id/collections/:collectionId/cover | One image, default10MiB | Artist guard before parser401; service project/collection ownership retained. |
| POST /portfolio-projects/editor/:action |64 images x1MiB, one field128,000 bytes,65 parts | Existing artist + processing guards, then shared admission. Final Web/API live-preview accepts full64 images. Other action dispatch is reviewed source, not a separate real purchase test. |
| POST /portfolio-commerce/guest/live-preview |33 images x1MiB, one field128,000 bytes,34 parts | Existing guest processing guard plus new shared admission; actual API and Web maximum33 live-preview200. |
| POST /portfolio-commerce/guest/:action |33 images x1MiB, three fields128,000 bytes each,36 parts | Existing processing guard plus shared admission. Common normalization/storage contracts tested offline; no real purchase or payment made. Existing Guest snapshot persistence/retention unchanged. |
| POST /artworks/upload-url | Signed PUT compatibility, declared MIME/size, default900s expiry | Artist auth, but the actual upload bypasses application parsing/admission/content inspection. OPEN; never certified by the multipart results. |

This covers route/source inventory, shared compiled-parser behavior and selected
full business paths; it is **not** a claim that every endpoint/action/format has
had an independent end-to-end maximum-payload test. Registered public JSON/data-URI
routes and Web nonmultipart `.text()` branches are not automatically covered by
multipart admission. Edge/header/JSON/rate policy still needs explicit verification.

Web changes cover admin/artist artwork upload, artwork image replacement, profile
image, multipart dashboard profile, public opportunity submit, editor POSTs and
Guest commerce POSTs. Existing origin/session checks execute first where present.
Public submission/revision multipart requests may reach the API directly through
the configured reverse proxy; no unsupported Web proxy or provider was invented.

## Demonstrated defects and implemented controls

R1 accepted HTML declared as PNG (201, one mocked public write). R1 also admitted
three concurrent submissions (all201, observed peakRSS1,294,225,408 bytes) without
a global upload budget. Baseline maximum fixture was27x10MiB images plus a small
PDF:283,122,149 HTTP bytes; do not confuse it with the final full280MiB file test.

VPS API now admits **one multipart request per process**, shared across controllers.
Excess requests receive503/Retry-After:2 before buffering. Admission is retained
until controller Observable finalization, including if a client disconnects while
service work continues. Header budgets derive from retained per-file/count limits,
up to32 text fields x1MiB for general routes, plus8KiB/part framing allowance.
Largest envelope is327,647,232 bytes; it preserves28x10MiB files plus text/framing.
Chunked uploads are bounded by Multer file/field/part limits. New abort-aware
memory storage releases its owned chunks and cancellation listeners on failure;
there is no disk spool to delete. The parser has a120s deadline.

The final-image probe discovered legacy saved-portfolio aliases allowed an
anonymous request through PortfolioAccessGuard until a service check, after RAM
buffering. PortfolioUploadGuard now requires artist identity, validates UUID shape
and makes a lean owner query before multipart interception, VPS only. Record-level
mutation/CAS validation still runs later, avoiding reliance on a stale guard query.
Other authenticated ownership checks remain after the bounded parser where already
implemented; this is documented rather than described as universal pre-buffer ACL.

Web has its own **one active body-processing request per Node process**, shared by
a global Symbol across separately bundled routes. It bounds Content-Length before
reading and actual chunked bytes, and aborts after120s. Existing session/origin
logic remains. API limits still apply after Web reserialization. The returned
upstream response stream is not spuriously aborted after a successful handler.
These are per-process controls, not distributed quotas or edge connection limits.

Web aggregate envelopes at current defaults: single44,310,528 bytes;
opportunity39,067,648; dashboard10,567,680; editor67,772,416; Guest36,700,160
(existing35MiB). Refer to `uploadBudgets` for exact authoritative arithmetic.
Original API field limits remain64,000 /128,000 bytes, not rounded-up KiB.

Source writes now compare actual Buffer length with declared length and check
JPEG/PNG/WebP/AVIF/PDF signatures in reviewed default source paths. Obvious HTML
mismatch fails400 before storage. Guest normalization checks the same source
contract. No re-encoding is added to original storage. Existing Sharp40M-pixel,
2400px normalization and JPEG90 choices stay unchanged on their existing paths.
**Signature checking is not a complete decoder, AV scan or PDF sanitizer.**

Removed one unnecessary full Buffer copy before PutObject; PDF writes specify
Content-Disposition:attachment. Existing two upload attempts each have a20s
abort signal. Metadata/attempt deadlines do not make a public object private,
bind the compatibility signed PUT size or establish an atomic multi-object commit.

## Actual compiled-image evidence

Primary: `.data/artboard-security-79071fab-1350-4f46-9a93-26695594b978/` in the
isolated worktree. Its candidate receipt matches final R2 API/Web IDs. API tests
use compiled AppModule, real multipart parsers, services and disposable TLS
PostgreSQL/schema/accounts. Only R2 client sends and all mail methods are mocked;
no source/dist/node_modules overlay, real email, provider credentials or objects.
The fixture does not run every main.ts HTTP logging middleware. Synthetic CA/keys
and DB fixtures are never Git/transfer artifacts.

API:UID:GID999:987,capabilitiesALL dropped,NNP,read-only root,default Docker
seccomp,CPU2,memory3GiB/no container swap,PID256,tmpfs768MiB,SHM512MiB,Node
heap1536MiB. Web:997:986,CPU1.5,memory1536MiB/no container swap,PID128,tmpfs128MiB,
heap768MiB,read-only/capdrop/NNP/default seccomp. Internal disposable network,
no host ports or external egress. AppArmor native-host behavior is not certified
on Docker Desktop; no custom seccomp, privileged mode or browser is used.

| Test | Final result / observed measurement |
|---|---|
|28 files, each exactly10MiB (280MiB file bytes) |293,607,877 HTTP bytes;201;1,253ms; peakRSS664,117,248 bytes |
| Three concurrent maximum submissions |201,503,503; peakRSS718,905,344; maximum1,286ms |
|25-file revision |262,149,320 HTTP bytes;201;474ms; no real revision email |
| Guest33x1MiB live-preview |34,610,667 HTTP bytes;200;693ms API;5,179ms through bundled Web |
| Editor64x1MiB live-preview |67,126,505 HTTP bytes;200;2,093ms through bundled Web/API |
| Direct actual normalizer33 /64 images |52ms /95ms; retained normalization behavior |
| Native PNG render overlapping max submission | One1080x1440 slide;993ms; peakRSS769,789,952 |
| Header budget+1 |413 before body; zero body bytes sent |
| Per-file10MiB+1 |413 |
| Chunked oversized field, too many fields/files |400; bounded rejection (not expected413) |
| Disconnect after partial body + next upload | Client abort; next valid request201, admission recovered |
| Malformed/truncated images through actual normalizer | Both rejected; no normalization success claimed |
|81,000,000 pixels in253,657-byte valid compressed PNG | Existing40M normalizer rejects in4ms |
| Auth/ownership | Eleven guarded POST routes401 before oversized bodies; dashboard401; missing revision token410; foreign saved portfolio404 before buffer; foreign profile404/no write |
| Web admission / oversize / auth / recovery |503 /413 /401 /201 |
| Generated PDF visibility | Mock private bucket +r2-private reference; no public HTTPS object URL; unauthorized purchase PDF404 |
| Deliberately forged PNG signature+IEND only |201: OPEN proof that signature is not full content validation |
| Source submission PDF | Public bucket +public URL: OPEN privacy/content-delivery policy |
| Failure after partial object writes |400, zero submission record, seven public mock objects retained: OPEN retention/abuse policy |

The full run used121 mocked Put calls. Maximum observed processRSS808,312,832
bytes; Node maxRSS789,368KiB. API cgroup memory peak759,779,328 bytes/PIDs25;
Web cgroup peak372,989,952/PIDs18. Process sampling/high-water marks and cgroup
accounting are different metrics. Do not treat them as equal, subtract them as
noise or claim a worst-case capacity bound. The synthetic client shares the API
process and reuses its buffers with backpressure, adding test overhead.

Separate final-Web test:10,000 text parts (790,025 bytes)400 in1,941ms and300,000
tiny file parts (27,900,025 bytes)400 in6,116ms, peak551,616,512 bytes/PIDs18;
Web remained running/no OOM. Evidence `.data/artboard-parts-f3f0bb31-9520-4417-a59f-a872d431cf00/`.
These exercised bundled formData parsing before API part rejection; no claim of
streaming Web part-count enforcement. The aggregate cap and process limit remain
necessary even when API Multer rejects individual part counts.

Byte-ceiling fixtures are small valid images padded to exact file sizes, not a
matrix of maximum-resolution/high-entropy AVIF/JPEG or hostile native codecs.
Synthetic10MiB PDF-shaped content is not a certified complex/PDF-active-content
validation test. Cold image/format codec peaks, slow clients at the120s boundary,
OS kill/restart during an R2 batch, actual S3 timeout/retry/idempotency and real
CDN/bucket response headers remain unmeasured. Local Linux/WSL evidence is NOT
native VPS acceptance or public load/security certification.

Regression evidence: seven compiled API tests +three Web helper tests pass;
22 compiled lifecycle tests pass. Rejected/aborted requests release RAM admission;
this does not mean already-written R2 objects are removed. No existing snapshot,
quota, worker lease/fence, purchased artifact or frontend design changed.

## Open risks: stop before architectural expansion

1. `R2StorageService.createSignedUpload` signs a public PutObject using declared
   MIME, without a bound ContentLength or inspection of uploaded bytes before
   public visibility. Auth is not content validation. `requestUploadUrl` is
   exported but no current frontend callsite was found; compatibility API still
   exists. No real signed PUT or bucket policy was tested. Disabling this API or
   adding private staging/post-validation is a material compatibility/architecture
   decision; neither was silently implemented.
2. Submission original PDF is `ArtistSubmission.portfolioPdfUrl` in public storage,
   linked directly by admin UI. Random keys/attachment are not authorization or
   sanitation. Generated artifacts correctly using private storage do not resolve
   original PDF privacy/active-content delivery policy.
3. `deleteFile` deliberately defers ALL deletion pending a coordinated reference-
   safe collector. An earlier check-then-delete could race immutable snapshot/
   shared references. Failed-batch retention above is therefore real; eager delete
   is NOT a safe small fix. Require an approved staging/retention/collector policy
   and quotas/rate controls, then failure/retry/cleanup tests.
4. Source signatures can be forged. Original storage has no universal full decode,
   maximum pixel policy or AV quarantine. Adding40M to every original would impose
   a new resolution/business limit; do not do so without approval. Existing
   normalizers are bounded; this is not a blanket native-decoder safety proof.
5. Exact media origin/nosniff/Content-Type/cache/download headers, signed URL
   permissions and private/public bucket settings need separately authorized
   provider/DevOps verification. No claim that production is already safe.
6. Bound raw JSON/data-URI BFF input, public request rates and host ingress against
   intended business envelopes. Multipart controls do not cover all HTTP inputs.
   Worker remains disabled initially. Worst-case multi-codec uploads plus the
   full worker/preview mix on4vCPU/7.8GiB must be measured on native VPS.

See UPLOAD-LAUNCH-DECISION.md for classification, remaining decisions and minimum
closure tests. Guest Base64 snapshot redesign, direct-to-R2 redesign, destructive
cleanup and limits reductions were not undertaken.

## Precise source map

- `apps/api/src/common/uploads/multipart.ts`:options,storage,admitted and wrappers.
- `apps/api/src/common/uploads/content.ts`:validateSourceContent.
- `apps/api/src/storage/r2-storage.service.ts`:validateUpload,uploadFile,
  createSignedUpload,deleteFile,readQrSourceImage,clonePortfolioImage,private readers.
- `apps/api/src/modules/artist-submissions/{artist-submissions.controller.ts,artist-submissions.service.ts}`:createSubmission,resubmitRevision,source PDF storage.
- `apps/api/src/modules/portfolio-projects/portfolio-access.guard.ts`:PortfolioUploadGuard;
  portfolio-projects.controller.ts and module registration; editor/commerce controllers.
- `apps/api/src/modules/portfolio-projects/portfolio-guest.service.ts`:normalizeImages.
- `apps/web/lib/upload-admission.ts`:uploadBudgets,withUploadBudget; consuming API routes.
- `apps/api/test/{upload-contract.test.cjs,upload-web.test.cjs}`:repeatable source/compiled regressions.
- `deployment/vps/compose.production.yml`:derived exact VPS Web profile;
  web.Dockerfile.dockerignore:shared pure profile parser allowlist.
