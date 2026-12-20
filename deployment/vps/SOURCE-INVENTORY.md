# Reviewed source inventory

Cumulative comparison against application baseline `9b6c2663d8f51fb49a905fa3ddedb7cdd37999be`.
This is a reviewed source inventory, not generated runtime evidence. A = added, M = modified.

**120 paths** including this inventory. Final commit file count relative to the native checkpoint is separately reported by Git.
The initial native-only checkpoint contains 44 paths; older approved Phase 1 files are preserved.

Real ENV files, certificates/keys, SQL dumps, image archives, build outputs and raw results are excluded.
The sandbox-review JSONs are historical curated provenance/proposal records already reviewed in Phase 1, not production credentials or a policy applied by this release.
Fonts and deterministic glyph metrics are required source assets, not generated acceptance results.

| Change | Path | Classification |
|---|---|---|
| M | `apps/api/Dockerfile` | Build/runtime configuration or dependency lock |
| M | `apps/api/package.json` | Build/runtime configuration or dependency lock |
| M | `apps/api/prisma.config.ts` | API source/CLI or native rendering integration |
| A | `apps/api/scripts/bootstrap-admin.ts` | API source/CLI or native rendering integration |
| M | `apps/api/scripts/capacity/linux.Dockerfile` | Build/runtime configuration or dependency lock |
| M | `apps/api/scripts/check-export-readiness.ts` | API source/CLI or native rendering integration |
| M | `apps/api/scripts/import-artists.ts` | API source/CLI or native rendering integration |
| M | `apps/api/scripts/import-faqs.ts` | API source/CLI or native rendering integration |
| M | `apps/api/scripts/import-testimonials.ts` | API source/CLI or native rendering integration |
| A | `apps/api/scripts/prepare-promotion-native-fonts.cjs` | API source/CLI or native rendering integration |
| M | `apps/api/scripts/seed-demo-opportunities.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/app.module.ts` | API source/CLI or native rendering integration |
| A | `apps/api/src/common/managed-worker.ts` | API source/CLI or native rendering integration |
| A | `apps/api/src/config/database-connection.ts` | API source/CLI or native rendering integration |
| A | `apps/api/src/config/deployment-profile.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/config/env.ts` | API source/CLI or native rendering integration |
| A | `apps/api/src/config/runtime-policy.ts` | API source/CLI or native rendering integration |
| A | `apps/api/src/health/health.module.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/main.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/modules/artist-collections/collections-prisma.service.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/modules/auth/auth.service.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/modules/portfolio-projects/portfolio-commerce.service.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/modules/promotions/promotion-svg.generator.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/modules/promotions/promotion.generator.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/modules/promotions/promotions.service.ts` | API source/CLI or native rendering integration |
| M | `apps/api/src/prisma/prisma.service.ts` | API source/CLI or native rendering integration |
| M | `apps/api/test/portfolio-collection-continuation.test.cjs` | Offline test/archived investigation source |
| A | `apps/api/test/promotion-native-only.test.cjs` | Offline test/archived investigation source |
| M | `apps/api/test/promotion-renderer.test.cjs` | Offline test/archived investigation source |
| M | `apps/api/test/promotion-svg-claims.postgres.cjs` | Offline test/archived investigation source |
| M | `apps/api/test/promotion-svg-feedback.test.cjs` | Offline test/archived investigation source |
| M | `apps/api/test/promotion-svg.test.cjs` | Offline test/archived investigation source |
| A | `apps/web/app/health/live/route.ts` | Web/shared renderer source |
| A | `apps/web/app/health/ready/route.ts` | Web/shared renderer source |
| M | `apps/web/components/promotion-editor.css` | Web/shared renderer source |
| M | `apps/web/components/promotion-editor.tsx` | Web/shared renderer source |
| M | `apps/web/lib/promotions.ts` | Web/shared renderer source |
| M | `apps/web/next.config.ts` | Web/shared renderer source |
| A | `apps/web/public/generator-fonts/DejaVu-LICENSE.txt` | Reviewed documentation/license |
| A | `apps/web/public/generator-fonts/DejaVuSans-Bold.ttf` | Licensed source font asset |
| A | `apps/web/public/generator-fonts/DejaVuSans.ttf` | Licensed source font asset |
| A | `apps/web/test/promotion-native-visual.browser.cjs` | Offline test/archived investigation source |
| M | `apps/web/test/promotion-svg-editor.browser.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/.gitignore` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/api.Dockerfile` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/api.Dockerfile.dockerignore` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/api.env.example` | Placeholder-only configuration |
| A | `deployment/vps/bootstrap.env.example` | Placeholder-only configuration |
| A | `deployment/vps/CHROMIUM-SANDBOX.md` | Reviewed documentation/license |
| A | `deployment/vps/compose.env.example` | Placeholder-only configuration |
| A | `deployment/vps/compose.production.yml` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/compose.smoke.yml` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/ENVIRONMENT.md` | Reviewed documentation/license |
| A | `deployment/vps/FINAL-REVIEW.md` | Reviewed documentation/license |
| A | `deployment/vps/GENERATOR-INTEGRATION.md` | Reviewed documentation/license |
| A | `deployment/vps/GENERATOR-NATIVE-ONLY.md` | Reviewed documentation/license |
| A | `deployment/vps/healthcheck.cjs` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/IMAGE-LOCK.json` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/IMPLEMENTATION-REPORT.md` | Reviewed documentation/license |
| A | `deployment/vps/INTEGRATION-REVIEW.md` | Reviewed documentation/license |
| A | `deployment/vps/migrate.cjs` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/migration-url.cjs` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/migrator.env.example` | Placeholder-only configuration |
| A | `deployment/vps/NATIVE-GENERATOR-ACCEPTANCE.md` | Reviewed documentation/license |
| A | `deployment/vps/NATIVE-SANDBOX-REVIEW.md` | Reviewed documentation/license |
| A | `deployment/vps/POSTGRES-TLS-HANDOFF.md` | Reviewed documentation/license |
| A | `deployment/vps/prisma.config.ts` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/PRODUCTION-OPERATOR.md` | Reviewed documentation/license |
| A | `deployment/vps/prune-runtime.cjs` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/README.md` | Reviewed documentation/license |
| A | `deployment/vps/RELEASE-ACCEPTANCE.md` | Reviewed documentation/license |
| A | `deployment/vps/sandbox-review/namespace-candidate.rules.json` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/native-evidence.json` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/ns-probe.c` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/prepare-profile.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/probe.Dockerfile` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/probe.Dockerfile.dockerignore` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/profile.test.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/provenance.docker-29.10.2.json` | Offline test/archived investigation source |
| A | `deployment/vps/sandbox-review/provenance.pending.json` | Offline test/archived investigation source |
| A | `deployment/vps/SECURITY-REVIEW.md` | Reviewed documentation/license |
| A | `deployment/vps/SOURCE-INVENTORY.md` | Reviewed documentation/license |
| A | `deployment/vps/test/api.env.example` | Offline test/archived investigation source |
| A | `deployment/vps/test/bootstrap.env.example` | Offline test/archived investigation source |
| A | `deployment/vps/test/browser-free.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/build-with-mock.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/compose.env.example` | Offline test/archived investigation source |
| A | `deployment/vps/test/context-audit.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/database.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/init.sql` | Offline test/archived investigation source |
| A | `deployment/vps/test/inspect-images.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/migrator.env.example` | Offline test/archived investigation source |
| A | `deployment/vps/test/native-promotions.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/profile-database-probe.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/rendering.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/run-linux.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/run-native-integration.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/run-sandbox-smoke.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/sandbox-smoke.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/signal-fixture.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/source-fingerprint.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/tls-postgres.Dockerfile` | Offline test/archived investigation source |
| A | `deployment/vps/test/tls-postgres.sh` | Offline test/archived investigation source |
| A | `deployment/vps/test/unit.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/verify-local.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/test/visual-promotions.cjs` | Offline test/archived investigation source |
| A | `deployment/vps/validate-web-build.cjs` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/web.Dockerfile` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/web.Dockerfile.dockerignore` | Build/runtime configuration or dependency lock |
| A | `deployment/vps/web.env.example` | Placeholder-only configuration |
| M | `package-lock.json` | Build/runtime configuration or dependency lock |
| M | `package.json` | Build/runtime configuration or dependency lock |
| M | `packages/promotion-renderer/index.cjs` | Web/shared renderer source |
| M | `packages/promotion-renderer/index.d.ts` | Web/shared renderer source |
| A | `packages/promotion-renderer/native-text.cjs` | Web/shared renderer source |
| M | `packages/promotion-renderer/svg-classic.cjs` | Web/shared renderer source |
| A | `packages/promotion-renderer/svg-fallback-metrics.json` | Deterministic source glyph metrics |
| M | `packages/promotion-renderer/svg-layout.cjs` | Web/shared renderer source |
| M | `packages/promotion-renderer/svg-support.cjs` | Web/shared renderer source |
| M | `scripts/test/export-all-artist-qr-cards.test.cjs` | Offline test/archived investigation source |
