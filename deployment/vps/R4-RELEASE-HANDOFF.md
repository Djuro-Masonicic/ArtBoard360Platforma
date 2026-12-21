# Consolidated R4: private-file503 and systemic Origin403 final handoff

**Local application qualification PASS. Prepared for separately authorized isolated native VPS qualification only. Public launch: NO-GO pending independent gates. No VPS access, rollout, push or merge occurred. Keep public maintenance HTTP503 active.**

This supersedes the earlier R4 deployment handoff for release artboard-phase1-de796a79e3. Its Git commits, images, archive, reports and SHA256 remain preserved. R1/R2/R3/frozen fallback are also preserved.

## Immutable release identity

- Branch: `hotfix/n310-a2-r4`.
- Built source: `0ddf843b915c2f2d3e3a03bde7fdd6bd275f5c32`; release: `artboard-phase1-18c5c32181`.
- Source fingerprint: `7b13e080df50662f8c27bffceee486420e6a6eaf5e0007198605305d1c1c8d4b`.
- R4 contains61 reviewed changed paths relative to parent36469faea8d78dbdfacf5d3afca69bcded4b7673. Final Markdown-only documentation commit is a descendant of the built source, not an image rebuild. Markdown is excluded by the existing fingerprint contract; the receipt identity is not bypassed.
- Active R3 baseline remains f675adf29bc3d9e551caa2b530742bae848b7adc / artboard-phase1-1f46856c95.

| Image | Exact Docker29 containerd image ID |
|---|---|
| api | `sha256:37b262fe24351b11add4ed2b868ea3f2327bee34ca1e3caafdb142d0fec0e647` |
| web | `sha256:06592289e873240d8c11695aca53cd1f82dbd7c82296aac90b7beb02b65c1713` |
| migrator | `sha256:dfc655dee1c6c75cb5acbf13a2a21b2c3f4881559182b85350cbd3786a4b8947` |
| bootstrap | `sha256:8f4db92c375c72779cf971d240a7da3871cf777bd3c0f80367474feff1c7063f` |
| render-smoke | `sha256:a5bf44d106c4e7dd0cf94eca48475fe8e30aaa7aa2979092daa4d8978a1e612b` |

All five Linux/amd64. Render-smoke extends final API layers. No Chromium/Playwright/Puppeteer runtime reintroduced. SQL, database target/TLS adapters, migrations, schema and dependency files are unchanged. All17 selected compiled API/native renderer/content/font/SQL hashes match the preceding R4; every image was independently rescanned under its new identity.

Archive: `artboard-r4-0ddf843b915c.tar`, **519426560 bytes**, SHA256 **a5911de35574183e75abc9829df000f179bc9bc8a8bf5c19ebae19a3426660cd**.

Location: `C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\n310-r4-systemic-artboard-phase1-18c5c32181-20261221T002208Z` (outside OneDrive and Git). Export preserves previous files, checks free space, verifies five OCI index identities plus every content-addressed blob and config. Docker29 image IDs bind OCI indexes; treating them as legacy config digests would be incorrect. Transfer manifest, build receipt, bundle, three bounded offline companions, native script and review-evidence ZIP accompany the TAR.

## Shared root cause and scope

R3 compares browser Origin with internal NextRequest.url; behind self-hosted Next this can be https://0.0.0.0:3000 despite correct Nginx Host/X-Forwarded-* headers. SITE_BASE_URL was ignored there: **there is no supported R3 ENV-only correction**. Referrer-Policy:no-referrer is not the cause; legitimate mutations retain Origin without Referer.

R4's single authority is exact ARTBOARD_DEPLOYMENT_PROFILE=vps plus validated HTTPS root SITE_BASE_URL. Missing/null/foreign/internal/malformed Origin, invalid explicit profile/configuration and cross-site Fetch Metadata fail closed. Supplied Host and forwarded headers cannot expand the allowlist. Unset TEST request-origin/optional-Origin defaults are preserved; no shared TEST configuration was changed.

All reported403 routes, including PUT /api/artist/collections/snapshot, use this contract. Full AST inventory:50 exported POST/PUT/PATCH/DELETE handlers,49 canonical guard consumers and one permanently retired side-effect-free404 checkout. Nineteen previously unguarded handlers now reject before cookies, body/multipart buffering or upstream work; admin artwork upload also rejects before upstream session lookup. Separate activation-resend equality is unified, closing null===null failure. Payment/analytics stricter rules remain. See R4-ORIGIN-AUDIT.md for every route family, API bearer/CORS/capability boundary and Next built-in Server Actions distinction. No API CORS/authentication/provider settlement redesign.

Private files retain two active deliveries,32 FIFO waiters,4s admission wait and27s overall deadline, with existing<=20s R2 deadline. Admission precedes DB/R2/Buffer allocation; cancellation/release never advertises capacity while a read still runs. Browser shared queue caps2, deduplicates, bounds entries/attempts/lifetime, aborts unused work and revokes Blob URLs. Retry only typed transient busy/read503, with bounded forwarded Retry-After; no retry of auth/404/integrity/configuration/unknown errors. Admin list/detail/lightbox/revisions/PDF covered; public migrated media keeps existing direct behavior. Safe codes PRIVATE_FILE_BUSY, PRIVATE_FILE_READ_UNAVAILABLE, PRIVATE_FILE_INTEGRITY_MISMATCH, PRIVATE_FILE_CONFIGURATION replace UNKNOWN for these paths, without raw provider or user data.

## Actual final-image qualification

| Check | Evidence and result |
|---|---|
| Targeted regressions |18/18 PASS; all mutation exports enumerated, rejection ordering, canonical/invalid profile and TEST defaults, private FIFO/deadline/cancellation/retry/dedup/privacy. API/Web typechecks and image build passed. |
| Full Linux compiled-image pipeline |44/44 commands PASS; disposable TLS PostgreSQL/roles/migration/bootstrap, auth/activation, claim/lease/heartbeat/fencing, worker faults/shutdown/recovery, restore, native Generator variants/palettes/fonts, Portfolio/Guest/QR and browser-free probes. |
| Actual local HTTPS Nginx |78 legitimate concrete operations,624 bad-origin/metadata rejections before upstream,78 missing-Fetch-Metadata cases,5 no-cookie401 checks, retired404. All target/dashboard/profile/artworks/collections/promotion/Portfolio/QR/admin/billing routes; JSON and multipart. TLS certificate verified against synthetic CA by Node. Correct production forwarding headers and Referrer-Policy:no-referrer; requests omit Referer. |
| Actual browser HTTPS |Chrome159.0.8154.112,8 mutation families all200 and cross-site request blocked. Nginx wire logs prove canonical Origin, no Referer and Sec-Fetch-Site:same-origin for every request; CDP interception snapshots omit that latter header, so were not used as wire proof. Scoped synthetic certificate exception only in browser context; independent Node suite performs strict CA validation. |
| Private HTTP/Browser |12 scenarios:28x10MiB direct andBFF all200/full hashes (293601280 bytes each), max2 storage reads; mixed admins/revisions14/14, FIFO overflow,4s wait, waiting/admitted abort,27s slow-consumer deadline, safe failure codes and recovery. Chrome list/photos/25works/coalesced lightbox/PDF/25revision previews/mobile390px; no JS errors. All external provider requests blocked before network. |
| Upload/AppModule regression |42 cases PASS:28x10MiB,25 revision works,33 Guest/64 editor images, concurrent maxima with existing admission, invalid/MIME/truncated/pixel limits, auth/ownership before expensive work, signed upload/seal/replay/replacement, private PDF, interrupted/failed publication/cleanup, render overlap, audit/analytics and migrated-shaped data. |
| Portable native companions |Exact transferred content test,78-operation Origin matrix and12 private scenarios pass locally; script syntax and five image/hash/browser-free probes PASS. The portable Origin test uses network:none HTTP with HTTPS forwarding headers, **not TLS/Nginx**; actual TLS evidence is the separate local test above. Native Debian execution remains pending. |

All payment/email operations in transport matrix terminate in synthetic mock; no provider calls, real charges or emails. Actual worker tests use isolated fixtures only; production workers remain disabled. Synthetic upload data:73 artists/73 accounts/1087 artworks/29 disciplines, existing-style public read200 and new pending submission201. Real migrated rows and pending submission efcd2656-82b6-4ee9-9d29-ca97ef2c24c3 were never queried or changed.

Private HTTP peak RSS303120384 bytes/cgroup261492736/PIDs19. Full upload peak RSS850178048/cgroup953233408/PIDs40. These are distinct accounting metrics, synthetic local measurements, not native VPS evidence. API3GiB/2CPU/PIDs256/tmp768MiB/shm512MiB; Web1.5GiB/1.5CPU/PIDs128/tmp128MiB. Nonroot999:987/API and997:986/Web, read-only, cap_dropALL, no-new-privileges, default seccomp and requested docker-default AppArmor. WSL reports attr/current=kernel: local evidence does NOT prove AppArmor enforcement. Native script strictly requires docker-default (enforce); no bypass.

Evidence: deployment/vps/results/n310-r4-origin/ (HTTPS results, browser wire headers, private/browser/native-companion results, safe codes, constraints/cleanup, scan summary/compiled hashes). Full44-command record: deployment/vps/results/artboard-phase1-19345811f7/commands.json. Full42-case source log: .data/artboard-security-fef8354a-bd82-42bb-8cac-fd75de102fb5/upload-qualification.log. Safe selected evidence and complete Trivy/SBOM/upload/CVE documents are packaged. No synthetic TLS private key, raw debug/base64 dump, credentials or real ENV included. Failed harness iterations corrected test invocation/transport assumptions, not production guards.

## Operator ENV/routing and compatibility delta

No new ENV required. Web runtime:

```dotenv
NODE_ENV=production
ARTBOARD_DEPLOYMENT_PROFILE=vps
SITE_BASE_URL=https://artstudio360.me
INTERNAL_API_BASE_URL=http://api:4000
```

WEB_ORIGIN remains an API CORS setting; APP_ENV/WEB_ORIGIN/PUBLIC_* are not replacements for Web canonical CSRF origin. Keep verified PostgreSQL TLS/CA/identity/target and existing R2/Resend/provider contract unchanged. NEXT_PUBLIC fields are build-time. No Nginx, upload-size, timeout, public URL, bucket or object rewrite required.

Keep PROMOTION_WORKER_ENABLED=false, PORTFOLIO_RECOVERY_WORKER_ENABLED=false, UPLOAD_RECOVERY_WORKER_ENABLED=false, BILLING_WORKER_ENABLED=false. No email/billing activation authorized; VPS TEST-routing prohibitions preserved. Worker lifecycle implementation unchanged by systemic supplement.

Existing BFF methods/cookies/ownership/upstream mappings preserved (complete78-operation matrix in evidence). Private admin GET /api/admin/submissions/:id/files/:fileId -> /artist-submissions/:id/files/:fileId, no-store/attachment/privacy and30s BFF budget retained. Revision token POST stays capability protected. Correct HTTPS Origin is checked before all mutation work; no Referer requirement. Production proxy must retain Host/X-Forwarded-Host/Proto/Port correctness, existing direct API upload routing/admission budgets and maintenance bypass controls. Do not publicly expose an extra API path or enable arbitrary origins to resolve this issue.

**No new migrations. R3 schema/data formats preserved.** No R4 migrator, bootstrap, import or rollback SQL needs execution. Existing pending/private references remain immutable; authorization/hash checks retained. Rollback can restore preserved R3 API/Web IDs with existing DB/volumes and secrets, leaving maintenance503 because R3 reintroduces both known bugs. Preserve compose75s stop grace and ManagedWorker drain policy; never delete data/objects to roll back.

## Security scan and remaining launch gates

Five exact final IDs scanned:Trivy0.77.0 digest6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36; no suppression, vulnerability+secret reports and CycloneDX SBOMs. Zero scanner secret findings, package name/version sets unchanged from prior R4. DB updated2026-12-20T07:12:13.438584139Z, SHA256ef4497533c8a14fea289206d0797eca4c92827b9c672107e0b55cb27d92ff1c4; current during scans, NextUpdate2026-12-21T07:12:13.438583839Z. Refresh if expired before release approval.

Seven inherited unique HIGH/CRITICAL advisories remain (per image9HIGH+1CRITICAL package records):CVE-2023-45853,CVE-2025-69720,CVE-2026-16742,CVE-2026-41992,CVE-2026-54369,CVE-2026-91094,CVE-2026-9538. Complete vendor/function/input/mitigation/patch matrix:docs/observability/CVE-REACHABILITY-R3.md, included whole in package, alongside UPLOAD-REVIEW.md and UPLOAD-LAUNCH-DECISION.md. No implicit risk acceptance. Static native dependency provenance/SBOM completeness and malicious-PDF residual risks remain explicit.

**Payment build blocker retained:** receipt publicAllsecureIntegrationKey is empty, as in preceding candidates. Card-fields reads NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY at build time. This release is for isolated hotfix qualification, not checkout readiness. An independently approved intended public-key build, new identity and affected retests are required for public card checkout; runtime ENV cannot rewrite the Next bundle. No credentials/provider were accessed.

Native Debian security/resource/behavior tests, independently authorized rollout and real ingress/migrated-data checks, current CVE/risk disposition and payment/provider acceptance remain release gates. Windows browser plus WSL Linux are not native Netcup evidence.

## DevOps next step and STOP

Follow R4-NATIVE-ACCEPTANCE.md only after separate transfer/test authorization. Verify pinned manifest/archive/image IDs and run offline synthetic suites; STOP for evidence review. No live provider, real database, email/payment or production workers are used by those probes. Only a later explicitly approved rollout may pin the new API/Web IDs using unchanged reviewed configuration behind maintenance503. Then inspect existing real pending photos/PDF and representative same-origin flows through actual HTTPS ingress, with no unauthorized side effects. Any failure keeps maintenance, restores R3 gracefully and requires review. This handoff authorizes neither rollout nor public launch.
