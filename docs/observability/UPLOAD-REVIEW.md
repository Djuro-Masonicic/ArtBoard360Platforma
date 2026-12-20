# Upload security review ? source findings, no redesign

Candidate source and frozen storage paths reviewed on20 December2026. No upload,
object, real user file or production bucket was accessed. Existing image quality,
counts, renderer capabilities and storage behavior were not changed.

## Confirmed controls

- R2StorageService.validateUpload has JPEG/PNG/WebP/AVIF MIME allowlists, PDF-only
  portfolio declarations, configured10MiB default per-file bound and separate
  generated Portfolio PDF ceiling max(configured limit,50MiB). SVG MIME is not in
  the image allowlist. This is not proof that submitted bytes match their MIME.
- Artist/admin artwork routes use guards before file processing; record ownership
  is checked by services. Generated PDF/QR/PNG artifacts use private bucket,
  owner-resolved keys, path checks, bounded reads and download authorization.
- readQrSourceImage and clonePortfolioImage normalize/inspect through Sharp with
  40M-pixel bounds, body-byte bounds, HTTPS historical-host allowlist and explicit
  redirect handling. Owned public R2 objects use SDK reads. No arbitrary user URL
  is intentionally accepted by those paths. DNS/provider behavior is not certified.
- Preview multipart normalization has1MiB/file,64 files,1 field/128k and65 parts.
  These are existing per-request limits, not a global memory/concurrency budget.
- No uploaded archive extraction CLI or browser renderer is introduced. Native
  parsers remain reachable by untrusted image/font/PDF data; browser absence does
  not prove parser memory safety or resolve native-library CVEs.

## Remaining public-launch gates

1. Public artist submission stores multipart files in RAM; counts allow profile,
   cover, up to25 artworks and one PDF, each subject to the per-file bound.
   There is no demonstrated application-wide aggregate upload/concurrency memory
   budget. The theoretical aggregate can be hundreds of MiB before processing,
   per request. Independently verify Nginx body limits, request deadlines and
   admission/rate controls against container RSS under concurrent uploads. Do not
   silently lower artwork counts, pixel quality or existing functionality here.
2. validateUpload relies on declared MIME/size; uploadFile does not universally
   decode every uploaded original or perform antivirus/quarantine. Signed-upload
   compatibility can bypass application byte inspection before object creation.
   Review content-signature validation, PDF active-content delivery policy and
   scan/quarantine requirements separately. Do not label these controls present.
3. Verify storage metadata, Content-Type/nosniff, PDF Content-Disposition, CDN/cache
   origin separation and private-bucket nonpublic policy with an authorized
   provider test. Current media origin is separate from application origin, but
   no live DNS/CDN/bucket policy was inspected. Legacy public submission PDFs need
   explicit privacy/access review; private generated artifacts do not prove all
   historical source objects private.
4. Native parser supplier/SBOM completeness and fresh image scans remain open.
   Do not suppress findings based only on missing standalone utility binaries.
5. Crash/orphan cleanup and Guest Base64 snapshot retention remain existing
   architecture concerns. No R2 garbage collection or snapshot redesign occurred.

These are release blockers until qualified by isolated hostile/oversized-file,
concurrency and header/access tests or explicit operator risk decisions. This
review intentionally does not invent successful upload security acceptance.

Source: apps/api/src/storage/r2-storage.service.ts (validateUpload, uploadFile,
createUploadUrl, readQrSourceImage, clonePortfolioImage, artifact readers);
modules/artist-submissions/artist-submissions.controller.ts (createSubmission),
modules/artworks/artworks.controller.ts (upload-url/upload/image),
modules/portfolio-projects/portfolio-editor.controller.ts (preview multipart).
