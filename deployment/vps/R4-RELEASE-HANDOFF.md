# R4 final local acceptance and DevOps handoff

## Decision and identities

**PASS for local application qualification and preparation of an isolated native VPS qualification package. Public launch: NO-GO pending the independent gates below. No VPS action has been performed or authorized by this report.** Maintenance HTTP503 must remain active. No push or merge.

- Branch: `hotfix/n310-a2-r4`; built source: `5f12d70b32128a3180e188ba190f5486d558ac70`.
- Reviewed application/source commit: 39 files relative to documentation parent `36469faea8d78dbdfacf5d3afca69bcded4b7673`.
- Release: `artboard-phase1-de796a79e3`; source fingerprint: `da51add110bb48db08f141b6d04f1fcd0d9514016fcd6dd8abb8c8f045b7f35c`.
- R3 built baseline: `f675adf29bc3d9e551caa2b530742bae848b7adc`, release `artboard-phase1-1f46856c95`. Preserve all R1/R2/R3/frozen images, receipts, archives and evidence.
- Final handoff documentation can be committed as a Markdown-only descendant. Images remain bound to the built source above, not to a later documentation SHA. The fingerprint explicitly excludes Markdown; no identity check is bypassed.

| Image | Exact immutable image ID |
|---|---|
| api | `sha256:43f1f111f658c70ebcc23e7fe89b01c8fd00d66070bf3978627a631283830b9f` |
| web | `sha256:0e40bf808e84d08e8aa583ad6a4627817d2d7d11546649043ce65156287f2777` |
| migrator | `sha256:85db288500282ed07dbf5361fa58705a6b38e9033dc959eba36fbe679272e748` |
| bootstrap | `sha256:2c86d2270324449039dfb048b3b3880a7418ce01ee103ecdfddd54cbbcdf6d8c` |
| render-smoke | `sha256:e682408042da705dc08b55f970fc7d8874d9ec00f9d32ca3ed0439a2c7ea96b4` |

All five are Linux/amd64. Render-smoke extends the exact final API filesystem layers. Fixture PostgreSQL/source-tests images used only locally are not transferred. No image contains Chromium/Playwright/Puppeteer or new runtime tooling. The final handoff adds two Markdown files to the39-file implementation commit;41 reviewed paths total relative to its parent.

Archive: `artboard-r4-5f12d70b3212.tar`, **519423488 bytes**.

SHA256: `fa49c851e33291a268d4c3821d4a76d296c9d3e1e55c78c510feaf1eaa067b4a`.

Local location: `C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n310-r4-artboard-phase1-de796a79e3-20261220T234825Z`. This is outside OneDrive and Git. Export checked sufficient free space, refused existing files, verified all five manifest tags/IDs and the archive digest. The build receipt, bundle.json, three checksummed test companions, native script, Trivy reports, CycloneDX SBOMs and safe evidence accompany the TAR. Full prior upload/CVE documents are included without rewriting their conclusions. A separate checksummed review-evidence ZIP carries the security reports, SBOMs, prior decisions and selected safe local evidence; the image TAR identity stays unchanged.

## Root causes and corrections

R3's module-global privateReads rejected immediately whenever two deliveries were active; there was no queue or ENV override. Plain img bursts exceeded it. BFF dropped Retry-After. Generic Nest503 had no classified capacity code and therefore produced UNKNOWN. R4 keeps **two active deliveries**, adds **32 FIFO waiters, four-second admission timeout, 27-second overall request deadline**, and retains the existing <=20-second R2 read deadline. Admission precedes DB/R2/buffer allocation. Cancellation removes waiting callbacks and never releases an admitted slot until its underlying read settles. Release is once-only on response completion/closure. Overload remains a controlled503; raising capacity is not the fix.

Browser-realm shared loader: two active requests, at most64 entries, duplicate coalescing, three attempts, 90-second entry lifetime, abort/refcount and Blob URL cleanup. Retry is limited to typed temporary busy/read503 and honors bounded Retry-After with jitter. No retry of auth/404, integrity/configuration or unknown503. Covers admin list avatars, detail/gallery/lightbox, revision previews and private PDF. Migrated public images retain direct URL behavior.

Safe HTTP/observability codes: PRIVATE_FILE_BUSY, PRIVATE_FILE_READ_UNAVAILABLE, PRIVATE_FILE_INTEGRITY_MISMATCH, PRIVATE_FILE_CONFIGURATION. No raw provider details, file bodies, secrets, email addresses or revision tokens are added to logs.

R3's Origin guards compared browser Origin against internal NextRequest.url, which can be `https://0.0.0.0:3000` behind this proxy. Correct Nginx forwarded headers do not fix that comparison. Old guards did not read SITE_BASE_URL: **no R3 ENV-only workaround**. R4 uses validated runtime SITE_BASE_URL on exact canonical vps profile; rejects missing/foreign/internal Origin and cross-site writes; never trusts supplied Host as an allowlist. CSRF remains enabled. Unset TEST profile preserves existing request-origin/optional-Origin semantics. Shared helper replaces the same broken comparison in17 existing route families, without changing provider settlement or authorization.

## Completed actual-image/local evidence

| Qualification | Result and scope |
|---|---|
| Targeted source regressions | 16/16; queue FIFO, cap, deadline, abort/release; Origin/config/TEST and route coverage. API/Web TypeScript and production build pass. |
| Linux compiled-image pipeline | 44/44 commands; TLS/roles/migration/bootstrap, auth/activation, worker claim/lease/fencing/recovery, DB fault/shutdown/restore, native Generator variants/palettes/fonts, Portfolio/Guest/QR and browser-free checks. Disposable fixtures removed. |
| Private file HTTP | 12 scenarios against actual compiled R4 API/Web; synthetic DB/auth/GetObject. 28 simultaneous **10MiB** files including PDF: 28/28 direct and28/28 BFF, each293601280 bytes, full hashes match, max storage concurrency2. Mixed admins/revision14/14; bounded overload, four-second wait, waiting/admitted abort, slow-consumer27s deadline, storage/integrity/config faults and recovery. |
| Origin/CSRF compiled Web | 18 cases over actual Next server/internal URL: authenticated public Origin forwards all three target routes/methods to synthetic API; no-cookie401; missing/foreign/internal Origin and cross-site403 before upstream. No provider/payment calls. |
| Browser | Chrome159.0.8154.112: admin list, photos,25 artworks, coalesced lightbox, PDF,25 revision previews, mobile390px, bounded transient retry; no JS errors. External provider traffic explicitly blocked. |
| Upload/AppModule regression | 42 cases: 28x10MiB, concurrent maxima with existing upload admission retained,25 revision artworks,33 Guest/64 editor images, malformed/MIME/truncated/oversized/pixel guards, auth, private PDFs, sealed object replacement, failed publication/cleanup, native rendering overlap, audit and recovery. Real disposable TLS PostgreSQL, mocked R2/mail only. |
| Native companion preflight | Same12 private scenarios passed again with browser driver disabled; this is the exact transferred fixture variant. Still Docker Desktop Linux, not native Netcup evidence. |

Private-file workload peak RSS304201728 bytes; cgroup peak256614400; peakPIDs19. Full AppModule/upload regression peak RSS812843008, cgroup870797312, peakPIDs40. Different accounting metrics and synthetic workload: not interchangeable or native VPS measurements. Constraints: API3GiB/2CPU/256PIDs/tmp768MiB/shm512MiB; Web1.5GiB/1.5CPU/128PIDs/tmp128MiB; nonroot, readonly, cap_dropALL, no-new-privileges, requested AppArmor docker-default, default seccomp, isolated network/no published ports. WSL /proc/self/attr/current reports kernel, so actual AppArmor enforcement is not a local PASS; the native script requires docker-default (enforce). No real providers, database credentials or production records.

Evidence paths: `deployment/vps/results/n310-r4/` (results.json, browser-results.json, origin-compiled.log, upload-summary.json, native-companion-results.json, constraints/cleanup, scan-summary.json, compiled-hashes.json); complete44-command evidence: `deployment/vps/results/artboard-phase1-3628ec401a/commands.json`. These are ignored results, not Git source. Failed harness iterations are retained locally; successful fixtures corrected Windows CRLF/canonical Origin test inputs rather than weakening guards. Raw failed debug/base64 dumps are excluded from the transfer evidence.

## Migrated data and compatibility

**No schema changes. No new migrations. No dependency, bucket, R2 object, route, Nginx, infrastructure or production ENV changes.** Existing R3 migration inventory is unchanged. Both Prisma adapters/TLS target policies and ownership/integrity rules are retained. R3 pending UploadOperation/UploadObject and already published/migrated media use existing formats/keys; this hotfix does not rewrite them.

Disposable data-shape qualification created73 artists/73 accounts/1087 artworks/29 disciplines, read a migrated-style public artist successfully and created/read a fresh pending submission through compiled application paths. This proves the unchanged-schema/fixture contract, **not** direct verification of real migrated records. The real pending submission `efcd2656-82b6-4ee9-9d29-ca97ef2c24c3` was not queried. DevOps must inspect it read-only after separately approved rollout. Do not recreate it or change its hashes to pass tests.

## ENV and routing delta

No new variable. Web must retain exact `ARTBOARD_DEPLOYMENT_PROFILE=vps`, `SITE_BASE_URL=https://artstudio360.me`, `INTERNAL_API_BASE_URL=http://api:4000`, NODE_ENV=production. APP_ENV, WEB_ORIGIN and PUBLIC_* runtime fields are not used as a Web CSRF replacement. API CORS/WEB_ORIGIN, PostgreSQL verified TLS/CA/target and all provider settings remain unchanged.

Keep PROMOTION_WORKER_ENABLED=false, PORTFOLIO_RECOVERY_WORKER_ENABLED=false, UPLOAD_RECOVERY_WORKER_ENABLED=false and BILLING_WORKER_ENABLED=false. No mail or billing activation is authorized. Existing VPS prohibitions of TEST recipient/copy and sandbox billing flags remain. Native fixtures replace auth/storage with synthetic implementations; they do not start business workers.

Existing routing/methods preserved: admin private GET `/api/admin/submissions/:id/files/:fileId` -> `/artist-submissions/:id/files/:fileId`; revision file POST remains token-authenticated; no-store and private attachment headers retained. BFF forwards validated Retry-After for typed transient503; private response budget remains30s. Target CSRF routes POST `/api/artist/promotions/generations`, PUT `/api/artist/promotions/draft`, POST `/api/portfolio-editor/live-preview?paged=1` retain auth and original upstream paths. No Nginx size/method/timeout or direct API upload routing changes are required.

## Security scans and explicit launch gates

All five exact image IDs scanned successfully with Trivy0.77.0 digest `6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36`. Vulnerability+secret reports and CycloneDX outputs completed without suppression; zero scanner secret findings (not a proof of absence of every secret). Vulnerability DB updated 2026-12-20T07:12:13.438584139Z, SHA256 `ef4497533c8a14fea289206d0797eca4c92827b9c672107e0b55cb27d92ff1c4`. It was current at scan time; re-scan if it expires before release approval. Package name/version inventories exactly match R3 for all five images.

Seven inherited unique HIGH/CRITICAL findings remain: CVE-2023-45853, CVE-2025-69720, CVE-2026-16742, CVE-2026-41992, CVE-2026-54369, CVE-2026-91094, CVE-2026-9538. Per image9HIGH+1CRITICAL package records; these are **seven unique advisories**, not ten unique CVEs. Full component/function/input-path/vendor patch/mitigation matrix: `docs/observability/CVE-REACHABILITY-R3.md`. No risk acceptance is inferred. Native static supplier/SBOM provenance limits remain open; npm/CycloneDX alone is not complete codec coverage. No Chromium was reintroduced.

**Additional build constraint:** build receipt retains R3's empty NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY. Existing card-fields component reads it at build time. This candidate is suitable for isolated hotfix qualification, **not payment readiness approval**. Actual checkout needs an independently approved intended public integration-key build/configuration and new image identities/affected tests if that value changes. Do not assume a runtime ENV edit rewrites a NEXT_PUBLIC bundle. No provider credentials were accessed or payments tested.

## DevOps sequence and rollback (requires separate approval)

1. Verify transfer hashes and load only the uniquely tagged R4 images; preserve R3 tags/archive and frozen fallback. Run the offline native script from R4-NATIVE-ACCEPTANCE.md. Stop on any mismatch/FAIL/OOM/security-policy issue. Native evidence and residual CVE acceptance require review.
2. Only following explicit rollout approval, use the existing reviewed production compose/config/volumes/network; pin R4 API/Web IDs, keep current secrets and maintenance503. No migrator/bootstrap execution, SQL/data import, object rewrite, worker activation or Nginx changes are part of R4. Preserve existing compose stop grace75s and ManagedWorker shutdown policy; do not shorten them. Verify health and exact running IDs without dumping ENV.
3. Behind private maintenance bypass, authorized admin checks actual existing pending submission/photos/PDF, migrated profiles and multi-tab/revision bursts. Check typed safe telemetry, no private data in logs, no unexpected503, correct Origin handling on the three routes. Generator/live-preview business tests and worker/email/payment actions remain subject to their separate authorization.
4. On failure keep maintenance503, stop R4 gracefully with the existing compose service stop grace, restore the preserved **R3 API and Web IDs** using previous operator config and existing DB/volumes. No schema rollback/data deletion. R3 reintroduces these two known bugs; maintenance must stay active. R1/R2/frozen artifacts are retained but are not substitutes for an R3-schema-compatible rollback after private uploads/migration.

See `R4-NATIVE-ACCEPTANCE.md` for complete transfer, native offline commands, evidence and task-only cleanup. This report is an application handoff; it neither connects to nor changes the VPS.
