# syntax=docker/dockerfile:1
# Official multi-arch index verified from registry-1.docker.io; build linux/amd64.
FROM node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*

FROM base AS dependencies
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/portfolio-document-plan/package.json ./packages/portfolio-document-plan/package.json
COPY packages/qr-card-renderer/package.json ./packages/qr-card-renderer/package.json
COPY packages/promotion-renderer/package.json ./packages/promotion-renderer/package.json
RUN npm ci --no-audit --no-fund

FROM dependencies AS build
COPY apps/api ./apps/api
COPY apps/web/app/fonts ./apps/web/app/fonts
COPY apps/web/public/artboard-logo ./apps/web/public/artboard-logo
COPY packages ./packages
COPY deployment/vps ./deployment/vps
RUN npm run prisma:generate --workspace @artboard/api && npm run build --workspace @artboard/api

FROM dependencies AS production-dependencies
COPY deployment/vps/prune-runtime.cjs ./deployment/vps/prune-runtime.cjs
RUN npm prune --omit=dev --omit=peer --ignore-scripts --no-audit --no-fund && node deployment/vps/prune-runtime.cjs

FROM base AS browser-system
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/artboard-browsers
# Exact browser revision comes from the lockfile-pinned playwright-core.
COPY --from=dependencies /app/node_modules /tmp/browser-installer/node_modules
RUN node /tmp/browser-installer/node_modules/playwright-core/cli.js install --with-deps chromium --no-shell && rm -rf /tmp/browser-installer /var/lib/apt/lists/*

FROM browser-system AS api
ENV NODE_ENV=production PLAYWRIGHT_BROWSERS_PATH=/opt/artboard-browsers HOME=/tmp/artboard-api
RUN groupadd --gid 987 artboard-api && useradd --uid 999 --gid 987 --no-create-home artboard-api && mkdir -p /var/lib/artboard/api && chown 999:987 /var/lib/artboard/api && chmod 0700 /var/lib/artboard/api
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=production-dependencies /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/assets ./apps/api/assets
COPY --from=build /app/apps/web/app/fonts ./apps/web/app/fonts
COPY --from=build /app/apps/web/public/artboard-logo ./apps/web/public/artboard-logo
COPY --from=build /app/packages ./packages
COPY --from=build /app/deployment/vps/healthcheck.cjs ./deployment/vps/healthcheck.cjs
USER 999:987
EXPOSE 4000
HEALTHCHECK --interval=20s --timeout=4s --start-period=40s --retries=3 CMD ["node", "deployment/vps/healthcheck.cjs", "http://127.0.0.1:4000/health/ready"]
CMD ["node", "apps/api/dist/src/main.js"]

# Prisma CLI/dev tooling belongs to one-shot images, never the API startup.
FROM build AS migrator
ENV NODE_ENV=production HOME=/tmp/artboard-migrator
RUN groupadd --gid 987 artboard-api && useradd --uid 999 --gid 987 --no-create-home artboard-api
USER 999:987
CMD ["node", "deployment/vps/migrate.cjs"]

FROM migrator AS bootstrap
CMD ["node", "apps/api/dist/scripts/bootstrap-admin.js", "--password-stdin"]

# Disposable offline tests retain test dependencies and do not start AppModule.
FROM build AS test
CMD ["node", "deployment/vps/test/unit.cjs"]

FROM api AS render-smoke
COPY --from=build /app/deployment/vps/test ./deployment/vps/test
COPY --from=build /app/deployment/vps/migration-url.cjs ./deployment/vps/migration-url.cjs
COPY --from=build /app/node_modules/jsqr ./node_modules/jsqr
CMD ["node", "deployment/vps/test/rendering.cjs"]

# Build-context verification only; never deployed or run.
FROM scratch AS context-audit
COPY . /context/
