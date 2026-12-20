# syntax=docker/dockerfile:1
# Official multi-arch index verified from registry-1.docker.io; build linux/amd64.
FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*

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
COPY apps/web/public/generator-fonts ./apps/web/public/generator-fonts
COPY packages ./packages
COPY deployment/vps ./deployment/vps
RUN npm run prisma:generate --workspace @artboard/api && npm run build --workspace @artboard/api

FROM dependencies AS production-dependencies
COPY deployment/vps/prune-runtime.cjs ./deployment/vps/prune-runtime.cjs
RUN npm prune --omit=dev --omit=peer --ignore-scripts --no-audit --no-fund && node deployment/vps/prune-runtime.cjs api

FROM base AS api
# No package manager or global build tooling in the final runtime.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/pnpm /usr/local/bin/pnpx /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production HOME=/tmp/artboard-api
RUN groupadd --gid 987 artboard-api && useradd --uid 999 --gid 987 --no-create-home artboard-api && mkdir -p /var/lib/artboard/api && chown 999:987 /var/lib/artboard/api && chmod 0700 /var/lib/artboard/api
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=production-dependencies /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/assets ./apps/api/assets
COPY --from=build /app/apps/web/app/fonts ./apps/web/app/fonts
COPY --from=build /app/apps/web/public/artboard-logo ./apps/web/public/artboard-logo
COPY --from=build /app/apps/web/public/generator-fonts ./apps/web/public/generator-fonts
COPY --from=build /app/packages ./packages
COPY --from=build /app/deployment/vps/healthcheck.cjs ./deployment/vps/healthcheck.cjs
USER 999:987
EXPOSE 4000
HEALTHCHECK --interval=20s --timeout=4s --start-period=40s --retries=3 CMD ["node", "deployment/vps/healthcheck.cjs", "http://127.0.0.1:4000/health/ready"]
CMD ["node", "apps/api/dist/src/main.js"]

# One-shot migrator has an explicit API + Prisma CLI dependency closure.
FROM build AS migration-dependencies
RUN node deployment/vps/prune-runtime.cjs migrator

FROM api AS migrator
COPY --from=migration-dependencies /app/node_modules ./node_modules
COPY --from=migration-dependencies /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/prisma.config.ts ./apps/api/prisma.config.ts
COPY --from=build /app/apps/api/src/config/deployment-profile.ts ./apps/api/src/config/deployment-profile.ts
COPY --from=build /app/deployment/vps/migrate.cjs /app/deployment/vps/migration-url.cjs /app/deployment/vps/prisma.config.ts /app/deployment/vps/grants.sql /app/deployment/vps/roles.sql ./deployment/vps/
COPY --from=build /app/deployment/vps/test ./deployment/vps/test
HEALTHCHECK NONE
ENV HOME=/tmp/artboard-migrator
CMD ["node", "deployment/vps/migrate.cjs"]

# Bootstrap needs compiled application code and runtime dependencies, not Prisma CLI.
FROM api AS bootstrap
HEALTHCHECK NONE
COPY --from=build /app/deployment/vps/grants.sql /app/deployment/vps/roles.sql ./deployment/vps/
CMD ["node", "apps/api/dist/scripts/bootstrap-admin.js", "--password-stdin"]

# Disposable offline tests retain test dependencies and do not start AppModule.
FROM build AS test
CMD ["node", "deployment/vps/test/unit.cjs"]

FROM api AS render-smoke
COPY --from=build /app/deployment/vps/test ./deployment/vps/test
COPY --from=build /app/deployment/vps/migration-url.cjs /app/deployment/vps/grants.sql /app/deployment/vps/roles.sql ./deployment/vps/
COPY --from=build /app/apps/api/test/security-native.cjs ./security-native.cjs
COPY --from=build /app/node_modules/jsqr ./node_modules/jsqr
CMD ["node", "deployment/vps/test/rendering.cjs"]

# Build-context verification only; never deployed or run.
FROM scratch AS context-audit
COPY . /context/
