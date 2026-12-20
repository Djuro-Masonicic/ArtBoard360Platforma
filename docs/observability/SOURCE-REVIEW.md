# Final reviewed candidate source inventory

Frozen baseline: `e37fa9c2ed434714bccc0376fd6da44ab000dd59`.
Earlier observability checkpoint: `8656e8676b47658fcc0d67c0a8b996db4fa44136`.
Cumulative candidate: **133 changed paths**, including one intentional deletion
of the legacy raw request-logging interceptor. It is replaced by bounded,
allowlisted request-context diagnostics. All other paths are source, tests,
additive SQL, placeholder configuration, or operator documentation.

The final source is split into local analytics, database-role, and activation/mail
security commits. Read exact hashes from `git log` at handoff; embedding this file's
own commit hash would be circular. `git diff --name-only <frozen> HEAD` is the
canonical cumulative inventory after the commits.

No dependency/lockfile, Railway or Vercel configuration change. No renderer-package
change, quality/resolution/artwork-limit change or payment settlement change.
Production compose/tool/example changes are intentional separate-role contracts;
all workers/new flags remain OFF initially. Five additive migrations are included:
application errors/audit, privacy analytics, cohort indexes, fixed mail diagnostics,
and artist sessionVersion. No shared or production migration was performed.

No real ENV, keys, credentials, provider bodies, DB dumps, image archives, generated
clients/dist/build caches, screenshots, or raw test evidence is included in Git.
Synthetic fixture passwords/tokens and placeholder sender addresses in tests are
nonproduction data. Path/content pattern checks supplement source inspection;
this is not a certified secret or current vulnerability scan.

Candidate fingerprint selection intentionally adds API tests and deployment
SQL/YAML/example contracts. Frozen fingerprint implementation and receipt stay
unchanged. A NEW candidate build receipt is mandatory; no image build is authorized
by this source checkpoint. Full native/provider/browser/long-load gates remain
explicit in RELEASE-READINESS.md and SECURITY-ACCEPTANCE.md.

## Exact cumulative changed paths

- `apps/api/prisma/migrations/20261220180000_add_application_errors_and_audit_logs/migration.sql`
- `apps/api/prisma/migrations/20261220190000_add_privacy_analytics/migration.sql`
- `apps/api/prisma/migrations/20261220200000_index_analytics_cohorts/migration.sql`
- `apps/api/prisma/migrations/20261220210000_email_diagnostics_allowlist/migration.sql`
- `apps/api/prisma/migrations/20261220220000_artist_session_version/migration.sql`
- `apps/api/prisma/schema.prisma`
- `apps/api/scripts/bootstrap-admin.ts`
- `apps/api/src/analytics/analytics.controller.ts`
- `apps/api/src/analytics/analytics.module.ts`
- `apps/api/src/analytics/capture.ts`
- `apps/api/src/analytics/config.ts`
- `apps/api/src/analytics/database.ts`
- `apps/api/src/analytics/ingress.ts`
- `apps/api/src/analytics/lifecycle.ts`
- `apps/api/src/analytics/queries.ts`
- `apps/api/src/analytics/queue.ts`
- `apps/api/src/app.module.ts`
- `apps/api/src/common/filters/http-exception.filter.ts`
- `apps/api/src/common/interceptors/request-logging.interceptor.ts`
- `apps/api/src/common/managed-worker.ts`
- `apps/api/src/config/database-connection.ts`
- `apps/api/src/config/database-role.ts`
- `apps/api/src/mail/resend-mail.service.ts`
- `apps/api/src/main.ts`
- `apps/api/src/modules/artist-collections/collections-prisma.service.ts`
- `apps/api/src/modules/artist-submissions/artist-submissions.service.ts`
- `apps/api/src/modules/artist-submissions/submission-revisions.service.ts`
- `apps/api/src/modules/artworks/artworks.service.ts`
- `apps/api/src/modules/auth/admin-auth.guard.ts`
- `apps/api/src/modules/auth/artist-activation.ts`
- `apps/api/src/modules/auth/artist-auth.guard.ts`
- `apps/api/src/modules/auth/auth-crypto.ts`
- `apps/api/src/modules/auth/auth.controller.ts`
- `apps/api/src/modules/auth/auth.dto.ts`
- `apps/api/src/modules/auth/auth.service.ts`
- `apps/api/src/modules/opportunities/opportunities.service.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-pdf.generator.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-projects.service.ts`
- `apps/api/src/modules/promotions/promotions.service.ts`
- `apps/api/src/modules/qr-cards/qr-cards.service.ts`
- `apps/api/src/observability/application-logs.controller.ts`
- `apps/api/src/observability/config.ts`
- `apps/api/src/observability/database.ts`
- `apps/api/src/observability/error-buffer.ts`
- `apps/api/src/observability/event-catalog.ts`
- `apps/api/src/observability/http.ts`
- `apps/api/src/observability/lifecycle.ts`
- `apps/api/src/observability/log-query.ts`
- `apps/api/src/observability/observability.module.ts`
- `apps/api/src/observability/request-context.ts`
- `apps/api/src/observability/telemetry.ts`
- `apps/api/src/prisma/prisma.service.ts`
- `apps/api/src/storage/r2-storage.service.ts`
- `apps/api/test/activation-security.test.cjs`
- `apps/api/test/admin-functions.api.test.cjs`
- `apps/api/test/analytics.http.test.cjs`
- `apps/api/test/analytics.test.cjs`
- `apps/api/test/analytics.web.test.cjs`
- `apps/api/test/mail-privacy.test.cjs`
- `apps/api/test/observability.benchmark.cjs`
- `apps/api/test/observability.postgres.cjs`
- `apps/api/test/observability.rendering.cjs`
- `apps/api/test/observability.test.cjs`
- `apps/api/test/observability.visual.cjs`
- `apps/api/test/observability.web.test.cjs`
- `apps/api/test/payment-mail-routing.test.cjs`
- `apps/api/test/security-acceptance.cjs`
- `apps/api/test/security-fixture.sh`
- `apps/api/test/security-native.cjs`
- `apps/web/actions/admin-auth.ts`
- `apps/web/app/admin/analytics/features/page.tsx`
- `apps/web/app/admin/analytics/users/page.tsx`
- `apps/web/app/admin/analytics/visitors/page.tsx`
- `apps/web/app/admin/application-logs/loading.tsx`
- `apps/web/app/admin/application-logs/page.module.css`
- `apps/web/app/admin/application-logs/page.tsx`
- `apps/web/app/api/analytics/page/route.ts`
- `apps/web/app/api/artist/change-password/route.ts`
- `apps/web/app/api/artist/promotions/[[...path]]/route.ts`
- `apps/web/app/api/artist/qr-cards/[[...path]]/route.ts`
- `apps/web/app/api/auth/artist/resend-activation/route.ts`
- `apps/web/app/artist/activate/page.tsx`
- `apps/web/app/artist/change-password/page.tsx`
- `apps/web/app/artist/login/actions.ts`
- `apps/web/app/artist/request-activation/page.tsx`
- `apps/web/app/artist/setup-password/actions.ts`
- `apps/web/app/layout.tsx`
- `apps/web/components/admin-analytics.tsx`
- `apps/web/components/admin-workspace.tsx`
- `apps/web/components/analytics-tracker.tsx`
- `apps/web/components/artist-activation.tsx`
- `apps/web/components/artist-artwork-gallery.tsx`
- `apps/web/components/artist-setup-password-form.tsx`
- `apps/web/components/legacy-password-change.tsx`
- `apps/web/components/request-artist-activation.tsx`
- `apps/web/lib/analytics.ts`
- `apps/web/lib/artist-session.ts`
- `apps/web/lib/observability.ts`
- `apps/web/services/analytics.ts`
- `apps/web/services/api.ts`
- `apps/web/services/application-logs.ts`
- `deployment/vps/ENVIRONMENT.md`
- `deployment/vps/PRODUCTION-OPERATOR.md`
- `deployment/vps/bootstrap.env.example`
- `deployment/vps/compose.production.yml`
- `deployment/vps/compose.smoke.yml`
- `deployment/vps/grants.sql`
- `deployment/vps/migrate.cjs`
- `deployment/vps/migration-url.cjs`
- `deployment/vps/migrator.env.example`
- `deployment/vps/roles.sql`
- `deployment/vps/test/bootstrap.env.example`
- `deployment/vps/test/database.cjs`
- `deployment/vps/test/init.sql`
- `deployment/vps/test/migrator.env.example`
- `deployment/vps/test/run-linux.cjs`
- `deployment/vps/test/source-fingerprint.cjs`
- `deployment/vps/test/tls-postgres.sh`
- `deployment/vps/test/unit.cjs`
- `docs/observability/ANALYTICS.md`
- `docs/observability/AUDIT.md`
- `docs/observability/EMAIL-SECURITY.md`
- `docs/observability/ENVIRONMENT.md`
- `docs/observability/FROZEN-CVE-REACHABILITY.md`
- `docs/observability/HARDENING.md`
- `docs/observability/IMPLEMENTATION.md`
- `docs/observability/MVP-DESIGN.md`
- `docs/observability/PERFORMANCE.md`
- `docs/observability/RELEASE-READINESS.md`
- `docs/observability/ROLE-SEPARATION.md`
- `docs/observability/SECURITY-ACCEPTANCE.md`
- `docs/observability/SOURCE-REVIEW.md`
- `docs/observability/UPLOAD-REVIEW.md`
