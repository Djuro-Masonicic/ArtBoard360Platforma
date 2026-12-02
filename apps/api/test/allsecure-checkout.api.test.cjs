// No .env files, real gateway calls or R2 access. Run only against a dedicated
// disposable PostgreSQL database named artboard_allsecure_test.
const assert = require('node:assert/strict');
const { before, after, beforeEach, test } = require('node:test');
const { randomUUID, randomBytes } = require('node:crypto');
const path = require('node:path');
const { Client } = require('pg');
assert(process.env.ARTBOARD_ALLSECURE_TEST_DATABASE_URL, 'Set ARTBOARD_ALLSECURE_TEST_DATABASE_URL to a disposable localhost database named artboard_allsecure_test');
const url = new URL(process.env.ARTBOARD_ALLSECURE_TEST_DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/artboard_allsecure_test');
Object.assign(process.env, {
  NODE_ENV: 'test', APP_ENV: 'test', DATABASE_URL: url.toString(), DIRECT_URL: url.toString(),
  R2_ACCOUNT_ID: 'unused', R2_ACCESS_KEY_ID: 'unused', R2_SECRET_ACCESS_KEY: 'unused',
  R2_BUCKET_NAME: 'unused', R2_PUBLIC_URL: 'https://storage.invalid', ADMIN_AUTH_SECRET: 'isolated-test-only',
  ALLSECURE_SANDBOX_ENABLED: 'true', ALLSECURE_API_ORIGIN: 'https://asxgw.paymentsandbox.cloud',
  ALLSECURE_API_USERNAME: 'test-user', ALLSECURE_API_PASSWORD: 'test-password',
  ALLSECURE_API_KEY: 'test-key', ALLSECURE_SHARED_SECRET: 'test-signature-secret',
  ALLSECURE_CALLBACK_URL: 'https://callback.example.invalid/payments/allsecure/webhook',
  SITE_BASE_URL: 'http://localhost:3000', MOCK_PAYMENTS_ENABLED: 'true',
  RESEND_API_KEY: 'synthetic-resend-key', RESEND_FROM_EMAIL: 'ArtBoard <noreply@example.invalid>', EMAIL_TEST_RECIPIENT: '',
});
require('ts-node').register({ project: path.join(__dirname, '../tsconfig.json'), transpileOnly: true });
require('reflect-metadata');
const { Module, ValidationPipe } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { PrismaService } = require('../src/prisma/prisma.service');
const { PortfolioCommerceService, contentHash } = require('../src/modules/portfolio-projects/portfolio-commerce.service');
const { GuestProcessingGuard } = require('../src/modules/portfolio-projects/portfolio-commerce.controller');
const { AllSecureGatewayService } = require('../src/modules/payments/allsecure-gateway.service');
const { AllSecureCheckoutService } = require('../src/modules/payments/allsecure-checkout.service');
const { AllSecureCheckoutController } = require('../src/modules/payments/allsecure-checkout.controller');
const { AllSecureWebhookService } = require('../src/modules/payments/allsecure-webhook.service');
const { AllSecureWebhookController } = require('../src/modules/payments/allsecure-webhook.controller');
const { AllSecureWebhookGuard } = require('../src/modules/payments/allsecure-webhook.guard');
const { createAllSecureSignature } = require('../src/modules/payments/allsecure-signature');
const { env } = require('../src/config/env');
const { readAppEnvironment, sandboxAllowed } = require('../src/config/app-environment');
const { AllSecureAuditService } = require('../src/modules/payments/allsecure-audit.service');
const { AllSecureAuditMiddleware } = require('../src/modules/payments/allsecure-audit.middleware');
const { ResendMailService } = require('../src/mail/resend-mail.service');
const { PortfolioPurchaseMailService } = require('../src/modules/portfolio-projects/portfolio-purchase-mail.service');
const realFetch = global.fetch;
let app, base, prisma, commerce, checkout, webhook, calls, reply, onGateway, purchaseMail, actualCommerce, mails, mailFailure, audit;

before(async () => {
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  // Minimal schema in the disposable DB only; no migration or working DB access.
  await client.query(`
    CREATE TABLE IF NOT EXISTS "Artist" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
    CREATE TABLE IF NOT EXISTS "ArtistAccount" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "artistId" uuid NOT NULL REFERENCES "Artist"(id), email text NOT NULL);
    ALTER TABLE "ArtistAccount" ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT 'Fixture Artist';
    CREATE TABLE IF NOT EXISTS "PortfolioPurchase" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "artistAccountId" uuid, "portfolioId" uuid,
      product text NOT NULL, status text NOT NULL DEFAULT 'PENDING', "amountCents" integer NOT NULL,
      currency text NOT NULL DEFAULT 'EUR', snapshot jsonb NOT NULL, "snapshotHash" text NOT NULL,
      provider text, "providerOrderRef" text, "providerPaymentRef" text, "buyerEmail" text,
      "paidAt" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now(),
      UNIQUE(provider, "providerOrderRef"), UNIQUE(provider, "providerPaymentRef")
    );
    CREATE TABLE IF NOT EXISTS "PortfolioPaymentEvent" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "purchaseId" uuid NOT NULL REFERENCES "PortfolioPurchase"(id),
      provider text NOT NULL, "deduplicationKey" text NOT NULL, "payloadHash" text NOT NULL,
      status text NOT NULL DEFAULT 'RECEIVED', "receivedAt" timestamptz NOT NULL DEFAULT now(), "verifiedAt" timestamptz,
      UNIQUE(provider, "deduplicationKey")
    );
    CREATE TABLE IF NOT EXISTS "PortfolioDeliveryGrant" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "purchaseId" uuid NOT NULL REFERENCES "PortfolioPurchase"(id),
      "tokenHash" text NOT NULL UNIQUE, "expiresAt" timestamptz NOT NULL, "revokedAt" timestamptz,
      "maximumDownloads" integer NOT NULL DEFAULT 5, downloads integer NOT NULL DEFAULT 0,
      "createdAt" timestamptz NOT NULL DEFAULT now()
    );
  `);
  if (!(await client.query(`SELECT to_regclass('"AllSecureLog"') AS name`)).rows[0].name) {
    await client.query(require('node:fs').readFileSync(path.join(__dirname, '../prisma/migrations/20261202110000_allsecure_audit_log/migration.sql'), 'utf8'));
  }
  // Mirror the working schema's event checks, including on an existing test DB.
  // NOT VALID skips historical synthetic rows but still checks every new write.
  const eventChecks = {
    PortfolioPaymentEvent_status_check: `CHECK (status IN ('RECEIVED', 'VERIFIED', 'REJECTED'))`,
    allsecure_test_verified_timestamp: `CHECK (status <> 'VERIFIED' OR "verifiedAt" IS NOT NULL)`,
  };
  for (const [name, definition] of Object.entries(eventChecks)) {
    const existing = await client.query(`SELECT 1 FROM pg_constraint WHERE conrelid = '"PortfolioPaymentEvent"'::regclass AND conname = $1`, [name]);
    if (!existing.rowCount) await client.query(`ALTER TABLE "PortfolioPaymentEvent" ADD CONSTRAINT "${name}" ${definition} NOT VALID`);
  }
  await client.end();
  prisma = new PrismaService();
  await prisma.$connect();
  const mail = new ResendMailService();
  mail.client = { emails: { send: async (body, options) => {
    if (mailFailure) throw Error('Synthetic mail transport failure');
    mails.push({ body, options }); return { data: { id: randomUUID() }, error: null };
  } } };
  purchaseMail = new PortfolioPurchaseMailService(prisma, mail);
  actualCommerce = new PortfolioCommerceService(prisma, new Proxy({}, { get() { throw Error('R2 access forbidden'); } }), purchaseMail);
  commerce = Object.fromEntries(['checkoutSnapshot', 'authorizeCheckout', 'status'].map(name => [name, actualCommerce[name].bind(actualCommerce)]));
  audit = new AllSecureAuditService(prisma);
  const gateway = new AllSecureGatewayService(audit);
  checkout = new AllSecureCheckoutService(prisma, commerce, gateway, audit);
  webhook = new AllSecureWebhookService(prisma, purchaseMail, audit);
  class TestApp {}
  Module({ controllers: [AllSecureCheckoutController, AllSecureWebhookController], providers: [
    { provide: AllSecureCheckoutService, useValue: checkout },
    { provide: AllSecureWebhookService, useValue: webhook }, AllSecureWebhookGuard, GuestProcessingGuard,
    { provide: AllSecureAuditService, useValue: audit }, AllSecureAuditMiddleware,
  ] })(TestApp);
  app = await NestFactory.create(TestApp, { logger: false, rawBody: true });
  const auditMiddleware = app.get(AllSecureAuditMiddleware);
  app.use('/payments/allsecure', auditMiddleware.use.bind(auditMiddleware));
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  global.fetch = async (input, init) => {
    const target = new URL(String(input));
    if (target.origin === 'https://asxgw.paymentsandbox.cloud') {
      calls.push({ url: target.toString(), ...init, data: JSON.parse(init.body) });
      if (onGateway) await onGateway();
      if (reply instanceof Error) throw reply;
      return Response.json(reply);
    }
    assert.equal(target.hostname, '127.0.0.1', 'External network forbidden');
    return realFetch(input, init);
  };
});
beforeEach(() => {
  calls = []; onGateway = null;
  mails = []; mailFailure = false; env.emailTestRecipient = undefined;
  reply = { success: true, uuid: randomUUID(), returnType: 'PENDING' };
  env.nodeEnv = 'test'; env.appEnv = 'test'; env.allsecureSandboxEnabled = true;
  env.siteBaseUrl = 'http://localhost:3000';
  env.webOrigins = ['http://localhost:3000', 'https://art-board360-platforma-web.vercel.app'];
  env.allsecureCallbackUrl = 'https://callback.example.invalid/payments/allsecure/webhook';
  app.get(GuestProcessingGuard).buckets.clear();
});
after(async () => { global.fetch = realFetch; await app?.close(); await prisma?.$disconnect(); });
async function order(overrides = {}) {
  const secret = randomBytes(32).toString('hex');
  const p = await prisma.portfolioPurchase.create({ data: {
    product: 'PORTFOLIO', amountCents: 490, buyerEmail: 'test@example.invalid', snapshot: { artistName: 'Isolated Guest', email: 'test@example.invalid' },
    snapshotHash: 'a'.repeat(64), provider: 'allsecure-pending', ...overrides,
  } });
  const grant = await prisma.portfolioDeliveryGrant.create({ data: { purchaseId: p.id, tokenHash: contentHash(secret), expiresAt: new Date(Date.now() + 3600000) } });
  return { p, secret, grant };
}
async function debit(o, body = { transactionToken: 'synthetic-test-token' }, secret = o.secret) {
  const response = await fetch(`${base}/payments/allsecure/purchases/${o.p.id}/debit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Portfolio-Delivery': secret }, body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
function payload(o, result = 'OK', extra = {}) {
  return { merchantTransactionId: o.p.id, uuid: reply.uuid, transactionType: 'DEBIT', amount: '4.90', currency: 'EUR', result, ...extra };
}
async function notify(data, tamper = false) {
  const body = JSON.stringify(data), date = new Date().toUTCString(), contentType = 'application/json';
  const signature = createAllSecureSignature({ method: 'POST', requestUri: '/payments/allsecure/webhook', body, date, contentType, sharedSecret: env.allsecureSharedSecret });
  const response = await fetch(`${base}/payments/allsecure/webhook`, { method: 'POST', headers: {
    'Content-Type': contentType, Date: date, 'X-Signature': tamper ? 'x'.repeat(88) : signature,
  }, body });
  return { status: response.status, body: await response.text() };
}

test('no capability or a forged capability cannot start a debit or mutate the order', async () => {
  const o = await order();
  assert.equal((await debit(o, undefined, '')).status, 404);
  assert.equal((await debit(o, undefined, 'f'.repeat(64))).status, 404);
  assert.equal(calls.length, 0);
  assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).provider, 'allsecure-pending');
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
});
test('DTO rejects forged amount/owner and malformed tokens before gateway access', async () => {
  const o = await order();
  for (const body of [{ transactionToken: 'token', amount: '0.01' }, { transactionToken: 'token', ownerId: randomUUID() }, {}, { transactionToken: '' }, { transactionToken: 'a b' }, { transactionToken: 'x'.repeat(4097) }]) {
    assert.equal((await debit(o, body)).status, 400);
  }
  assert.equal(calls.length, 0);
});
test('revoked and expired grants fail without a payment event', async () => {
  for (const patch of [{ revokedAt: new Date() }, { expiresAt: new Date(0) }]) {
    const o = await order(); await prisma.portfolioDeliveryGrant.update({ where: { id: o.grant.id }, data: patch });
    assert.equal((await debit(o)).status, 404);
  }
  assert.equal(calls.length, 0);
});
test('price and product come from the persisted order; token is never persisted', async () => {
  const o = await order({ amountCents: 890, product: 'CV' });
  const result = await debit(o);
  assert.equal(result.status, 200); assert.equal(calls.length, 1);
  const data = calls[0].data;
  assert.equal(data.amount, '8.90'); assert.equal(data.description, 'ArtBoard CV');
  assert.equal(data.transactionToken, 'synthetic-test-token');
  assert.equal(data.merchantTransactionId, o.p.id);
  assert.equal(data.callbackUrl, env.allsecureCallbackUrl);
  assert.equal(new URL(data.successUrl).searchParams.get('narudzbina'), o.p.id);
  assert.equal(data.withRegister, false);
  const p = await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id }, include: { paymentEvents: true } });
  assert.equal(p.status, 'PENDING'); assert.equal(p.providerPaymentRef, reply.uuid);
  assert.equal(p.paymentEvents[0].status, 'RECEIVED');
  assert.equal(p.paymentEvents[0].verifiedAt, null);
  assert(!JSON.stringify(p).includes('synthetic-test-token'));
  assert(!JSON.stringify(result.body).includes('synthetic-test-token'));
});
test('parallel HTTP attempts use a real PostgreSQL row lock and submit exactly one debit', async () => {
  const o = await order();
  onGateway = () => new Promise(resolve => setTimeout(resolve, 100));
  const results = await Promise.all([debit(o), debit(o)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal(calls.length, 1);
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 1);
});
test('gateway network failure preserves the intent and prevents a blind second debit', async () => {
  const o = await order(); reply = Error('Synthetic network timeout');
  assert.equal((await debit(o)).status, 503);
  assert.equal((await debit(o)).status, 409); assert.equal(calls.length, 1);
  const p = await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } });
  assert.equal(p.status, 'PENDING'); assert.equal(p.provider, 'allsecure'); assert.equal(p.paidAt, null);
  assert.equal((await prisma.portfolioPaymentEvent.findFirst({ where: { purchaseId: o.p.id } })).status, 'RECEIVED');
});

test('negative gateway response uses the allowed REJECTED event status and never marks paid', async () => {
  const o = await order(); reply = { success: false, returnType: 'ERROR' };
  const result = await debit(o);
  assert.equal(result.status, 200); assert.equal(result.body.success, false);
  assert.equal(calls.length, 1);
  const p = await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id }, include: { paymentEvents: true } });
  assert.equal(p.status, 'PENDING'); assert.equal(p.paidAt, null);
  assert.equal(p.paymentEvents[0].status, 'REJECTED');
  assert.equal(p.paymentEvents[0].verifiedAt, null);
  assert.equal((await debit(o)).status, 409); assert.equal(calls.length, 1);
});
test('sandbox is rejected in production even if its flag is accidentally true', async () => {
  const o = await order(); env.nodeEnv = 'production'; env.appEnv = 'production';
  assert.equal((await debit(o)).status, 503); assert.equal(calls.length, 0);
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
  assert.equal((await notify(payload(o))).status, 503);
  assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).status, 'PENDING');
});

test('missing APP_ENV fails closed for a production build; only explicit staging permits sandbox', () => {
  assert.equal(readAppEnvironment(undefined, 'production'), 'production');
  assert.equal(readAppEnvironment('', 'production'), 'production');
  assert.equal(readAppEnvironment(undefined, 'test'), 'test');
  assert.equal(readAppEnvironment(undefined, undefined), 'development');
  assert.equal(sandboxAllowed(readAppEnvironment(undefined, 'production'), true), false);
  assert.equal(sandboxAllowed(readAppEnvironment('staging', 'production'), true), true);
  assert.equal(sandboxAllowed('staging', false), false);
  assert.throws(() => readAppEnvironment('stagin', 'production'), /Invalid APP_ENV/);
});

test('production optimized staging accepts a signed sandbox settlement and records the environment', async () => {
  env.nodeEnv = 'production'; env.appEnv = 'staging';
  env.siteBaseUrl = 'https://art-board360-platforma-web.vercel.app';
  const o = await order();
  assert.equal((await debit(o)).status, 200);
  assert.equal((await notify(payload(o))).status, 200);
  assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).status, 'PAID');
  assert.equal(mails.length, 1);
  const logs = await prisma.allSecureLog.findMany({ where: { purchaseId: o.p.id } });
  assert(logs.some(r => r.operation === 'DEBIT' && r.environment === 'staging'));
});

test('checkout returns to the initiating allowlisted frontend while callback remains the public API', async () => {
  env.siteBaseUrl = 'https://art-board360-platforma-web.vercel.app';
  for (const returnOrigin of env.webOrigins) {
    const o = await order(); reply.uuid = randomUUID();
    assert.equal((await debit(o, { transactionToken: 'synthetic-test-token', returnOrigin })).status, 200);
    const data = calls.at(-1).data;
    assert.equal(new URL(data.successUrl).origin, returnOrigin);
    assert.equal(new URL(data.successUrl).pathname, '/pretplata/placanje');
    assert.equal(new URL(data.successUrl).searchParams.get('narudzbina'), o.p.id);
    assert.equal(data.cancelUrl, data.successUrl); assert.equal(data.errorUrl, data.successUrl);
    assert.equal(data.callbackUrl, env.allsecureCallbackUrl);
  }
});

test('untrusted return URLs fail before a reservation or bank request', async () => {
  const o = await order();
  for (const returnOrigin of ['https://forged.invalid', 'http://art-board360-platforma-web.vercel.app',
    'http://localhost:3000/path', 'http://localhost:3000/', 'http://localhost:3000?next=evil',
    'http://localhost:3000#fragment', 'https://user:pass@art-board360-platforma-web.vercel.app',
    '//art-board360-platforma-web.vercel.app', 'null', '']) {
    assert.equal((await debit(o, { transactionToken: 'synthetic-test-token', returnOrigin })).status, 400, returnOrigin);
  }
  assert.equal(calls.length, 0);
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
  assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).provider, 'allsecure-pending');
});
test('invalid callback configuration is rejected before a reservation', async () => {
  const o = await order(); env.allsecureCallbackUrl = 'http://localhost:4000/payments/allsecure/webhook';
  assert.equal((await debit(o)).status, 503); assert.equal(calls.length, 0);
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
});
test('only expected pending EUR portfolio/CV orders can use this checkout', async () => {
  for (const patch of [{ status: 'PAID' }, { product: 'GENERATOR_PACK' }, { product: 'PREMIUM' }, { currency: 'USD' }, { amountCents: 0 }, { provider: 'mock' }]) {
    const o = await order(patch); assert.equal((await debit(o)).status, 409);
  }
  assert.equal(calls.length, 0);
});
test('HTTPS redirect is returned without marking paid; unsafe redirects remain blocked', async () => {
  const o = await order(); reply.returnType = 'REDIRECT'; reply.redirectUrl = 'https://bank.example.invalid/challenge';
  assert.equal((await debit(o)).body.redirectUrl, reply.redirectUrl);
  for (const redirectUrl of ['javascript:alert(1)', 'http://bank.example.invalid', 'https://user:pass@bank.example.invalid', '/relative']) {
    const other = await order(); reply.uuid = randomUUID(); reply.redirectUrl = redirectUrl;
    assert.equal((await debit(other)).status, 503);
    assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: other.p.id } })).status, 'PENDING');
  }
});
test('FINISHED from the debit response alone does not unlock PDF', async () => {
  const o = await order(); reply.returnType = 'FINISHED';
  assert.equal((await debit(o)).status, 200);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PENDING');
});
test('signed webhook settles the order, repeated/parallel notifications stay idempotent', async () => {
  const o = await order(); await debit(o);
  const data = payload(o);
  assert.equal((await notify(data, true)).status, 401);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PENDING');
  const results = await Promise.all(Array.from({ length: 8 }, () => notify(data)));
  assert(results.every(r => r.status === 200 && r.body === 'OK'));
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PAID');
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id, status: 'VERIFIED' } }), 1);
  assert.equal(mails.length, 1);
  assert.equal((await notify(payload(o, 'ERROR'))).status, 200);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PAID');
  assert.equal(mails.length, 1);
});

test('confirmation email contains server price, a private fragment link and an idempotency key', async () => {
  const o = await order({ product: 'CV', amountCents: 890 });
  await debit(o);
  await notify(payload(o, 'OK', { amount: '8.90' }));
  assert.equal(mails.length, 1);
  const { body, options } = mails[0];
  assert.deepEqual(body.to, ['test@example.invalid']);
  assert(body.text.includes('CV PDF')); assert(body.text.includes('8,90'));
  assert(body.text.includes('Stvarni novac nije naplaćen'));
  assert.equal(options.idempotencyKey, `portfolio-purchase-confirmation/${o.p.id}`);
  const link = new URL(body.text.match(/http:\/\/localhost:3000\/portfolio-delivery\/[^\s]+/)[0]);
  assert.equal(link.search, ''); assert.equal(link.pathname, `/portfolio-delivery/${o.p.id}`);
  const token = new URLSearchParams(link.hash.slice(1)).get('access');
  assert.match(token, /^[a-f0-9]{64}$/); assert.notEqual(token, o.secret);
  assert.equal((await commerce.status(o.p.id, token)).status, 'PAID');
  const grant = await prisma.portfolioDeliveryGrant.findUnique({ where: { tokenHash: contentHash(token) } });
  assert.equal(grant.expiresAt.getTime(), o.grant.expiresAt.getTime()); assert.equal(grant.downloads, 0);
  assert(!JSON.stringify(await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id }, include: { deliveryGrants: true } })).includes(token));
});

test('mail test recipient override is retained and private links are not logged', async () => {
  const o = await order(); env.emailTestRecipient = 'mail-test@example.invalid';
  await debit(o);
  const logs = [], info = console.info;
  console.info = (...args) => logs.push(args.join(' '));
  try { await notify(payload(o)); } finally { console.info = info; }
  assert.deepEqual(mails[0].body.to, ['mail-test@example.invalid']);
  assert(mails[0].body.subject.includes('[TEST za:'));
  assert(!logs.join('\n').includes('access=')); assert(!logs.join('\n').includes('test@example.invalid'));
});

test('invalid, pending and failed payments do not send confirmation mail', async () => {
  const o = await order(); await debit(o);
  assert.equal(mails.length, 0);
  await notify(payload(o, 'OK', { amount: '0.01' }));
  await notify(payload(o), true);
  await notify(payload(o, 'ERROR'));
  assert.equal(mails.length, 0);
});

test('mail failure preserves PAID and a duplicate webhook never charges or sends again', async () => {
  const o = await order(); await debit(o); mailFailure = true;
  assert.equal((await notify(payload(o))).status, 200);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PAID');
  assert.equal(mails.length, 0);
  mailFailure = false; assert.equal((await notify(payload(o))).status, 200);
  assert.equal(mails.length, 0); assert.equal(calls.length, 1);
});

test('expired or revoked delivery access is never revived by sending a mail', async () => {
  for (const patch of [{ revokedAt: new Date() }, { expiresAt: new Date(0) }]) {
    const o = await order({ status: 'PAID', paidAt: new Date(), providerPaymentRef: randomUUID() });
    await prisma.portfolioDeliveryGrant.update({ where: { id: o.grant.id }, data: patch });
    await purchaseMail.sendConfirmation(o.p.id);
    assert.equal(await prisma.portfolioDeliveryGrant.count({ where: { purchaseId: o.p.id } }), 1);
  }
  assert.equal(mails.length, 0);
});

test('mock portfolio confirmation uses the same mail flow once, with a test notice', async () => {
  const o = await order();
  const proof = { purchaseId: o.p.id, provider: 'mock', eventId: `mock:${o.p.id}`, paymentRef: `mock:${o.p.id}`,
    amountCents: 490, currency: 'EUR', payloadHash: 'a'.repeat(64) };
  await actualCommerce.confirmVerifiedPayment(proof);
  await actualCommerce.confirmVerifiedPayment(proof);
  assert.equal(mails.length, 1); assert(mails[0].body.subject.startsWith('[TEST]'));
});
test('amount, currency and transaction mismatch fail without granting access', async () => {
  const o = await order(); await debit(o);
  for (const extra of [{ amount: '0.01' }, { currency: 'USD' }, { uuid: randomUUID() }, { transactionType: 'REFUND' }, { extraData: { networkTokenStatus: 'ACTIVE' } }]) {
    assert([400, 409].includes((await notify(payload(o, 'OK', extra))).status));
  }
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PENDING');
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id, status: 'VERIFIED' } }), 0);
});
test('webhook arriving before the debit response is not overwritten by response persistence', async () => {
  const o = await order();
  onGateway = async () => { assert.equal((await notify(payload(o))).status, 200); };
  assert.equal((await debit(o)).status, 200);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PAID');
});
test('a definitive failure stays unpaid, and a late verified success can settle it', async () => {
  const o = await order(); await debit(o);
  assert.equal((await notify(payload(o, 'ERROR'))).status, 200);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'FAILED');
  assert.equal((await notify(payload(o))).status, 200);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PAID');
});
test('revocation between the initial access check and reservation is rechecked under the lock', async () => {
  const o = await order(), original = commerce.checkoutSnapshot;
  commerce.checkoutSnapshot = async (...args) => {
    const result = await original(...args);
    await prisma.portfolioDeliveryGrant.update({ where: { id: o.grant.id }, data: { revokedAt: new Date() } });
    return result;
  };
  try {
    assert.equal((await debit(o)).status, 404);
    assert.equal(calls.length, 0);
    assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
    assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).provider, 'allsecure-pending');
  } finally { commerce.checkoutSnapshot = original; }
});
test('a database failure while recording the intent rolls back the reservation before any gateway call', async () => {
  const o = await order();
  // Constraint exists only in the disposable test DB and targets this synthetic order.
  await prisma.$executeRawUnsafe(`ALTER TABLE "PortfolioPaymentEvent" ADD CONSTRAINT "allsecure_test_failure" CHECK ("purchaseId" <> '${o.p.id}'::uuid)`);
  try {
    assert.equal((await debit(o)).status, 500);
    assert.equal(calls.length, 0);
    assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
    assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).provider, 'allsecure-pending');
  } finally { await prisma.$executeRawUnsafe('ALTER TABLE "PortfolioPaymentEvent" DROP CONSTRAINT "allsecure_test_failure"'); }
});

test('audit stores actual callback, product, amount and guest identity with correlated request/response', async () => {
  const o = await order({ product: 'CV', amountCents: 890 });
  await debit(o);
  const logs = await prisma.allSecureLog.findMany({ where: { purchaseId: o.p.id }, orderBy: { createdAt: 'asc' } });
  const request = logs.find(row => row.operation === 'DEBIT' && row.stage === 'REQUEST');
  const response = logs.find(row => row.operation === 'DEBIT' && row.stage === 'RESPONSE');
  assert(request && response); assert.equal(request.correlationId, response.correlationId);
  assert.equal(request.callbackUrl, env.allsecureCallbackUrl);
  assert.equal(request.requestData.callbackUrl, calls[0].data.callbackUrl);
  assert.equal(request.product, 'CV'); assert.equal(request.amountCents, 890);
  assert.equal(request.artistAccountId, null); assert.equal(request.artistName, 'Isolated Guest');
  assert.equal(request.buyerEmail, 'test@example.invalid'); assert.equal(response.httpStatus, 200);
  assert.equal(response.gatewayTransactionId, reply.uuid); assert(response.durationMs >= 0);
  assert.equal(request.environment, 'test'); assert.equal(request.sandbox, true);
  assert(!JSON.stringify(logs).includes('synthetic-test-token'));
  assert(!JSON.stringify(logs).includes('test-password'));
  assert(!JSON.stringify(logs).includes('/test-key/debit'));
});

test('audit artist identity is resolved from the stored purchase account', async () => {
  const artistId = randomUUID(), accountId = randomUUID();
  await prisma.$executeRaw`INSERT INTO "Artist" (id, name) VALUES (${artistId}::uuid, 'Audit Artist')`;
  await prisma.$executeRaw`INSERT INTO "ArtistAccount" (id, "artistId", email) VALUES (${accountId}::uuid, ${artistId}::uuid, 'artist@example.invalid')`;
  const o = await order({ artistAccountId: accountId }); await debit(o);
  const row = await prisma.allSecureLog.findFirst({ where: { purchaseId: o.p.id, operation: 'DEBIT', stage: 'REQUEST' } });
  assert.equal(row.artistId, artistId); assert.equal(row.artistAccountId, accountId);
  assert.equal(row.artistName, 'Audit Artist'); assert.equal(row.artistEmail, 'artist@example.invalid');
});

test('audit redacts nested unknown fields, card data, auth and URL capabilities', async () => {
  const o = await order();
  reply = { success: true, uuid: randomUUID(), returnType: 'REDIRECT',
    redirectUrl: 'https://bank.example.invalid/secret-auth-path?token=private-redirect-secret#private-fragment',
    pan: '4111111111111111', cvv: 'sensitive-cvv', card: { number: '4111111111111111', expiry: '12/2099' },
    errors: [{ errorCode: 'TEST_CODE', message: 'private-provider-message', Authorization: 'private-auth' }],
    nested: { transactionToken: 'private-nested-token' } };
  await debit(o);
  const text = JSON.stringify(await prisma.allSecureLog.findMany({ where: { purchaseId: o.p.id } }));
  for (const forbidden of ['4111111111111111', 'sensitive-cvv', '12/2099', 'private-redirect-secret', 'secret-auth-path',
    'private-fragment', 'private-provider-message', 'private-auth', 'private-nested-token', 'synthetic-test-token']) assert(!text.includes(forbidden), forbidden);
  assert(text.includes('TEST_CODE')); assert(text.includes('bank.example.invalid')); assert(text.includes('omittedFields'));
});

test('audit logs invalid signatures, missing order and amount mismatch without treating claims as ownership', async () => {
  const o = await order(); await debit(o);
  assert.equal((await notify(payload(o), true)).status, 401);
  const rejected = await prisma.allSecureLog.findFirst({ where: { stage: 'REJECTED', errorCode: 'INVALID_WEBHOOK_SIGNATURE', requestData: { path: ['merchantTransactionId'], equals: o.p.id } } });
  assert(rejected); assert.equal(rejected.signatureVerified, false); assert.equal(rejected.purchaseId, null);
  assert.equal((await notify(payload(o, 'OK', { amount: '0.01' }))).status, 409);
  const missingId = randomUUID();
  assert.equal((await notify(payload(o, 'OK', { merchantTransactionId: missingId }))).status, 404);
  const missing = await prisma.allSecureLog.findFirst({ where: { operation: 'WEBHOOK', claimedPurchaseId: missingId } });
  // Pre-parser HTTP entry cannot inspect JSON; completion records the untrusted claim.
  for (let n = 0; n < 30 && !await prisma.allSecureLog.findFirst({ where: { operation: 'WEBHOOK', claimedPurchaseId: missingId } }); n++) await new Promise(r => setTimeout(r, 10));
  assert(missing || await prisma.allSecureLog.findFirst({ where: { claimedPurchaseId: missingId } }));
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PENDING');
});

test('audit records applied and duplicate webhooks but payment and confirmation still happen once', async () => {
  const o = await order(); await debit(o);
  await notify(payload(o)); await notify(payload(o));
  const logs = await prisma.allSecureLog.findMany({ where: { purchaseId: o.p.id, operation: 'WEBHOOK' } });
  assert.equal(logs.filter(row => row.stage === 'APPLIED').length, 1);
  assert.equal(logs.filter(row => row.stage === 'DUPLICATE').length, 1);
  const applied = logs.find(row => row.stage === 'APPLIED');
  assert.equal(applied.statusBefore, 'PENDING'); assert.equal(applied.statusAfter, 'PAID');
  assert.equal(applied.signatureVerified, true); assert.equal(mails.length, 1); assert.equal(calls.length, 1);
});

test('audit records ENOTFOUND without storing exception messages or changing payment', async () => {
  const o = await order(); reply = Object.assign(Error('private-error-message test-password'), { cause: { code: 'ENOTFOUND' } });
  assert.equal((await debit(o)).status, 503);
  const row = await prisma.allSecureLog.findFirst({ where: { purchaseId: o.p.id, operation: 'DEBIT', stage: 'ERROR' } });
  assert.equal(row.errorCode, 'ENOTFOUND');
  assert(!JSON.stringify(row).includes('private-error-message'));
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PENDING');
});

test('a missing audit store prevents a debit before any gateway request', async () => {
  const o = await order(), original = prisma.allSecureLog.create;
  prisma.allSecureLog.create = async () => { throw Error('Synthetic audit outage'); };
  try { assert.equal((await debit(o)).status, 503); assert.equal(calls.length, 0); }
  finally { prisma.allSecureLog.create = original; }
  assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).provider, 'allsecure-pending');
});

test('malformed JSON is recorded before body-parser rejection', async () => {
  const before = await prisma.allSecureLog.count({ where: { operation: 'WEBHOOK' } });
  const response = await fetch(base + '/payments/allsecure/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(response.status, 400);
  for (let n = 0; n < 30 && await prisma.allSecureLog.count({ where: { operation: 'WEBHOOK' } }) <= before + 1; n++) await new Promise(r => setTimeout(r, 10));
  assert(await prisma.allSecureLog.count({ where: { operation: 'WEBHOOK' } }) >= before + 2);
});

test('parallel purchases keep audit identities and correlation IDs isolated', async () => {
  const one = await order({ snapshot: { artistName: 'First Guest' } });
  const two = await order({ snapshot: { artistName: 'Second Guest' } });
  reply = { success: true, returnType: 'PENDING' };
  const results = await Promise.all([debit(one), debit(two)]);
  assert(results.every(result => result.status === 200));
  const first = await prisma.allSecureLog.findFirst({ where: { purchaseId: one.p.id, operation: 'DEBIT', stage: 'REQUEST' } });
  const second = await prisma.allSecureLog.findFirst({ where: { purchaseId: two.p.id, operation: 'DEBIT', stage: 'REQUEST' } });
  assert.equal(first.artistName, 'First Guest'); assert.equal(second.artistName, 'Second Guest');
  assert.notEqual(first.correlationId, second.correlationId);
});

test('audit failure after settlement does not reverse PAID or retry a debit', async () => {
  const o = await order(); await debit(o);
  const original = prisma.allSecureLog.create;
  prisma.allSecureLog.create = async args => {
    if (args.data.stage === 'APPLIED') throw Error('Synthetic completion log outage');
    return original.call(prisma.allSecureLog, args);
  };
  try { assert.equal((await notify(payload(o))).status, 200); }
  finally { prisma.allSecureLog.create = original; }
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PAID');
  assert.equal(calls.length, 1); assert.equal(mails.length, 1);
});
