'use strict';
// Real HTTP controllers and PDF preflight; synthetic in-memory persistence only.
// No dotenv, database connection, gateway, email or object-storage operations.
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
for (const key of Object.keys(process.env)) {
  if (/^(ARTBOARD_DEPLOYMENT_PROFILE|ALLSECURE_|PREMIUM_|BILLING_|ADMIN_SEED_|EMAIL_TEST_|PAYMENT_TEST_)/.test(key)) delete process.env[key];
}
Object.assign(process.env, {
  NODE_ENV: 'test', APP_ENV: 'test', DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:1/unused',
  R2_ACCOUNT_ID: 'unused', R2_ACCESS_KEY_ID: 'unused', R2_SECRET_ACCESS_KEY: 'unused',
  R2_BUCKET_NAME: 'unused', R2_PUBLIC_URL: 'https://storage.invalid', ADMIN_AUTH_SECRET: 'fixture-only',
  PROMOTION_WORKER_ENABLED: 'false', PORTFOLIO_RECOVERY_WORKER_ENABLED: 'false',
});
const compiled = process.env.ARTBOARD_COMPILED_TEST === 'true';
if (!compiled) require('ts-node').register({ project: path.join(__dirname, '../tsconfig.json'), transpileOnly: true });
require('reflect-metadata');
const base = compiled ? '/app/apps/api/dist/src/' : '../src/';
const { Module, ValidationPipe, UnauthorizedException } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { env } = require(base + 'config/env');
const { PortfolioCommerceService } = require(base + 'modules/portfolio-projects/portfolio-commerce.service');
const { PortfolioGuestService } = require(base + 'modules/portfolio-projects/portfolio-guest.service');
const { PortfolioCommerceController, GuestProcessingGuard } = require(base + 'modules/portfolio-projects/portfolio-commerce.controller');
const { ArtistAuthGuard } = require(base + 'modules/auth/artist-auth.guard');
const { AuthService } = require(base + 'modules/auth/auth.service');
const snapshot = { artistName: 'Synthetic Artist', email: 'fixture@example.invalid', biography: 'Synthetic biography', artworks: [], collections: [] };
const owner = randomUUID(), projectId = randomUUID(), rows = new Map(), grants = [];
const db = {
  $queryRaw: async () => [],
  portfolioPurchase: {
    findUnique: async ({ where }) => rows.get(where.id) ?? null,
    create: async ({ data }) => { const row = { ...data, artistAccountId: data.artistAccountId ?? null, portfolioId: data.portfolioId ?? null, status: 'PENDING', currency: 'EUR' }; rows.set(row.id, row); return row; },
  },
  portfolioDeliveryGrant: {
    create: async ({ data }) => { grants.push(data); return data; },
    findFirst: async ({ where, include }) => { const row = grants.find(g => g.purchaseId === where.purchaseId && g.tokenHash === where.tokenHash); return row ? { ...row, ...(include ? { purchase: rows.get(row.purchaseId) } : {}) } : null; },
  },
  portfolioProject: { findFirst: async ({ where }) => where.id === projectId && where.artistAccountId === owner ? { ...snapshot, id: projectId, artistAccountId: owner } : null },
  portfolioExportUsage: { findUnique: async () => null },
  allSecureLog: { findFirst: async () => null },
};
db.$transaction = work => work(db);
const commerce = new PortfolioCommerceService(db, { validateUpload(size, mime) { assert(size > 0); assert.equal(mime, 'application/pdf'); } });
// Only allowance lookup is stubbed; owner snapshotting and purchase creation run unchanged.
commerce.entitlement = async () => ({ remaining: 0, reserved: 0 });
let app, origin, requests = 0;
const originalFetch = global.fetch;
before(async () => {
  class Isolated {}
  Module({ controllers: [PortfolioCommerceController], providers: [
    { provide: PortfolioCommerceService, useValue: commerce },
    { provide: PortfolioGuestService, useValue: { snapshot: async raw => JSON.parse(raw) } },
    { provide: AuthService, useValue: { getAuthenticatedArtistUser: async token => { if (token !== 'fixture-owner') throw new UnauthorizedException(); return { id: owner }; } } },
    ArtistAuthGuard, GuestProcessingGuard,
  ] })(Isolated);
  app = await NestFactory.create(Isolated, { logger: false, abortOnError: false });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.listen(0, '127.0.0.1'); origin = await app.getUrl();
  global.fetch = (input, init) => { assert.equal(new URL(String(input)).origin, origin, 'Provider/external network forbidden'); requests++; return originalFetch(input, init); };
});
after(async () => { global.fetch = originalFetch; await app?.close(); });
const prefix = 'Sadržaj narudžbine je sačuvan. ';
for (const [mode, live, sandbox, enabled, expected] of [
  ['LIVE', true, false, true, 'Plaćanje karticom je dostupno.'],
  ['sandbox', false, true, true, 'Dostupno je testno plaćanje; stvarni novac se ne naplaćuje.'],
  ['paused LIVE', true, false, false, 'Nova plaćanja trenutno nijesu dostupna.'],
  ['paused sandbox', false, true, false, 'Nova plaćanja trenutno nijesu dostupna.'],
  ['unconfigured', false, false, true, 'Nova plaćanja trenutno nijesu dostupna.'],
]) test(`${mode}: guest/owner creation, replay and status report the effective mode without charging`, async () => {
  env.appEnv = live ? 'production' : 'test'; env.allsecureLiveEnabled = live; env.allsecureSandboxEnabled = sandbox;
  env.allsecurePaymentsEnabled = enabled; env.runtimePolicy = { ...env.runtimePolicy, vps: live, allsecureLiveEnabled: live };
  app.get(GuestProcessingGuard).buckets.clear();
  for (const owned of [false, true]) {
    const key = randomUUID(), secret = 'a'.repeat(64), before = rows.size;
    const send = () => {
      if (owned) return fetch(`${origin}/portfolio-commerce/projects/${projectId}/purchase`, { method: 'POST', headers: { Authorization: 'Bearer fixture-owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ operationKey: key, deliverySecret: secret }) });
      const body = new FormData(); body.set('document', JSON.stringify(snapshot)); body.set('operationKey', key); body.set('deliverySecret', secret);
      return fetch(`${origin}/portfolio-commerce/guest/purchase`, { method: 'POST', body });
    };
    for (let n = 0; n < 2; n++) {
      const response = await send(); assert.equal(response.status, 201); const result = await response.json();
      assert.equal(result.message, prefix + expected); assert.equal(result.checkoutAvailable, enabled && (live || sandbox));
      assert.equal(result.status, 'PENDING'); assert.equal(result.amountCents, 490); assert.equal(result.allsecureStarted, false);
      assert.equal(rows.size, before + 1); assert.equal(rows.get(key).provider, 'allsecure-pending');
    }
    const status = await fetch(`${origin}/portfolio-commerce/purchases/${key}`, { headers: { 'X-Portfolio-Delivery': secret } });
    assert.equal(status.status, 200); assert.equal((await status.json()).message, prefix + expected);
    // A paused response must never claim that an earlier paid order was not charged.
    if (!enabled) { rows.get(key).status = 'PAID'; assert(!commerce.purchaseStatus(rows.get(key)).message.includes('ništa nije naplaćeno')); }
  }
  assert(requests > 0);
});
