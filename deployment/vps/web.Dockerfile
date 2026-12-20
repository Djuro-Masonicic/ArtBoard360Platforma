# syntax=docker/dockerfile:1
FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
FROM base AS dependencies
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/portfolio-document-plan/package.json ./packages/portfolio-document-plan/package.json
COPY packages/qr-card-renderer/package.json ./packages/qr-card-renderer/package.json
COPY packages/promotion-renderer/package.json ./packages/promotion-renderer/package.json
RUN npm ci --no-audit --no-fund
FROM dependencies AS build
COPY apps/web ./apps/web
COPY apps/api/src ./apps/api/src
COPY packages ./packages
COPY deployment/vps ./deployment/vps
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY=""
ARG SITE_BASE_URL
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL} NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY=${NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY} SITE_BASE_URL=${SITE_BASE_URL}
RUN node deployment/vps/validate-web-build.cjs && node deployment/vps/test/build-with-mock.cjs && rm -rf apps/web/.next/cache
FROM dependencies AS production-dependencies
COPY deployment/vps/prune-runtime.cjs ./deployment/vps/prune-runtime.cjs
RUN npm prune --omit=dev --omit=peer --ignore-scripts --no-audit --no-fund && node deployment/vps/prune-runtime.cjs web
FROM base AS web
# No package manager or global build tooling in the final runtime.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/pnpm /usr/local/bin/pnpx /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production HOME=/tmp/artboard-web
RUN groupadd --gid 986 artboard-web && useradd --uid 997 --gid 986 --no-create-home artboard-web && mkdir -p /app/apps/web/.next/cache && chown -R 997:986 /app/apps/web/.next/cache
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=production-dependencies /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=production-dependencies /app/apps/web/package.json ./apps/web/package.json
COPY --from=build /app/apps/web/.next ./apps/web/.next
COPY --from=build /app/apps/web/public ./apps/web/public
COPY --from=build /app/deployment/vps/runtime-next.config.cjs ./apps/web/next.config.js
COPY --from=build /app/packages ./packages
COPY --from=build /app/deployment/vps/healthcheck.cjs ./deployment/vps/healthcheck.cjs
USER 997:986
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=4s --start-period=40s --retries=3 CMD ["node", "deployment/vps/healthcheck.cjs", "http://127.0.0.1:3000/health/ready"]
CMD ["node", "node_modules/next/dist/bin/next", "start", "apps/web", "--hostname", "0.0.0.0", "--port", "3000"]

# Build-context verification only; never deployed or run.
FROM scratch AS context-audit
COPY . /context/
