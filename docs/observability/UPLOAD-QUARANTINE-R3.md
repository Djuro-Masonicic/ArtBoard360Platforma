# R3 upload quarantine design (local candidate)

No provider access, deployment or public-launch approval. Existing buckets only.

* VPS submissions and revision replacements allocate a durable journal manifest
  before any object write. Originals and PDFs enter the existing private bucket;
  pending requests never create public objects. Full native content decoding is
  isolated in a child with stripped provider/DB environment, a 30-second deadline,
  one decoder at a time and a 512-MiB observed-RSS budget. Source bytes are not
  re-encoded or resized; original file counts/byte limits remain unchanged.
* Signed PUTs target only random private incoming keys for at most 300 seconds,
  binding content type and length. Completion authenticates the artist and object
  assignment, validates actual bytes, and conditionally creates a separate sealed
  private object. Clients never receive write URLs for sealed/public keys.
* SHA-256, exact private keys and operation state are immutable after validation
  and commit. Database references and publication intent commit together. Only
  approved images are subsequently copied, byte-for-byte, to immutable public
  keys using conditional creation; PDFs cannot enter that publication path.
* Failed publication is durable and retryable; a lost acknowledgement verifies
  existing bytes rather than overwriting. A saved approval is not rolled back or
  deprived of its account-activation email when object publication is delayed.
* OPEN operations expire after 24 hours; failed multipart operations expire
  immediately. Commit and sealing lock the operation row. A collector claims an
  expired operation before removing only its recorded private keys. COMMITTED
  operations are never collected. Retained CLEANED tombstones are periodically
  reaped to handle late provider writes; no list-bucket inference/public deletion.
* Admin reads and revision-token reads resolve current record membership, stream
  no-store protected responses, force PDF attachment and never disclose signed
  GET URLs. Private deliveries admit at most two in-flight response lifecycles.
* Optional `UPLOAD_RECOVERY_WORKER_ENABLED` defaults false; when explicitly enabled
  in VPS, one ManagedWorker tick every 30 seconds retries at most four publications
  and cleans one operation/four objects plus four aged tombstones. Initial
  production workers stay disabled. An authenticated admin recovery endpoint is
  available for qualification; no automatic environment change is authorized.

## Additive schema and rollback boundary

New migration `20261220170000_upload_quarantine` adds UploadOperation,
UploadObject and their integrity trigger/function. No historical data rewrite,
new bucket, service, dependency, provider call or destructive migration. Strict
roles/grants inventories explicitly include only these new objects.

R1 schema remains compatible after the additive migration, but R1 does not
understand newly private pending-submission files or their protected reader.
After accepting R3 submissions, reverting the application to R1 is therefore
NOT a complete functional rollback. Preserve R3 as the minimum file-reader
version or retain maintenance and plan an explicit journal-aware rollback.
Do not down-migrate/drop journals or restore an older database over new writes.

## Operational gates and residual risks

Previously public source PDFs stay public at their old provider keys until an
independently authorized inventory/copy/verify/delete/CDN-invalidation operation.
No such operation was executed here. No claim of historical-privacy closure.

PDF.js structure/operator parsing is not antivirus, CDR or proof of harmless
content. PDF originals remain private, attachment-only and sandbox-headered;
reviewers must use an updated viewer. Password-protected original PDFs remain supported: PDF.js must recognize the
encryption structure, but encrypted operators cannot be inspected without a
password. They remain private attachments; no claim of full content validation
or malware clearance is made for them. Complex valid files can hit the
bounded decoder CPU/RSS deadline: qualify actual supported inputs before launch.

Distributed database/object storage has no cross-system atomic transaction.
Durable preallocated keys, conditional copies, fencing and retained reaping
recover its partial failures; production recovery must be operated and monitored.
R2 conditional-write/CORS behavior still needs isolated provider qualification
under separate authorization. R3 has not accessed actual R2 or the native VPS.

Authoritative references: [R2 S3 API](https://developers.cloudflare.com/r2/api/s3/api/),
[Sharp input/stats](https://sharp.pixelplumbing.com/api-input/).
