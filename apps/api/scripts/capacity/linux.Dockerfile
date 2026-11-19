FROM node:22-bookworm-slim AS node
FROM postgres:16-bookworm
COPY --from=node /usr/local/ /usr/local/
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates fonts-liberation && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/portfolio-document-plan/package.json packages/portfolio-document-plan/package.json
COPY packages/qr-card-renderer/package.json packages/qr-card-renderer/package.json
COPY packages/promotion-renderer/package.json packages/promotion-renderer/package.json
RUN npm ci --no-audit --no-fund
COPY apps/api apps/api
COPY apps/web apps/web
COPY packages packages
ENV DATABASE_URL=postgresql://capacity:capacity@127.0.0.1:55439/artboard_capacity
ENV DIRECT_URL=postgresql://capacity:capacity@127.0.0.1:55439/artboard_capacity
ENV API_BASE_URL=http://127.0.0.1:4197 INTERNAL_API_BASE_URL=http://127.0.0.1:4197 NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4197 NEXT_TELEMETRY_DISABLED=1
RUN npm run prisma:generate --workspace @artboard/api && npm run build --workspace @artboard/api
RUN node node_modules/next/dist/bin/next build apps/web --webpack
ENV NODE_ENV=production PROMOTION_CHROME_EXECUTABLE=/usr/bin/chromium ARTBOARD_CAPACITY_LINUX=1
ENTRYPOINT ["node", "apps/api/scripts/capacity/linux-container.cjs"]
