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
const { Module, ValidationPipe, UnauthorizedException } = require('@nestjs/common');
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
const { AuthService } = require('../src/modules/auth/auth.service');
const { ArtistAuthGuard } = require('../src/modules/auth/artist-auth.guard');
const { PromotionPurchaseService } = require('../src/modules/promotions/promotion-purchase.service');
const { PromotionsController } = require('../src/modules/promotions/promotions.controller');
const { PromotionsService } = require('../src/modules/promotions/promotions.service');
const { PortfolioPaymentContextService } = require('../src/modules/portfolio-projects/portfolio-payment-context.service');
const { PortfolioCommerceController } = require('../src/modules/portfolio-projects/portfolio-commerce.controller');
const { PortfolioGuestService } = require('../src/modules/portfolio-projects/portfolio-guest.service');
const realFetch = global.fetch;
const sessions = new Map();
let app, base, prisma, commerce, checkout, webhook, calls, reply, onGateway, purchaseMail, actualCommerce, mails, mailFailure, audit, privateStorage;

before(async () => {
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  // Minimal schema in the disposable DB only; no migration or working DB access.
  await client.query(`
    CREATE TABLE IF NOT EXISTS "Artist" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
    CREATE TABLE IF NOT EXISTS "ArtistAccount" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "artistId" uuid NOT NULL REFERENCES "Artist"(id), email text NOT NULL);
    ALTER TABLE "ArtistAccount" ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT 'Fixture Artist';
    ALTER TABLE "ArtistAccount" ADD COLUMN IF NOT EXISTS "isActive" boolean NOT NULL DEFAULT true;
    CREATE TABLE IF NOT EXISTS "ArtistSubmission" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "approvedArtistId" uuid UNIQUE REFERENCES "Artist"(id),
      "fullName" text NOT NULL, email text NOT NULL, biography text NOT NULL, "confirmedRules" boolean NOT NULL,
      phone text, status text NOT NULL DEFAULT 'PENDING'
    );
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
    CREATE TABLE IF NOT EXISTS "PromotionCreditLedger" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "artistAccountId" uuid NOT NULL REFERENCES "ArtistAccount"(id),
      "purchaseId" uuid NOT NULL UNIQUE REFERENCES "PortfolioPurchase"(id), credits integer NOT NULL DEFAULT 10,
      "createdAt" timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS "PromotionGeneration" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "artistAccountId" uuid NOT NULL REFERENCES "ArtistAccount"(id),
      kind text NOT NULL, status text NOT NULL, "periodStart" timestamptz, "periodEnd" timestamptz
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
  const validateStorage = new (require('../src/storage/r2-storage.service').R2StorageService)();
  privateStorage = { objects: new Map(), fail: false, renders: 0,
    validateUpload: validateStorage.validateUpload.bind(validateStorage),
    async getOrCreatePurchasePdf(id, render) {
      if (this.fail) throw Error('Isolated private storage unavailable');
      if (!this.objects.has(id)) { this.renders++; this.objects.set(id, await render()); }
      return this.objects.get(id);
    },
  };
  actualCommerce = new PortfolioCommerceService(prisma, privateStorage, purchaseMail);
  commerce = Object.fromEntries(['checkoutSnapshot', 'authorizeCheckout', 'status'].map(name => [name, actualCommerce[name].bind(actualCommerce)]));
  audit = new AllSecureAuditService(prisma);
  const gateway = new AllSecureGatewayService(audit);
  checkout = new AllSecureCheckoutService(prisma, commerce, gateway, audit);
  webhook = new AllSecureWebhookService(prisma, purchaseMail, audit);
  class TestApp {}
  Module({ controllers: [AllSecureCheckoutController, AllSecureWebhookController, PromotionsController, PortfolioCommerceController], providers: [
    { provide: PortfolioCommerceService, useValue: actualCommerce }, PortfolioGuestService,
    { provide: AllSecureCheckoutService, useValue: checkout },
    { provide: AllSecureWebhookService, useValue: webhook }, AllSecureWebhookGuard, GuestProcessingGuard,
    { provide: AllSecureAuditService, useValue: audit }, AllSecureAuditMiddleware,
    // Synthetic identity provider; the real ArtistAuthGuard and ownership queries run.
    { provide: AuthService, useValue: { getAuthenticatedArtistUser(token) {
      if (!sessions.has(token)) throw new UnauthorizedException(); return sessions.get(token);
    } } }, ArtistAuthGuard,
    { provide: PromotionsService, useValue: {} },
    { provide: PromotionPurchaseService, useValue: new PromotionPurchaseService(prisma) },
  ] })(TestApp);
  app = await NestFactory.create(TestApp, { logger: false, rawBody: true });
  const auditMiddleware = app.get(AllSecureAuditMiddleware);
  app.use('/payments/allsecure', auditMiddleware.use.bind(auditMiddleware));
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  global.fetch = async (input, init) => {
    const target = new URL(String(input));
    if (['https://asxgw.paymentsandbox.cloud','https://asxgw.com'].includes(target.origin)) {
      const data=JSON.parse(init.body);assert(data.customer?.firstName&&data.customer?.lastName&&data.customer?.email,'Every single debit needs buyer identity');
      calls.push({ url: target.toString(), ...init, data });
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
  privateStorage.fail = false;
  mails = []; mailFailure = false; env.emailTestRecipient = undefined;
  reply = { success: true, uuid: randomUUID(), returnType: 'PENDING' };
  env.allsecureLiveEnabled=false;env.allsecurePaymentsEnabled=true;env.runtimePolicy={...env.runtimePolicy,vps:false,allsecureLiveEnabled:false};env.allsecureApiOrigin='https://asxgw.paymentsandbox.cloud';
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
const testBillingAddress={billingAddress1:'Ulica 1',billingCity:'Podgorica',billingPostcode:'81000',billingCountry:'ME'};
async function debit(o, body = { transactionToken: 'synthetic-test-token' }, secret = o.secret) {
  const response = await fetch(`${base}/payments/allsecure/purchases/${o.p.id}/debit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Portfolio-Delivery': secret }, body: JSON.stringify({consent:true,termsVersion:require('../src/config/payment-merchant.json').paymentTermsVersion,customer:{firstName:'Test',lastName:'Guest',...testBillingAddress},...body}),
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

test('LIVE fixture: ordinary single purchase, pause, verified webhook and duplicate settlement',async()=>{
  env.appEnv='production';env.allsecureSandboxEnabled=false;env.allsecureLiveEnabled=true;
  env.runtimePolicy={...env.runtimePolicy,vps:true,allsecureLiveEnabled:true};env.allsecureApiOrigin='https://asxgw.com';
  env.siteBaseUrl='https://site.example.invalid';env.webOrigins=['https://site.example.invalid'];
  const o=await order();assert.equal((await debit(o)).status,200);assert.equal(calls.length,1);
  assert.match(calls[0].url,/^https:\/\/asxgw.com\//);assert.equal(calls[0].data.transactionIndicator,'SINGLE');assert.equal(calls[0].data.withRegister,false);
  env.allsecurePaymentsEnabled=false;const next=await order();assert.equal((await debit(next)).status,503);
  assert.equal((await prisma.portfolioPurchase.findUnique({where:{id:next.p.id}})).provider,'allsecure-pending');
  assert.equal((await notify(payload(o))).status,200);assert.equal((await notify(payload(o))).status,200);assert.equal(calls.length,1);
  const receipt=await prisma.allSecureLog.findFirst({where:{purchaseId:o.p.id,operation:'PAYMENT_RECEIPT'}});assert.equal(receipt.sandbox,false);
});
test('LIVE fixture: Generator SINGLE grants ten credits once and a pause prevents another debit',async()=>{
  env.appEnv='production';env.allsecureSandboxEnabled=false;env.allsecureLiveEnabled=true;
  env.runtimePolicy={...env.runtimePolicy,vps:true,allsecureLiveEnabled:true};env.allsecureApiOrigin='https://asxgw.com';
  env.siteBaseUrl='https://site.example.invalid';env.webOrigins=['https://site.example.invalid'];
  const a=await generatorAccount(),o=await generatorOrder(a);
  assert.equal((await generatorDebit(a,o)).status,200);assert.equal(calls.length,1);
  assert.match(calls[0].url,/^https:\/\/asxgw.com\//);assert.equal(calls[0].data.transactionIndicator,'SINGLE');
  assert.equal(calls[0].data.withRegister,false);assert.equal(calls[0].data.amount,'4.90');
  env.allsecurePaymentsEnabled=false;
  assert.equal((await notify(payload(o))).status,200);assert.equal((await notify(payload(o))).status,200);
  const ledger=await generatorLedger(o);assert.equal(ledger.length,1);assert.equal(ledger[0].credits,10);
  const receipt=await prisma.allSecureLog.findFirst({where:{purchaseId:o.p.id,operation:'PAYMENT_RECEIPT'}});assert.equal(receipt.sandbox,false);
  assert.equal((await generatorDebit(a,o)).status,503);assert.equal(calls.length,1);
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

for (const scope of ['PORTFOLIO', 'CV']) test(`${scope}: Guest purchase, signed bank confirmation, mail capability and real PDF delivery form one isolated flow`, async () => {
  const id = randomUUID(), secret = randomBytes(32).toString('hex');
  const cvSections = { version: 1, education: [{ id: 'education-one', values: { period: '2020–2024', institution: 'Isolated Art School' } }], experience: [], exhibitions: [], awards: [], certificates: [], publications: [], skills: 'Drawing', programs: '' };
  const documentSelection = { version: 1, scope, sections: { cover: true, profile: true, featured: false, collections: false, artworks: true, cv: scope === 'CV', contact: true } };
  const body = new FormData();
  body.set('operationKey', id); body.set('deliverySecret', secret);
  body.set('document', JSON.stringify({ project: { artistName: 'Delivery Test Artist', email: 'delivery@example.invalid', biography: 'Isolated biography', includeCv: scope === 'CV', documentSelection, cvSections }, artworks: [] }));
  const prepared = await fetch(base + '/portfolio-commerce/guest/purchase', { method: 'POST', body });
  const purchase = await prepared.json(); assert.equal(prepared.status, 201, JSON.stringify(purchase));
  assert.equal(purchase.product, scope); assert.equal(purchase.amountCents, 490); assert.equal(purchase.status, 'PENDING');
  const download = token => fetch(`${base}/portfolio-commerce/purchases/${id}/pdf`, { headers: token ? { 'X-Portfolio-Delivery': token } : {} });
  assert.equal((await download()).status, 404); assert.equal((await download('f'.repeat(64))).status, 404);
  assert.equal((await download(secret)).status, 403); assert.equal(privateStorage.objects.has(id), false);
  const o = { p: purchase, secret };
  await debit(o); assert.equal((await download(secret)).status, 403);
  assert.equal((await notify(payload(o))).status, 200); assert.equal(mails.length, 1);
  const link = new URL(mails[0].body.text.match(/http:\/\/localhost:3000\/portfolio-delivery\/[^\s]+/)[0]);
  const mailToken = new URLSearchParams(link.hash.slice(1)).get('access');
  assert.equal(link.search, ''); assert.equal(link.pathname, `/portfolio-delivery/${id}`);
  const delivered = await download(mailToken), bytes = Buffer.from(await delivered.arrayBuffer());
  assert.equal(delivered.status, 200); assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert.equal(delivered.headers.get('cache-control'), 'no-store'); assert.match(delivered.headers.get('content-disposition'), /attachment/);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, isEvalSupported: false });
  const pdf = await task.promise;
  assert(scope === 'CV' ? pdf.numPages === 2 : pdf.numPages >= 3);
  await task.destroy();
  assert.deepEqual(Buffer.from(await (await download(mailToken)).arrayBuffer()), bytes, 'Redownload returns the same paid PDF');
  assert.equal((await notify(payload(o))).status, 200); assert.equal(mails.length, 1); assert.equal(calls.length, 1);
  const grants = await prisma.portfolioDeliveryGrant.findMany({ where: { purchaseId: id } });
  assert.equal(grants.find(g => g.tokenHash === contentHash(mailToken)).downloads, 2);
  assert.equal(grants.find(g => g.tokenHash === contentHash(secret)).downloads, 0);
  assert.equal((await actualCommerce.detail(id)).status, 'PAID');
  await actualCommerce.revoke(id); assert.equal((await download(mailToken)).status, 404); assert.equal((await download(secret)).status, 404);
});

test('paid PDF storage failure preserves payment and download allowance; parallel delivery enforces the grant limit', async () => {
  const snapshot = await new PortfolioGuestService().snapshot(JSON.stringify({ project: { artistName: 'Storage Test', email: 'storage@example.invalid' }, artworks: [] }), []);
  const o = await order({ snapshot }); await debit(o); await notify(payload(o));
  privateStorage.fail = true;
  await assert.rejects(actualCommerce.download(o.p.id, o.secret), /storage unavailable/);
  assert.equal((await prisma.portfolioDeliveryGrant.findUnique({ where: { id: o.grant.id } })).downloads, 0);
  assert.equal((await actualCommerce.status(o.p.id, o.secret)).status, 'PAID');
  privateStorage.fail = false;
  await prisma.portfolioDeliveryGrant.update({ where: { id: o.grant.id }, data: { maximumDownloads: 2 } });
  const attempts = await Promise.allSettled(Array.from({ length: 3 }, () => actualCommerce.download(o.p.id, o.secret)));
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 2);
  assert.equal((await prisma.portfolioDeliveryGrant.findUnique({ where: { id: o.grant.id } })).downloads, 2);
  assert.equal(calls.length, 1);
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

test('invalid and pending callbacks send nothing; a verified failure sends one status email without a delivery grant', async () => {
  const o = await order(); await debit(o);
  assert.equal(mails.length, 0);
  await notify(payload(o, 'OK', { amount: '0.01' }));
  await notify(payload(o), true);
  assert.equal(mails.length, 0);
  await notify(payload(o, 'PENDING')); assert.equal(mails.length, 0);
  const failed=payload(o,'ERROR',{errors:[{code:'2006',message:'Insufficient funds'}],returnData:{type:'visa',lastFourDigits:'1111'},extraData:{authCode:'ABC12300'}});
  const results=await Promise.all([notify(failed),notify(failed)]);assert(results.every(r=>r.status===200));
  assert.equal(mails.length,1);assert(mails[0].body.subject.includes('plaćanje nije uspjelo'));
  for(const required of ['2006','Insufficient funds','Neuspješno','Nije odobrena'])assert(mails[0].body.text.includes(required));
  assert(!mails[0].body.text.includes('access='));assert(!mails[0].body.text.includes('ABC123'));
  assert.equal(mails[0].options.idempotencyKey,`payment-failure/${o.p.id}/${reply.uuid}`);
  assert.equal(await prisma.portfolioDeliveryGrant.count({where:{purchaseId:o.p.id}}),1);
  const receipt=(await actualCommerce.status(o.p.id,o.secret)).receipt;
  assert.equal(receipt.status,'FAILED');assert.equal(receipt.responseCode,'2006');assert.equal(receipt.responseDescription,'Insufficient funds');
  const verified=await prisma.portfolioPaymentEvent.findFirst({where:{purchaseId:o.p.id,status:'VERIFIED'},orderBy:{verifiedAt:'desc'}});
  assert.equal(receipt.receivedAt,verified.verifiedAt.toISOString());
});

test('failure email transport errors do not undo FAILED or cause a duplicate webhook to send again',async()=>{
  const o=await order();await debit(o);mailFailure=true;
  assert.equal((await notify(payload(o,'ERROR'))).status,200);
  assert.equal((await actualCommerce.status(o.p.id,o.secret)).status,'FAILED');assert.equal(mails.length,0);
  mailFailure=false;await notify(payload(o,'ERROR'));assert.equal(mails.length,0);assert.equal(calls.length,1);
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

test('retired mock confirmation cannot settle a purchase or send mail', async () => {
  const o = await order();
  const proof = { purchaseId: o.p.id, provider: 'mock', eventId: `mock:${o.p.id}`, paymentRef: `mock:${o.p.id}`,
    amountCents: 490, currency: 'EUR', payloadHash: 'a'.repeat(64) };
  await assert.rejects(actualCommerce.confirmVerifiedPayment(proof), /Neispravna potvrda procesora/);
  assert.equal((await commerce.status(o.p.id, o.secret)).status, 'PENDING');
  assert.equal(mails.length, 0);
  assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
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
  const o = await order(), original = commerce.authorizeCheckout;
  let first = true;
  commerce.authorizeCheckout = async (...args) => {
    const result = await original(...args);
    if (first) {
      first = false;
      await prisma.portfolioDeliveryGrant.update({ where: { id: o.grant.id }, data: { revokedAt: new Date() } });
    }
    return result;
  };
  try {
    assert.equal((await debit(o)).status, 404);
    assert.equal(calls.length, 0);
    assert.equal(await prisma.portfolioPaymentEvent.count({ where: { purchaseId: o.p.id } }), 0);
    assert.equal((await prisma.portfolioPurchase.findUnique({ where: { id: o.p.id } })).provider, 'allsecure-pending');
  } finally { commerce.authorizeCheckout = original; }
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
  assert.equal(request.requestData.callbackUrl, 'https://callback.example.invalid/[REDACTED_PATH_AND_QUERY]');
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

test('audit preserves provider messages and nested fields while masking card data, auth and URL capabilities', async () => {
  const o = await order();
  reply = { success: true, uuid: randomUUID(), returnType: 'REDIRECT',
    redirectUrl: 'https://bank.example.invalid/secret-auth-path?token=private-redirect-secret#private-fragment',
    pan: '4111111111111111', cvv: 'sensitive-cvv', card: { number: '4111111111111111', expiry: '12/2099' },
    errors: [{ errorCode: 'TEST_CODE', message: 'private-provider-message', Authorization: 'private-auth' }],
    nested: { transactionToken: 'private-nested-token' } };
  await debit(o);
  const text = JSON.stringify(await prisma.allSecureLog.findMany({ where: { purchaseId: o.p.id } }));
  for (const forbidden of ['4111111111111111', 'sensitive-cvv', '12/2099', 'private-redirect-secret', 'secret-auth-path',
    'private-fragment', 'private-auth', 'private-nested-token', 'synthetic-test-token']) assert(!text.includes(forbidden), forbidden);
  assert(text.includes('TEST_CODE')); assert(text.includes('bank.example.invalid')); assert(text.includes('private-provider-message'));
  assert(text.includes('411111******1111')); assert(!text.includes('omittedFields'));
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


async function generatorAccount() {
  const artistId=randomUUID(),id=randomUUID(),token='fixture-'+randomUUID();
  await prisma.$executeRaw`INSERT INTO "Artist" (id,name) VALUES (${artistId}::uuid,'Generator Artist')`;
  await prisma.$executeRaw`INSERT INTO "ArtistAccount" (id,"artistId",email) VALUES (${id}::uuid,${artistId}::uuid,'generator@example.invalid')`;
  sessions.set(token,{id,artistId}); return {id,artistId,token};
}
async function generatorRequest(a,method,path,body) {
  const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(a?{Authorization:'Bearer '+a.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,body:await r.json()};
}
async function generatorOrder(a,key=randomUUID()) {
  const r=await generatorRequest(a,'POST','/artist/promotions/purchases',{operationKey:key}); assert.equal(r.status,201);
  return {p:await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:r.body.id}})};
}
async function generatorDebit(a,o,body={transactionToken:'synthetic-test-token'}) {
  return generatorRequest(a,'POST','/payments/allsecure/generator/purchases/'+o.p.id+'/debit',{consent:true,termsVersion:require('../src/config/payment-merchant.json').paymentTermsVersion,customer:{firstName:'Test',lastName:'Artist',...testBillingAddress},...body});
}
async function generatorLedger(o){return prisma.promotionCreditLedger.findMany({where:{purchaseId:o.p.id}});}

async function retryOrder(o, secret = o.secret, body = {}) {
  const r = await fetch(`${base}/payments/allsecure/purchases/${o.p.id}/retry`, {
    method: 'POST', headers: {'Content-Type':'application/json','X-Portfolio-Delivery':secret}, body:JSON.stringify(body),
  });
  return { status:r.status, body:await r.json() };
}

test('retry requires a live capability and a verified final failure, never just a browser or gateway error', async()=>{
  const o=await order();
  assert.equal((await retryOrder(o,'')).status,404);
  assert.equal((await retryOrder(o,'f'.repeat(64))).status,404);
  assert.equal((await retryOrder(o)).status,409);
  reply={success:false,returnType:'ERROR',uuid:randomUUID()};await debit(o);
  assert.equal((await retryOrder(o)).status,409);
  await prisma.portfolioPurchase.update({where:{id:o.p.id},data:{status:'FAILED'}});
  assert.equal((await retryOrder(o)).status,409); // no verified webhook
  await notify(payload(o,'ERROR'));
  for(const body of [{amountCents:1},{artistAccountId:randomUUID()},{snapshot:{}}])assert.equal((await retryOrder(o,o.secret,body)).status,400);
  await prisma.portfolioDeliveryGrant.update({where:{id:o.grant.id},data:{revokedAt:new Date()}});
  assert.equal((await retryOrder(o)).status,404);
  assert.equal(await prisma.portfolioPurchase.count({where:{snapshotHash:o.p.snapshotHash,buyerEmail:o.p.buyerEmail}})>=1,true);
  assert.equal(await prisma.portfolioPaymentEvent.count({where:{provider:'artboard-retry',deduplicationKey:`retry:${o.p.id}`}}),0);
  assert.equal(calls.length,1);
});

test('parallel retry preparation preserves frozen content, price and failure history and creates one successor without charging',async()=>{
  const o=await order({amountCents:890,product:'CV'});await debit(o);
  assert.equal((await notify(payload(o,'ERROR',{amount:'8.90'}))).status,200);
  const old=await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:o.p.id}});
  const count=calls.length;
  const results=await Promise.all([retryOrder(o),retryOrder(o)]);
  assert.deepEqual(results.map(r=>r.status),[200,200]);assert.equal(results[0].body.id,results[1].body.id);
  assert.equal(results[0].body.deliverySecret,results[1].body.deliverySecret);
  const child=await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:results[0].body.id}});
  for(const k of ['product','amountCents','currency','snapshotHash','buyerEmail','artistAccountId','portfolioId'])assert.deepEqual(child[k],old[k]);
  assert.deepEqual(child.snapshot,old.snapshot);assert.equal(child.status,'PENDING');assert.equal(child.providerPaymentRef,null);
  assert.deepEqual(await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:o.p.id}}),old);
  const grants=await prisma.portfolioDeliveryGrant.findMany({where:{purchaseId:child.id}});
  assert.equal(grants.length,1);assert.equal(grants[0].expiresAt.getTime(),o.grant.expiresAt.getTime());
  assert.equal(calls.length,count);assert.equal(mails.length,1);assert(mails[0].body.subject.includes('plaćanje nije uspjelo'));
  assert.equal((await commerce.status(child.id,results[0].body.deliverySecret)).status,'PENDING');
  await assert.rejects(commerce.status(child.id,o.secret),e=>e.getStatus()===404);
});

test('retry successor requires a fresh explicit debit and verified success for PDF; the old failure cannot settle it',async()=>{
  const o=await order();await debit(o);await notify(payload(o,'ERROR'));
  const failedUuid=reply.uuid, prepared=await retryOrder(o);
  const child={p:await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:prepared.body.id}}),secret:prepared.body.deliverySecret};
  assert.equal((await debit(o)).status,409);
  reply={success:true,returnType:'FINISHED',uuid:randomUUID()};
  const attempts=await Promise.all([debit(child),debit(child)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);assert.equal(calls.length,2);
  await notify(payload(o,'ERROR',{uuid:failedUuid}));
  assert.equal((await commerce.status(child.p.id,child.secret)).status,'PENDING');
  assert.equal((await notify(payload(child,'OK'))).status,200);
  await notify(payload(child,'OK'));
  assert.equal((await commerce.status(child.p.id,child.secret)).status,'PAID');
  assert.equal((await retryOrder(child)).status,409);assert.equal(mails.length,2);
});

test('late verified success on an earlier failed order prevents a fresh debit on its prepared successor',async()=>{
  const o=await order();await debit(o);await notify(payload(o,'ERROR'));
  const r=await retryOrder(o);
  const child={p:await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:r.body.id}}),secret:r.body.deliverySecret};
  await notify(payload(o,'OK'));
  assert.equal((await debit(child)).status,409);assert.equal(calls.length,1);
  assert.equal((await retryOrder(o)).status,409);
});

test('Generator retries preserve session ownership and grant exactly ten credits only on the new verified purchase',async()=>{
  const a=await generatorAccount(),b=await generatorAccount(),o=await generatorOrder(a);
  const route='/payments/allsecure/generator/purchases/'+o.p.id+'/retry';
  assert.equal((await generatorRequest(null,'POST',route,{})).status,401);
  assert.equal((await generatorRequest(b,'POST',route,{})).status,404);
  assert.equal((await generatorRequest(a,'POST',route,{})).status,409);
  await generatorDebit(a,o);await notify(payload(o,'ERROR'));
  const results=await Promise.all([generatorRequest(a,'POST',route,{}),generatorRequest(a,'POST',route,{})]);
  assert.deepEqual(results.map(r=>r.status),[200,200]);assert.equal(results[0].body.id,results[1].body.id);
  const child={p:await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:results[0].body.id}})};
  assert.equal(child.p.artistAccountId,a.id);assert.equal(child.p.snapshot.credits,10);assert.equal(child.p.amountCents,490);
  assert.equal((await generatorLedger(child)).length,0);assert.equal(await prisma.portfolioDeliveryGrant.count({where:{purchaseId:child.p.id}}),0);
  assert.equal((await generatorDebit(b,child)).status,404);
  reply={success:true,returnType:'FINISHED',uuid:randomUUID()};await generatorDebit(a,child);
  await notify(payload(child,'OK'));await notify(payload(child,'OK'));
  assert.equal((await generatorLedger(child)).length,1);assert.equal((await generatorLedger(o)).length,0);
  assert.equal(calls.length,2);
});

test('Generator requires a session for intent, debit and status; rejected operations change nothing',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);
  assert.equal((await generatorRequest(null,'POST','/artist/promotions/purchases',{operationKey:randomUUID()})).status,401);
  assert.equal((await generatorDebit(null,o)).status,401);
  assert.equal((await generatorRequest(null,'GET','/artist/promotions/purchases/'+o.p.id)).status,401);
  assert.equal(calls.length,0);assert.equal((await generatorLedger(o)).length,0);
  assert.equal((await prisma.portfolioPurchase.findUnique({where:{id:o.p.id}})).provider,null);
});
test('Generator creates one fixed-price intent under parallel requests and never accepts owner or price claims',async()=>{
  const a=await generatorAccount(),key=randomUUID();
  const results=await Promise.all([generatorOrder(a,key),generatorOrder(a,key)]);
  assert.equal(results[0].p.id,results[1].p.id);
  assert.equal(results[0].p.amountCents,490);assert.equal(results[0].p.currency,'EUR');assert.equal(results[0].p.snapshot.credits,10);
  assert.equal(results[0].p.artistAccountId,a.id);assert.equal(results[0].p.buyerEmail,'generator@example.invalid');
  for(const forged of [{artistAccountId:randomUUID()},{amountCents:1},{credits:1000}]) {
    assert.equal((await generatorRequest(a,'POST','/artist/promotions/purchases',{operationKey:randomUUID(),...forged})).status,400);
    assert.equal((await generatorDebit(a,results[0],{transactionToken:'token',...forged})).status,400);
  }
  assert.equal(calls.length,0);assert.equal(await prisma.portfolioPurchase.count({where:{artistAccountId:a.id}}),1);
  assert.equal(await prisma.portfolioDeliveryGrant.count({where:{purchaseId:results[0].p.id}}),0);
});
test('Another artist UUID or a portfolio capability cannot access or pay a Generator purchase',async()=>{
  const a=await generatorAccount(),b=await generatorAccount(),o=await generatorOrder(a);
  assert.equal((await generatorDebit(b,o)).status,404);
  assert.equal((await generatorRequest(b,'GET','/artist/promotions/purchases/'+o.p.id)).status,404);
  const context=new PortfolioPaymentContextService(prisma,{});
  await assert.rejects(context.generatorPurchase(b.id,o.p.id),e=>e.getStatus()===404);
  assert.equal((await debit({...o,secret:'e'.repeat(64)})).status,404);
  const portfolio=await order({artistAccountId:a.id});assert.equal((await generatorDebit(a,portfolio)).status,404);
  assert.equal((await generatorLedger(o)).length,0);assert.equal(calls.length,0);
});
test('Inactive owners and malformed Generator prices/credits cannot start bank processing',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);
  await prisma.$executeRaw`UPDATE "ArtistAccount" SET "isActive"=false WHERE id=${a.id}::uuid`;
  assert.equal((await generatorDebit(a,o)).status,404);
  await prisma.$executeRaw`UPDATE "ArtistAccount" SET "isActive"=true WHERE id=${a.id}::uuid`;
  await prisma.portfolioPurchase.update({where:{id:o.p.id},data:{amountCents:1}});assert.equal((await generatorDebit(a,o)).status,409);
  await prisma.portfolioPurchase.update({where:{id:o.p.id},data:{amountCents:490,snapshot:{credits:1000}}});assert.equal((await generatorDebit(a,o)).status,409);
  assert.equal(calls.length,0);assert.equal(await prisma.portfolioPaymentEvent.count({where:{purchaseId:o.p.id}}),0);
});
test('Generator uses a SINGLE server-priced debit, authenticated return URL and audit owner; never recurring',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);
  assert.equal((await generatorDebit(a,o,{transactionToken:'synthetic-test-token',returnOrigin:'https://art-board360-platforma-web.vercel.app'})).status,200);
  const d=calls[0].data;assert.equal(d.amount,'4.90');assert.equal(d.transactionIndicator,'SINGLE');assert.equal(d.withRegister,false);
  assert.equal(d.description,'ArtBoard Generator - 10 objava');assert.equal(new URL(d.successUrl).searchParams.get('proizvod'),'generator');
  assert.equal(new URL(d.successUrl).searchParams.get('narudzbina'),o.p.id);assert.equal(new URL(d.successUrl).origin,'https://art-board360-platforma-web.vercel.app');
  const log=await prisma.allSecureLog.findFirst({where:{purchaseId:o.p.id,stage:'REQUEST',operation:'DEBIT'}});
  assert.equal(log.artistAccountId,a.id);assert.equal(log.artistId,a.artistId);assert.equal(log.product,'GENERATOR_PACK');assert.equal(log.amountCents,490);
  const inbound=await prisma.allSecureLog.findFirst({where:{claimedPurchaseId:o.p.id,operation:'CHECKOUT',stage:'RECEIVED'}});
  assert.equal(inbound.endpoint,'/payments/allsecure/generator/purchases/'+o.p.id+'/debit');
  assert.equal(inbound.metadata.sessionCredentialPresent,true);
  assert(!JSON.stringify(await prisma.allSecureLog.findMany({where:{purchaseId:o.p.id}})).includes(a.token));
  assert.equal((await generatorLedger(o)).length,0);assert.equal(mails.length,0);
  const status=await generatorRequest(a,'GET','/artist/promotions/purchases/'+o.p.id);assert.equal(status.body.status,'PENDING');assert.equal(status.body.allsecureStarted,true);
  assert(!JSON.stringify(status.body).includes('generator@example.invalid'));
});
test('Concurrent Generator debit and repeated signed success grant exactly ten credits and send one receipt',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);
  onGateway=()=>new Promise(r=>setTimeout(r,60));
  const attempts=await Promise.all([generatorDebit(a,o),generatorDebit(a,o)]);assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);assert.equal(calls.length,1);
  const callbacks=await Promise.all([notify(payload(o)),notify(payload(o)),notify(payload(o))]);assert(callbacks.every(r=>r.status===200));
  const ledger=await generatorLedger(o);assert.equal(ledger.length,1);assert.equal(ledger[0].credits,10);assert.equal(ledger[0].artistAccountId,a.id);
  assert.equal(mails.length,1);assert(mails[0].body.text.includes('10 kupljenih kredita'));assert(mails[0].body.text.includes('nije fiskalni'));
  assert(!mails[0].body.text.includes('access='));assert(mails[0].body.subject.startsWith('[TEST]'));assert.equal(mails[0].options.idempotencyKey,'generator-purchase-confirmation/'+o.p.id);
  assert.equal(await prisma.portfolioDeliveryGrant.count({where:{purchaseId:o.p.id}}),0);
  assert.equal((await generatorDebit(a,o)).status,409);
});
test('Generator forged/pending callbacks send nothing; verified failure sends a notice without credits',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);await generatorDebit(a,o);
  assert.equal((await notify(payload(o),true)).status,401);
  assert.equal((await notify(payload(o,'OK',{amount:'0.01'}))).status,409);
  assert.equal((await generatorLedger(o)).length,0);assert.equal(mails.length,0);
  assert.equal((await notify(payload(o,'ERROR'))).status,200);
  assert.equal((await generatorRequest(a,'GET','/artist/promotions/purchases/'+o.p.id)).body.status,'FAILED');
  assert.equal((await generatorLedger(o)).length,0);assert.equal(mails.length,1);assert(mails[0].body.subject.includes('plaćanje nije uspjelo'));
  await notify(payload(o));assert.equal((await generatorLedger(o))[0].credits,10);assert.equal(mails.length,2);
  await notify(payload(o,'ERROR'));assert.equal((await generatorLedger(o)).length,1);
  assert.equal((await generatorRequest(a,'GET','/artist/promotions/purchases/'+o.p.id)).body.status,'PAID');
});
test('Generator credit storage failure rolls back PAID and VERIFIED event; the same signed callback can retry',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);await generatorDebit(a,o);
  await prisma.$executeRawUnsafe(`ALTER TABLE "PromotionCreditLedger" ADD CONSTRAINT "generator_test_failure" CHECK ("purchaseId" <> '${o.p.id}'::uuid)`);
  try {
    assert.equal((await notify(payload(o))).status,500);
    assert.equal((await prisma.portfolioPurchase.findUnique({where:{id:o.p.id}})).status,'PENDING');
    assert.equal(await prisma.portfolioPaymentEvent.count({where:{purchaseId:o.p.id,status:'VERIFIED'}}),0);assert.equal(mails.length,0);
  } finally {await prisma.$executeRawUnsafe('ALTER TABLE "PromotionCreditLedger" DROP CONSTRAINT "generator_test_failure"');}
  assert.equal((await notify(payload(o))).status,200);assert.equal((await generatorLedger(o))[0].credits,10);assert.equal(mails.length,1);
});
test('Generator mail transport failure preserves credits and duplicate callback cannot reapply purchase',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);await generatorDebit(a,o);mailFailure=true;
  assert.equal((await notify(payload(o))).status,200);assert.equal((await generatorLedger(o))[0].credits,10);
  mailFailure=false;await notify(payload(o));assert.equal((await generatorLedger(o)).length,1);assert.equal(mails.length,0);
});

test('Generator network uncertainty cannot submit another debit and never grants provisional credits',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);reply=Error('Synthetic timeout');
  assert.equal((await generatorDebit(a,o)).status,503);
  assert.equal((await generatorDebit(a,o)).status,409);assert.equal(calls.length,1);
  assert.equal((await generatorLedger(o)).length,0);assert.equal(mails.length,0);
  assert.equal((await generatorRequest(a,'GET','/artist/promotions/purchases/'+o.p.id)).body.status,'PENDING');
});
test('Generator paid credits are visible to existing Free/Premium quota calculation and survive subscription expiry',async()=>{
  const {promotionUsage}=require('../src/modules/promotions/promotion.access');
  const a=await generatorAccount(),o=await generatorOrder(a);await generatorDebit(a,o);await notify(payload(o));
  let usage=await promotionUsage(prisma,a.id,null);assert.equal(usage.limit,1);assert.equal(usage.purchased,10);assert.equal(usage.remaining,11);
  await prisma.$executeRaw`INSERT INTO "PromotionGeneration" ("artistAccountId",kind,status) VALUES (${a.id}::uuid,'FREE','READY')`;
  usage=await promotionUsage(prisma,a.id,null);assert.equal(usage.used,1);assert.equal(usage.purchased,10);assert.equal(usage.remaining,10);
  await prisma.$executeRaw`INSERT INTO "PromotionGeneration" ("artistAccountId",kind,status) VALUES (${a.id}::uuid,'PAID','READY')`;
  usage=await promotionUsage(prisma,a.id,null);assert.equal(usage.purchased,9);assert.equal(usage.remaining,9);
  const now=new Date(),subscription={plan:'PLATINUM',status:'ACTIVE',currentPeriodStart:new Date(now.getTime()-60000),currentPeriodEnd:new Date(now.getTime()+86400000)};
  usage=await promotionUsage(prisma,a.id,subscription,now);assert.equal(usage.plan,'PREMIUM');assert.equal(usage.limit,10);assert.equal(usage.purchased,9);assert.equal(usage.remaining,19);
  usage=await promotionUsage(prisma,a.id,{...subscription,currentPeriodEnd:new Date(0)},now);assert.equal(usage.plan,'FREE');assert.equal(usage.purchased,9);assert.equal(usage.remaining,9);
});

test('guest debit rejects missing or forged customer data without reserving the bank attempt',async()=>{
  const o=await order();
  for(const customer of [undefined,null,{},[],{firstName:'',lastName:'Test'},{firstName:'Test',lastName:'Guest',email:'forged@example.invalid'},
    {firstName:'Test',lastName:'Guest',billingCountry:'ZZ'},{firstName:'Test',lastName:'Guest',billingCity:'x'.repeat(51)}]){
    assert.equal((await debit(o,{transactionToken:'synthetic-test-token',customer})).status,400);assert.equal(calls.length,0);
  }
  assert.equal(await prisma.portfolioPaymentEvent.count({where:{purchaseId:o.p.id,provider:'allsecure'}}),0);
  assert.equal((await prisma.portfolioPurchase.findUniqueOrThrow({where:{id:o.p.id}})).providerPaymentRef,null);
});

test('guest buyer identity is explicit and independent of portfolio author; email stays bound to the order',async()=>{
  const o=await order({buyerEmail:'buyer@example.invalid',snapshot:{artistName:'Different Portfolio Author'}});
  const customer={firstName:' Ana ',lastName:' Marija Đurić ',billingAddress1:' Ulica 1 ',billingCity:' Podgorica ',billingPostcode:'81000',billingCountry:'me',billingPhone:'00 382 (67) 123-456'};
  assert.equal((await debit(o,{transactionToken:'synthetic-test-token',customer})).status,200);
  assert.deepEqual(calls[0].data.customer,{firstName:'Ana',lastName:'Marija Đurić',email:'buyer@example.invalid',billingAddress1:'Ulica 1',billingCity:'Podgorica',billingPostcode:'81000',billingCountry:'ME',billingPhone:'+38267123456'});
});

test('Generator single payment includes the full address, names and immutable purchase email',async()=>{
  const a=await generatorAccount(),o=await generatorOrder(a);
  assert.equal((await generatorDebit(a,o,{transactionToken:'synthetic-test-token',customer:{firstName:'Real',lastName:'Buyer',...testBillingAddress}})).status,200);
  assert.deepEqual(calls[0].data.customer,{firstName:'Real',lastName:'Buyer',email:o.p.buyerEmail,...testBillingAddress});
});

test('guest and Generator checkouts reject every missing, null or whitespace address field before bank submission',async()=>{
  const o=await order(),a=await generatorAccount(),g=await generatorOrder(a);
  for(const key of Object.keys(testBillingAddress))for(const value of [undefined,null,'','   ']){
    app.get(GuestProcessingGuard).buckets.clear();
    const body={transactionToken:'synthetic-test-token',customer:{firstName:'Real',lastName:'Buyer',...testBillingAddress,[key]:value}};
    assert.equal((await debit(o,body)).status,400,key);assert.equal((await generatorDebit(a,g,body)).status,400,key);assert.equal(calls.length,0);
  }
  assert.equal(await prisma.portfolioPaymentEvent.count({where:{purchaseId:{in:[o.p.id,g.p.id]},provider:'allsecure'}}),0);
  assert.equal((await debit(o)).status,200);reply={...reply,uuid:randomUUID()};
  assert.equal((await generatorDebit(a,g)).status,200);assert.equal(calls.length,2);
});

async function phoneSubmission(a,phone,status='APPROVED'){
  const email=a.email??'generator@example.invalid';
  await prisma.$executeRaw`INSERT INTO "ArtistSubmission" (id,"approvedArtistId","fullName",email,biography,"confirmedRules",phone,status)
    VALUES (${randomUUID()}::uuid,${a.artistId}::uuid,'Fixture Buyer',${email},'Fixture biography',true,${phone},${status})`;
}
test('Generator uses only its account approved phone; guest never borrows the portfolio author phone',async()=>{
  const a=await generatorAccount();await phoneSubmission(a,'+382 (68) 111-222');const g=await generatorOrder(a);
  assert.equal((await generatorDebit(a,g)).status,200);assert.equal(calls[0].data.customer.billingPhone,'+38268111222');
  reply={...reply,uuid:randomUUID()};const guest=await order({buyerEmail:'generator@example.invalid',snapshot:{artistName:'Other Author',phone:'+38269999999'}});
  assert.equal((await debit(guest)).status,200);assert.equal(calls[1].data.customer.billingPhone,undefined);
});
test('supplied phone takes precedence; absent or invalid stored phone stays optional',async()=>{
  const a=await generatorAccount();await phoneSubmission(a,'not a phone');const g=await generatorOrder(a);
  assert.equal((await generatorDebit(a,g)).status,200);assert.equal(calls[0].data.customer.billingPhone,undefined);
  reply={...reply,uuid:randomUUID()};const b=await generatorAccount();await phoneSubmission(b,'+38268111222','PENDING');const second=await generatorOrder(b);
  assert.equal((await generatorDebit(b,second)).status,200);assert.equal(calls[1].data.customer.billingPhone,undefined);
  reply={...reply,uuid:randomUUID()};const c=await generatorAccount();await phoneSubmission(c,'+38268111222');const third=await generatorOrder(c);
  assert.equal((await generatorDebit(c,third,{transactionToken:'synthetic-test-token',customer:{firstName:'Real',lastName:'Buyer',...testBillingAddress,billingPhone:'+44 (20) 1234-5678'}})).status,200);
  assert.equal(calls[2].data.customer.billingPhone,'+442012345678');
});
test('malformed optional phone is rejected before a guest debit is reserved',async()=>{
  const o=await order();
  for(const phone of ['abc','+123','+1234567890123456',1234567,{},'+382<script>']){
    app.get(GuestProcessingGuard).buckets.clear();
    assert.equal((await debit(o,{transactionToken:'synthetic-test-token',customer:{firstName:'Real',lastName:'Buyer',...testBillingAddress,billingPhone:phone}})).status,400);
  }
  assert.equal(calls.length,0);assert.equal(await prisma.portfolioPaymentEvent.count({where:{purchaseId:o.p.id,provider:'allsecure'}}),0);
});
