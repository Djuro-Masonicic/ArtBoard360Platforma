# AllSecure VPS sandbox - final source and artifact handoff

Prepared on 21 December 2026. Local package preparation complete; native VPS and real-provider acceptance remain pending. **Eligible for separately authorized isolated qualification only. Public launch: NO-GO until the gates below are closed.** No push, merge, VPS connection, deployment, real email, payment, production database or R2 access occurred.

This supersedes the initial checkpoint in ALLSECURE-SANDBOX-LOCAL-RESULTS.md. The preserved R4 handoff still describes its old, empty-key images; do not use its pinned acceptance script for this package.

## Exact source / image relationship

- Branch: `hotfix/vps-allsecure-sandbox`.
- Reviewed application source commit: `e1b55aac7e3b54f4836879d5d15b8079a8085b5f` (16 reviewed paths).
- Parent: `172873bf1cc59ad1b1a23b3a8524856abf5bdf54` (preserved R4 branch).
- Release: `artboard-phase1-d9d6409ba9`.
- Source fingerprint: `310750840b45fb6b5cabc410896ca720cb19c740554ca86f9f11d89b4df05a07`.
- Original images were built before the local source commit. The full build fingerprint was verified unchanged before and after commit; none was rebuilt, retagged or substituted. The final receipt links that exact source to each immutable image. Markdown-only final handoff additions are excluded by the existing fingerprint contract; this is verified, not bypassed.
- Existing browser-public key is embedded in Web. SHA256: `25809965722489f689c6253dbf647922c3559f57668670edf5e22645b72977e7`. Runtime `web.env` or restart cannot change the compiled value. No private API credential is in that key or build arguments.

| Target | linux/amd64 immutable Docker image ID |
|---|---|
| api | `sha256:eca2a67dea9ee2b3d43a4a4c10ca0e469b2defd5e935c6d08f41decc13c378d4` |
| web | `sha256:e1cc94012688c2ad740600acd70290e139287f142000e7584aaf65ab45786a1e` |
| migrator | `sha256:6cc9deaa6c8d0d60b7600d96793ec5c7d820867e218b9efb8b0c8524f472c658` |
| bootstrap | `sha256:8f05a2296e0720e46cc10bf0230b713407b0153c2be0deb2c8e62dd42ded721c` |
| render-smoke | `sha256:1f43580520d01771c45648aa0158df65203029f8d2fe91df29790da0bbe06765` |

All five tags are `artboard-<target>:artboard-phase1-d9d6409ba9`. Render-smoke extends the API image's exact root filesystem layers. Docker 29 containerd IDs bind OCI indexes; they are not legacy config-file digests. Every content-addressed blob in the archive and all five platform configs were independently checked. SQL/font/native/content hashes plus changed compiled sandbox modules and Web key digest are checked again by the new native script.

## Transfer artifacts

- Windows directory: `C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\allsecure-sandbox-artboard-phase1-d9d6409ba9-20261221T085935Z` (outside OneDrive and Git).
- Image archive: `C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\allsecure-sandbox-artboard-phase1-d9d6409ba9-20261221T085935Z\artboard-allsecure-sandbox-e1b55aac7e3b.tar`.
- Archive bytes: **519431168** (approximately 495.37 MiB).
- Archive SHA256: **14536b7531b4ae8f0e080cec76622dcd8f27e32a59e4cb0d37aa3c23306c2174**.
- Manifest: `TRANSFER-SHA256SUMS`, SHA256 **b6eb47449c97d813945b31f88182260b11a441c0f99729d9a9996723439f80a5**.
- `build-receipt.json`: sanitized final receipt, five image IDs/platforms/layers, source fingerprint/commit, original receipt SHA256 and public-key SHA256; no raw key or provider credentials.
- `bundle.json`: archive identity and companion identities.
- `review-evidence.zip`: full five Trivy reports and five CycloneDX SBOMs, safe selected source/browser/payment/Linux logs, reviewed source patch, complete upload review/launch-decision/CVE reports and existing operator contracts. ZIP SHA256 **ad2c17d17c6bd63217de3b6bb3d197fa586f05e0ad8475f653e25316de695b46**.
- `allsecure-native-acceptance.sh`, four bounded synthetic companions and `reviewed-source.patch` are pinned by the manifest.
- Scanner caches and per-image scanner input TARs in the working artifact directory are auxiliary and **must not be transferred**. The transfer block selects the manifest allowlist only.

## Qualification results and limits

| Evidence | Result |
|---|---|
| Final full compiled Linux pipeline | 46/46 commands exit 0, including disposable PostgreSQL TLS/identity/roles/migration/bootstrap, auth/activation, workers/leases/heartbeat/fencing, fault/restart/outage recovery, native Generator/Portfolio/Guest/QR, health/BFF. Existing exact-image evidence is retained; no image/source change justified repeating it. |
| New VPS sandbox policy/gateway/webhook | 6/6 source and 6/6 final compiled API; repeated with the transferred companion. Explicit enable, safe disabled default, bad/padded configuration, pinned origin, mail/rapid-renewal bans and signature rejection. All providers synthetic. |
| Audit/receipt/mail privacy and routing | 45/45 mocked source regressions; customer/admin routing and sender selection preserved. |
| Optimized checkout browser | 51/51, no runtime errors; guest/Generator/Premium/consent/declines/retry/recovery/card removal with synthetic Payment.js/API/mail. Initial development-harness navigation hit its 5-second compilation deadline; optimized rerun passed. |
| One-time PostgreSQL payments | **64/65**. One fixed two-page CV assertion also fails on preserved R4 test image `sha256:8020b2dc7506705b3ec280c02e0a7cc4846aec05f36c5b16c473977d56f3abb7`. PDF source/assertion not altered to force PASS. This is an open inherited pagination/test discrepancy, not universal acceptance. |
| Premium PostgreSQL payments | Initially 86/89: three reset cases lacked their deliberately excluded SQL fixture. Read-only mounting the exact fixture and rerunning those three produced 3/3; 89 unique cases covered across both runs. |
| Reuse of payment DB evidence | DB suites ran in preliminary test image `sha256:da0c5c24a413738e39d6b909f6a06798925111578fe5e31e28111b3071e45761`; the initial48-file proof is retained in image-proof.json; final packaging independently compared all196 compiled API source/CLI JS files with this final API and found exact equality (compiled-full-comparison.json). Do not describe the source-test container as the shipped API image. |
| New transfer preflight | Shell syntax, all five image/hash/browser-free probes, Web public-key digest, compiled policy 6/6, upload validation and concrete Web Origin matrix passed locally. The final cleanup change received a separate syntax check; it only registers the first disposable probe before execution. |

Local Docker Desktop Linux/WSL2 is **not native Debian VPS evidence**. The portable Web test uses network:none HTTP with production HTTPS forwarding headers, not actual VPS TLS/Nginx. Native script retains strict AppArmor enforcement checks and stops on incompatible host/policy; no security bypass.

## Final image scans / unresolved security

All five exact image identities scanned with **Trivy 0.77.0**, scanner image `aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36`, no suppression (`--ignorefile /dev/null`), vulnerability and secret scanners, package inventory and CycloneDX conversion. Each scan consumes an identity-verified local TAR in a network:none scanner. Only public vulnerability DB retrieval used network access; no Docker socket, credentials or production providers were mounted.

DB UpdatedAt: `2026-12-21T07:15:08.720594291Z`; NextUpdate: `2026-12-22T07:15:08.720594151Z`; DB SHA256 `09ee92f34a570500e0794c0854c13ef3ae3619c5feca7509da8b32d29f89848f`. It was current at these scans. Refresh/reassess if expired before subsequent release approval. Initial DB retrieval failed because a 256 MiB temporary filesystem filled; retry used a bounded 2 GiB tmpfs/3 GiB scanner memory and succeeded, without changing application limits/images.

| Image | Critical | High | Medium | Low | Unknown | Secret findings |
|---|---:|---:|---:|---:|---:|---:|
| api | 1 | 9 | 110 | 97 | 10 | 0 |
| web | 1 | 9 | 104 | 89 | 10 | 0 |
| migrator | 1 | 9 | 110 | 97 | 10 | 0 |
| bootstrap | 1 | 9 | 110 | 97 | 10 | 0 |
| render-smoke | 1 | 9 | 110 | 97 | 10 | 0 |

Unique HIGH/CRITICAL advisory IDs: `CVE-2023-45853`, `CVE-2025-69720`, `CVE-2026-16742`, `CVE-2026-41992`, `CVE-2026-54369`, `CVE-2026-91094`, `CVE-2026-9538`. Scanner package records are not deduplicated advisory counts.

| CVE | Installed package/version | Fixed version reported for installed stream |
|---|---|---|
| CVE-2026-91094 | `dpkg 1.21.23` | Not supplied by this scan |
| CVE-2026-41992 | `gzip 1.12-1` | Not supplied by this scan |
| CVE-2026-54369 | `libacl1 2.3.1-3` | Not supplied by this scan |
| CVE-2026-16742 | `libsystemd0 252.39-1~deb12u2` | Not supplied by this scan |
| CVE-2025-69720 | `libtinfo6 6.4-4` | Not supplied by this scan |
| CVE-2026-16742 | `libudev1 252.39-1~deb12u2` | Not supplied by this scan |
| CVE-2025-69720 | `ncurses-base 6.4-4` | Not supplied by this scan |
| CVE-2025-69720 | `ncurses-bin 6.4-4` | Not supplied by this scan |
| CVE-2026-9538 | `perl-base 5.36.0-7+deb12u4` | Not supplied by this scan |
| CVE-2023-45853 | `zlib1g 1:1.2.13.dfsg-1+deb12u1` | Not supplied by this scan |

No scanner finding has been suppressed or automatically accepted. The complete inherited vendor/component/function/input-path/mitigation assessment is `docs/observability/CVE-REACHABILITY-R3.md` (also in the ZIP). Its assessment date/scope remain explicit; the reports above are the new exact-image scan evidence. No new dependency/base-platform change was made to improve a score. Nonroot execution is containment, not proof of non-reachability. Static native dependency/SBOM completeness and malicious-PDF residual risk remain open; format validation is not antivirus/CDR.

## Production contract delta (not instructions to activate now)

No new migrations, schema, dependencies, data formats, TEST requirements or deployed TEST changes. No migrator/bootstrap/import invocation is needed for this sandbox change. Existing R4 PostgreSQL CA/identity/target, private staging, CSRF/auth, object integrity, worker claims/fencing and rendering remain intact. Existing migrated rows and pending submissions were not accessed. Preserve R4/fallback images, archives, volumes and database; rollback requires no schema downgrade.

Authoritative sandbox runtime/build/disable contract: [ALLSECURE-VPS-SANDBOX.md](ALLSECURE-VPS-SANDBOX.md). This explicit acknowledgement is the sole exception to the older ENV matrix statement that VPS sandbox is always disabled. Keep `APP_ENV=production`, `NODE_ENV=production`, exact `ARTBOARD_DEPLOYMENT_PROFILE=vps`; never set staging to bypass production checks.

Only after independent operational approval, API runtime sandbox settings are:

```dotenv
ALLSECURE_SANDBOX_ENABLED=true
ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT=sandbox-only-no-real-charges
ALLSECURE_API_ORIGIN=https://asxgw.paymentsandbox.cloud
ALLSECURE_API_USERNAME=REPLACE_WITH_EXISTING_SANDBOX_USERNAME
ALLSECURE_API_PASSWORD=REPLACE_WITH_EXISTING_SANDBOX_PASSWORD
ALLSECURE_API_KEY=REPLACE_WITH_EXISTING_SANDBOX_API_KEY
ALLSECURE_SHARED_SECRET=REPLACE_WITH_EXISTING_SANDBOX_SHARED_SECRET
ALLSECURE_CALLBACK_URL=https://artstudio360.me/payments/allsecure/webhook
PREMIUM_RECURRING_ENABLED=true
PROMOTION_WORKER_ENABLED=false
PORTFOLIO_RECOVERY_WORKER_ENABLED=false
UPLOAD_RECOVERY_WORKER_ENABLED=false
BILLING_WORKER_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE=false
```

Missing acknowledgement preserves the disabled default; invalid/padded/contradictory values or any non-pinned gateway fail closed. Keep `EMAIL_TEST_RECIPIENT` and `PAYMENT_TEST_COPY_EMAIL` absent. Do not copy TEST database/bucket values. Shared checkout/Premium/signed callback/status/card-removal gate is enabled, but no scheduler or rapid 30-minute first-renewal behavior is introduced. Manual billing CLI requires separate explicit worker flag/approval and processes due subscriptions only. No workers/email/payment are activated by package verification.

Web build already contains `NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY` from the existing key; Compose build input is `PUBLIC_ALLSECURE_INTEGRATION_KEY`. `PUBLIC_SITE_ORIGIN` and `PUBLIC_API_ORIGIN` were both `https://artstudio360.me`. Runtime Web requires `SITE_BASE_URL=https://artstudio360.me`, canonical profile and `INTERNAL_API_BASE_URL=http://api:4000`. API and Web both need this reviewed candidate in any later rollout; changing the old Web ENV/restarting alone cannot fix its empty bundle key. ENV-file changes require container recreation, not just restart.

Public application origin is `https://artstudio360.me`; public media `https://media.artstudio360.me`; R2 buckets remain `artboard-prod-public` and `artboard-prod-private`. Runtime variable names remain `R2_BUCKET_NAME`, `R2_PRIVATE_PDF_BUCKET_NAME`, `R2_PUBLIC_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. PostgreSQL remains raw `DATABASE_URL=postgresql://artboard_app:REPLACE_PASSWORD@172.29.10.1:5432/artboard`, `VPS_DATABASE_HOST=172.29.10.1`, `PG_TLS_CA_FILE=/run/artboard-certs/postgresql-ca.crt` from read-only `/etc/artboard/application/tls/postgresql-ca.crt`; verified CA/server identity/target checks are unchanged. No real secret appears here.

Resend contract is unchanged: `RESEND_API_KEY` (secret), `RESEND_FROM_EMAIL`, `RESEND_NOTIFICATIONS_FROM_EMAIL=ArtBoard <notifications@artstudio360.me>`, `RESEND_PAYMENTS_FROM_EMAIL=ArtBoard <payments@artstudio360.me>`, `RESEND_ACCOUNTS_FROM_EMAIL=ArtBoard <accounts@artstudio360.me>`, `ADMIN_NOTIFICATION_EMAIL=REPLACE_WITH_APPROVED_COMMA_SEPARATED_RECIPIENTS`. Recipient validation remains fail closed with no hardcoded fallback. These are documentation values, not permission to send email or change deployed configuration.

Keep Nginx maintenance503 and existing R4 canonical HTTPS Origin/BFF routing. User checkout/return is `/pretplata/placanje`; signed POST `/payments/allsecure/webhook` must reach API without body/path rewrite or dependence on a maintenance-bypass cookie. DevOps must separately verify callback reachability, AllSecure authorization of the existing public key for artstudio360.me and any CSP Payment.js/frame allowlist. This package does not alter Nginx/CSP. Existing direct upload/generator routes, limits, authorization and deadlines stay as in the included R4/production contracts.

Live is a separate change: confirm live gateway/Payment.js/public key and reconcile sandbox registrations/orders/entitlements before activation. A credentials-only switch is not currently supported/safe; sandbox registrations cannot be used for live recurring debits. Public-key rotation requires Web rebuild. Rollback must settle/reconcile in-flight transactions before disabling callbacks/status; after that remove the acknowledgement entirely and set sandbox/recurring/billing false, then restore preserved reviewed R4 images/configuration without data deletion. Do not execute rollback or activate anything under this packaging task.

## Native acceptance and release decision

Use [ALLSECURE-SANDBOX-NATIVE-ACCEPTANCE.md](ALLSECURE-SANDBOX-NATIVE-ACCEPTANCE.md), which contains full Windows transfer, Debian verification/execution and cleanup steps plus reviewed exact script/companion sources. It is bound to this archive, five IDs, source fingerprint, key digest and manifest. **Never substitute these IDs into the old R4 script.**

Native probes run nonroot, read-only, cap_drop ALL, NNP, default seccomp and enforced docker-default AppArmor. No production network/ports/socket/ENV/DB/R2/email/payment; private-file mocks use a new isolated internal Docker network only. Temp/cgroup limits are explicit; only task-labelled recorded containers/network are removed. Evidence directory stays0700; only its non-sensitive images.json is0644 for the nonroot inspection mount. No images/archives are removed.

STOP after native results for review. Remaining gates: actual native Debian acceptance; known64/65 discrepancy disposition; explicit security-owner dispositions/current CVE and native SBOM coverage; real ingress/callback/key/CSP/provider acceptance; separately approved rollout and any worker/email/payment activation. Preparing this package is not deployment or public-launch approval.
