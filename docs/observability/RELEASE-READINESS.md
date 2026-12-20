# Final candidate handoff - development checkpoint, not production GO

20 December2026. Existing isolated worktree .data/observability-analytics,
branch feat/observability-analytics. Frozen release
`e37fa9c2ed434714bccc0376fd6da44ab000dd59` and its five application/tool/smoke images
remain an independent fallback. No production image was built, modified, retagged
or removed. No push, merge, deployment, production service/credential use or shared
TEST configuration change.

## Complete operator reports

- [HARDENING.md](HARDENING.md): operational diagnostics, privacy, immutable audit,
  bounded buffers, transactional capture and shutdown.
- [ANALYTICS.md](ANALYTICS.md): cohort definitions, independent optional flags,
  lossy visitor/Guest signals, retention and private reader controls.
- [ROLE-SEPARATION.md](ROLE-SEPARATION.md): implemented fixed runtime/migrator/
  bootstrap contracts, proposed exact SQL/HBA runbook and NOLOGIN procedure.
- [EMAIL-SECURITY.md](EMAIL-SECURITY.md): exclusive admin destinations, sanitized
  SDK boundary, implemented single-use activation/session invalidation and
  separate auth-secret/PDF delivery-signing/tracking risks.
- [ENVIRONMENT.md](ENVIRONMENT.md): complete optional runtime additions, defaults,
  secrets, activation order and intentional TEST/admin-recipient compatibility.
- [PERFORMANCE.md](PERFORMANCE.md): measurements and their explicit limits.
- [FROZEN-CVE-REACHABILITY.md](FROZEN-CVE-REACHABILITY.md): complete9-finding frozen
  advisory/source/version/reachability review; no new scan or automatic exception.
- [UPLOAD-REVIEW.md](UPLOAD-REVIEW.md): existing controls and public-launch blockers;
  no upload architecture/quality/limit change.
- [SECURITY-ACCEPTANCE.md](SECURITY-ACCEPTANCE.md): actual isolated PG18 TLS,
  AppModule/Prisma/auth/outage/signal/restore/rollback evidence and incomplete gates.
- [SOURCE-REVIEW.md](SOURCE-REVIEW.md): exact reviewed paths and migration inventory.

Existing complete deployment operator inventory is updated in
[deployment/vps/ENVIRONMENT.md](../../deployment/vps/ENVIRONMENT.md) and
[PRODUCTION-OPERATOR.md](../../deployment/vps/PRODUCTION-OPERATOR.md).
Do not apply these changes to the frozen worktree or its receipt.

## Candidate changes

1. Opt-in analytics/user/feature/visitor capture and private authenticated admin
   reports. Defaults OFF; no NEXT_PUBLIC analytics key or required TEST variable.
2. Sanitized legacy/provider logging. ADMIN_NOTIFICATION_EMAIL is the ONLY
   administrative/contact destination, validated CSV/no implicit personal inbox.
3. Canonical VPS per-tool roles: runtime artboard_app, migrator artboard_migrator,
   bootstrap artboard_bootstrap. Both runtime Prisma clients enforce restricted
   nonowner startup independent of audit flag. Explicit CA/TLS/identity/target
   checks unchanged. Proposed DBA SQL aborts unexpected inventory/ownership.
4. Approval mails a24h single-use activation link, no plaintext password.
   Recipient password selection; atomic consumption, expiry/revoke/resend/rate
   control, versioned artist sessions and server-enforced legacy password change.
   Administrator authentication, payment settlement and PDF grant signing unchanged.

Five additive migrations relative to frozen source:

- 20261220180000_add_application_errors_and_audit_logs
- 20261220190000_add_privacy_analytics
- 20261220200000_index_analytics_cohorts
- 20261220210000_email_diagnostics_allowlist
- 20261220220000_artist_session_version

No migration was applied to a shared/prod DB. New sessionVersion is required even
with optional telemetry OFF. Existing purchased snapshots/rendering packages,
resolution, fonts, fit modes, quotas, billing/provider logic and TEST worker defaults
are unchanged. Proposed production workers and all new flags remain OFF initially.

## Local source checks

API build/Web typecheck and privacy/analytics/deployment tests are recorded in
SECURITY-ACCEPTANCE.md/PERFORMANCE.md. Native Generator all variants and Portfolio
pagination regressions are retained. Full SQL chain constraints/permissions/
retention/legacy query compatibility run on disposable PG18. Read each test's
scope: real HTTP/API evidence is not full browser UI or real provider acceptance.

## Remaining release gates

1. Full browser UI/a11y/consent and longer mixed-load/compound-fault testing as
   explicitly listed in SECURITY-ACCEPTANCE.md.
2. Separately authorized production DBA catalogue/HBA/ownership review, backup/
   restore rehearsal and secret provisioning. Extension ownership drift aborts;
   do not bypass checks or restore runtime ownership as rollback convenience.
3. Upload resource/content/access-policy qualification before public launch.
4. Fresh candidate images with new source receipt and current CVE/secret/SBOM scans.
   Bundled glob applicability and native supplier completeness remain unresolved;
   no browser does not imply native parsers are invulnerable.
5. Actual native Netcup acceptance. Docker Desktop Linux evidence is not VPS proof.
6. Resend sender/domain/tracking and synthetic delivered activation/reset/grant/
   payment email verification under separate provider authorization. No real mail
   or payment operation occurred here.
7. Product/privacy approval of analytics consent, retention and metric semantics.
   Guest observations remain lossy delivery signals, not a durable payment ledger.

## Proposed next image-build and native-acceptance plan - STOP before build

1. Review final local commit/history, clean status, changed-file inventory and all
   gates. Keep maintenance503, frozen worktrees/images/receipts untouched.
2. Obtain separate image-build authorization. Do not execute run-linux.cjs now:
   without --image-release it builds images. Candidate requires NEW unique tags,
   production public build origins and full source fingerprint; never pass a frozen
   tag/receipt to certify this source.
3. Fingerprint now also covers API test source and deployment SQL/YAML/example
   contracts. Frozen selector is unchanged in the frozen worktree. Candidate
   selector changes are intentional integrity hardening; no receipt hash bypass.
4. Build new API/Web/migrator/bootstrap/smoke images only after approval, retaining
   existing nonroot/default-seccomp/NNP/read-only/cap-drop/resource constraints.
   Smoke fixture source is updated for separate tool roles. Run complete SQL,
   activation/OFF-ON/worker/privacy/analytics acceptance against ACTUAL new images,
   not just readonly source mounts. Generate independent source/build receipts.
5. Inspect build context/image filesystem and environment for secrets/dev/browser
   packages; scan EVERY new image with scanner version + current vulnerability DB
   timestamp + raw evidence + exact IDs/SBOM. Unavailable scanner/DB is a blocker.
   Do not silently suppress or claim zero HIGH/CRITICAL.
6. Rehearse synthetic host-PostgreSQL-like TLS, grants/NOLOGIN, restore and frozen
   API rollback. Run full browser/consent/accessibility and long realistic mixed
   Generator/PDF/QR/admin tests. Capture cgroup CPU/RSS/PIDs/tmpfs/shm plus HTTP and
   queue/write/WAL/drop measurements under declared budgets.
7. Prepare a NEW identity-bound transfer/native runbook from
   NATIVE-GENERATOR-ACCEPTANCE.md. Existing hardcoded IDs belong to frozen release.
   Archive outside OneDrive/worktrees, no overwrite, free-space/SHA256 checks;
   protected evidence dir and individually readable nonsecret inspection file.
8. Request native-test authorization, then run isolated actual VPS tests under the
   unchanged approved security constraints and maintenance. No production secrets,
   real providers or worker activation in that acceptance.
9. Stop for operator risk/acceptance review. Actual production migration/start/
   activation requires separate authorization. Rollback flags without dropping
   audit/business evidence. Auth rollback requires approval due to security downgrade.

Local commits are source checkpoints only, NOT production deployment approval.
