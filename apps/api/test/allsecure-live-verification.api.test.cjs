// Disposable local PostgreSQL only. Every provider, R2 and mail call is mocked.
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const db = new URL(process.env.ARTBOARD_LIVE_VERIFICATION_TEST_DATABASE_URL || 'postgresql://invalid/invalid');
assert.equal(db.hostname, '127.0.0.1'); assert.equal(db.pathname, '/artboard_recurring_test');
const config = { NODE_ENV: 'test', APP_ENV: 'test', DATABASE_URL: db.href, DIRECT_URL: db.href,
  ADMIN_AUTH_SECRET: 'synthetic-local-only', R2_ACCOUNT_ID: 'unused', R2_ACCESS_KEY_ID: 'unused', R2_SECRET_ACCESS_KEY: 'unused', R2_BUCKET_NAME: 'unused', R2_PUBLIC_URL: 'https://storage.invalid',
  ALLSECURE_LIVE_VERIFICATION_ENABLED: 'true', ALLSECURE_LIVE_VERIFICATION_EMAILS: 'visa@example.invalid,mc@example.invalid,redirect@example.invalid',
  ALLSECURE_API_ORIGIN: 'https://asxgw.com', ALLSECURE_SANDBOX_ENABLED: 'false', PREMIUM_RECURRING_ENABLED: 'true', BILLING_WORKER_ENABLED: 'false',
  ALLSECURE_API_USERNAME: 'synthetic-user', ALLSECURE_API_PASSWORD: 'synthetic-password', ALLSECURE_API_KEY: 'synthetic-key', ALLSECURE_SHARED_SECRET: 'synthetic-signature-secret',
  ALLSECURE_CALLBACK_URL: 'https://shop.example.invalid/payments/allsecure/webhook', SITE_BASE_URL: 'https://shop.example.invalid', WEB_ORIGIN: 'https://shop.example.invalid',
  EMAIL_TEST_RECIPIENT: '', PAYMENT_TEST_COPY_EMAIL: '', PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED: 'false', PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE: 'false' };
Object.assign(process.env, config);
require('ts-node').register({ project: path.join(__dirname, '../tsconfig.json'), transpileOnly: true }); require('reflect-metadata');
const { Module, ValidationPipe, UnauthorizedException } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { PrismaService } = require('../src/prisma/prisma.service');
const { readLiveVerification } = require('../src/config/allsecure-live-verification');
const { AllSecureGatewayService } = require('../src/modules/payments/allsecure-gateway.service');
const { LiveVerificationGatewayService } = require('../src/modules/payments/live-verification-gateway.service');
const { AllSecureAuditService } = require('../src/modules/payments/allsecure-audit.service');
const { AllSecureWebhookGuard } = require('../src/modules/payments/allsecure-webhook.guard');
const { AllSecureWebhookService } = require('../src/modules/payments/allsecure-webhook.service');
const { AllSecureWebhookController } = require('../src/modules/payments/allsecure-webhook.controller');
const { AllSecureCheckoutService } = require('../src/modules/payments/allsecure-checkout.service');
const { AllSecureCheckoutController } = require('../src/modules/payments/allsecure-checkout.controller');
const { PremiumBillingService } = require('../src/modules/payments/premium-billing.service');
const { PremiumBillingController } = require('../src/modules/payments/premium-billing.controller');
const { PremiumCardService } = require('../src/modules/payments/premium-card.service');
const { PremiumCardController } = require('../src/modules/payments/premium-card.controller');
const { LiveVerificationController } = require('../src/modules/payments/live-verification.controller');
const { PromotionPurchaseService } = require('../src/modules/promotions/promotion-purchase.service');
const { GuestProcessingGuard } = require('../src/modules/portfolio-projects/portfolio-commerce.controller');
const { ArtistAuthGuard } = require('../src/modules/auth/artist-auth.guard');
const { AuthService } = require('../src/modules/auth/auth.service');
const { createAllSecureSignature } = require('../src/modules/payments/allsecure-signature');
const merchant = require('../src/config/payment-merchant.json');
const nativeFetch = global.fetch, transactions = new Map(), sessions = new Map(), calls = [], mails = [];
let app, base, prisma, billing, gateway, visa, mc, outsider, renewalRedirect = false, statusReads = 0;
const bankUrl = 'https://3ds.example.invalid/confirmation?capability=synthetic-private-value';
const buyer = { firstName: 'Payment', lastName: 'Reviewer', billingAddress1: 'Ulica 1', billingCity: 'Podgorica', billingPostcode: '81000', billingCountry: 'ME' };
const dto = () => ({ operationKey: randomUUID(), consent: true, acknowledgement: 'PAY_2_EUR' });
async function request(user, route, body, method = 'POST') {
  const r = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: 'Bearer ' + user.id } : {}) }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) });
  return { status: r.status, data: await r.json() };
}
async function hook(id, extra = {}, invalid = false) {
  const data = { ...transactions.get(id), result: 'OK', ...extra }; delete data.success; delete data.transactionStatus;
  const body = JSON.stringify(data), date = new Date().toUTCString(), contentType = 'application/json';
  const signature = createAllSecureSignature({ method: 'POST', requestUri: '/payments/allsecure/webhook', body, date, contentType, sharedSecret: config.ALLSECURE_SHARED_SECRET });
  const r = await fetch(base + '/payments/allsecure/webhook', { method: 'POST', headers: { 'Content-Type': contentType, Date: date, 'X-Signature': invalid ? 'bad' : signature }, body });
  return r.status;
}
async function createUser(email) {
  const artist = await prisma.artist.create({ data: { name: 'Live Reviewer', slug: 'live-' + randomUUID() } });
  const a = await prisma.artistAccount.create({ data: { artistId: artist.id, name: 'Live Reviewer', email } }); sessions.set(a.id, { id: a.id }); return a;
}
before(async () => {
  // This suite stresses payment locks/idempotency; existing suites cover the
  // independent shared admission limiter. Avoid consuming its minute budget.
  GuestProcessingGuard.prototype.canActivate = () => true;
  prisma = new PrismaService(); await prisma.$connect();
  await prisma.$executeRawUnsafe('TRUNCATE "Artist" CASCADE'); // Owned, disposable database asserted above.
  const audit = new AllSecureAuditService(prisma), boundary = new LiveVerificationGatewayService(prisma);
  gateway = new AllSecureGatewayService(audit, boundary);
  const clock = { now: () => new Date() };
  billing = new PremiumBillingService(prisma, gateway, audit, clock, { async sendSubscriptionBillingNotice(data) { mails.push(data); } });
  const cards = new PremiumCardService(prisma, gateway, audit, clock);
  const webhook = new AllSecureWebhookService(prisma, { async sendConfirmation(id) { mails.push({ purchase: id }); }, async sendFailure(id) { mails.push({ failed: id }); } }, audit, billing, cards);
  const checkout = new AllSecureCheckoutService(prisma, {}, gateway, audit);
  class TestApp {}
  Module({ controllers: [LiveVerificationController, PremiumBillingController, PremiumCardController, AllSecureCheckoutController, AllSecureWebhookController], providers: [
    { provide: PrismaService, useValue: prisma }, { provide: PremiumBillingService, useValue: billing }, { provide: PremiumCardService, useValue: cards },
    { provide: AllSecureCheckoutService, useValue: checkout }, { provide: AllSecureWebhookService, useValue: webhook }, { provide: AllSecureAuditService, useValue: audit },
    { provide: LiveVerificationGatewayService, useValue: boundary }, AllSecureWebhookGuard, ArtistAuthGuard, { provide: GuestProcessingGuard, useValue: { canActivate: () => true } },
    { provide: AuthService, useValue: { getAuthenticatedArtistUser(token) { if (!sessions.has(token)) throw new UnauthorizedException(); return sessions.get(token); } } }
  ] })(TestApp);
  app = await NestFactory.create(TestApp, { logger: false, rawBody: true });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })); await app.listen(0, '127.0.0.1'); base = await app.getUrl();
  global.fetch = async (input, init = {}) => {
    const u = new URL(String(input));
    if (u.origin === config.ALLSECURE_API_ORIGIN) {
      if (init.method === 'GET') { statusReads++; return Response.json(transactions.get(u.pathname.split('/').pop()) || { success: false }); }
      const p = JSON.parse(init.body); calls.push({ path: u.pathname, payload: p }); const uuid = randomUUID();
      assert.equal(init.headers['X-Signature'], createAllSecureSignature({ method: 'POST', requestUri: u.pathname, body: init.body, date: init.headers.Date, contentType: init.headers['Content-Type'], sharedSecret: config.ALLSECURE_SHARED_SECRET }));
      const removal = u.pathname.endsWith('/deregister');
      if (!removal) { assert.equal(p.amount, '2.00'); assert.equal(p.currency, 'EUR'); assert.equal(new URL(p.successUrl).pathname, '/placanje/provjera'); }
      transactions.set(p.merchantTransactionId, { success: true, transactionStatus: 'SUCCESS', merchantTransactionId: p.merchantTransactionId, uuid,
        transactionType: removal ? 'DEREGISTER' : 'DEBIT', ...(removal ? { referenceUuid: p.referenceUuid } : { amount: p.amount, currency: p.currency,
          returnData: { type: p.customer.email.startsWith('visa') ? 'visa' : 'mastercard', firstSixDigits: '411111', lastFourDigits: '1111' }, extraData: { authCode: 'ABC12300' } }) });
      if (renewalRedirect && p.transactionIndicator === 'RECURRING') {
        transactions.get(p.merchantTransactionId).transactionStatus = 'REDIRECT';
        transactions.get(p.merchantTransactionId).extraData.redirectUrl = bankUrl;
        return Response.json({ success: true, returnType: 'REDIRECT', uuid, redirectUrl: bankUrl });
      }
      return Response.json({ success: true, returnType: 'FINISHED', uuid });
    }
    if (u.origin === base) return nativeFetch(input, init);
    throw Error('Unexpected network access: blocked');
  };
  visa = await createUser('visa@example.invalid'); mc = await createUser('mc@example.invalid'); outsider = await createUser('outsider@example.invalid');
});
after(async () => { global.fetch = nativeFetch; await app?.close(); await prisma?.$disconnect(); });

test('configuration fails closed for mixed modes, workers, TEST mail and missing allowlist/credentials', () => {
  assert.equal(readLiveVerification(config).enabled, true);
  assert.equal(readLiveVerification({}).enabled, false);
  for (const patch of [{ ALLSECURE_LIVE_VERIFICATION_ENABLED: ' true ' }, { ALLSECURE_API_ORIGIN: 'https://asxgw.paymentsandbox.cloud' }, { ALLSECURE_API_ORIGIN: 'https://asxgw.com/' },
    { ALLSECURE_SANDBOX_ENABLED: 'true' }, { BILLING_WORKER_ENABLED: 'true' }, { BILLING_WORKER_ENABLED: undefined }, { PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED: 'true' },
    { EMAIL_TEST_RECIPIENT: 'copy@example.invalid' }, { PAYMENT_TEST_COPY_EMAIL: 'copy@example.invalid' }, { ALLSECURE_LIVE_VERIFICATION_EMAILS: '' },
    { ALLSECURE_LIVE_VERIFICATION_EMAILS: 'bad' }, { ALLSECURE_API_PASSWORD: '' }]) assert.throws(() => readLiveVerification({ ...config, ...patch }));
});
test('auth, allowlist, consent and untrusted pricing reject before writes or gateway calls', async () => {
  const n = await prisma.subscriptionPaymentAttempt.count();
  assert.equal((await request(null, '/artist-subscriptions/live-verification', undefined, 'GET')).status, 401);
  assert.equal((await request(outsider, '/artist-subscriptions/live-verification', undefined, 'GET')).status, 403);
  assert.equal((await request(outsider, '/artist-subscriptions/live-verification/premium', { ...dto(), cardStorageConsent: true })).status, 403);
  for (const patch of [{ amountCents: 1 }, { consent: false }, { cardStorageConsent: false }, { acknowledgement: 'sandbox' }])
    assert.equal((await request(visa, '/artist-subscriptions/live-verification/premium', { ...dto(), cardStorageConsent: true, ...patch })).status, 400);
  assert.equal((await request(visa, '/artist-subscriptions/billing/intents', { amountCents: 200, operationKey: randomUUID(), consent: true, cardStorageConsent: true })).status, 403);
  await assert.rejects(new PromotionPurchaseService(prisma).intent(visa.id, randomUUID()));
  await assert.rejects(billing.runDue());
  assert.equal(await prisma.subscriptionPaymentAttempt.count(), n); assert.equal(calls.length, 0);
});
test('VISA and Mastercard: initial 2 EUR, verified settlement, one recurring debit, receipt, Deregister', async () => {
  for (const a of [visa, mc]) {
    const initialBody = { ...dto(), cardStorageConsent: true };
    const initial = await request(a, '/artist-subscriptions/live-verification/premium', initialBody); assert.equal(initial.status, 201, JSON.stringify(initial));
    const id = initial.data.id;
    assert.equal((await request(a, '/artist-subscriptions/live-verification/premium', initialBody)).data.id, id);
    assert.equal((await request(outsider, `/payments/allsecure/premium/attempts/${id}/debit`, { consent: true, cardStorageConsent: true, termsVersion: merchant.paymentTermsVersion, transactionToken: 'synthetic', customer: buyer })).status, 404);
    const pay = () => request(a, `/payments/allsecure/premium/attempts/${id}/debit`, { consent: true, cardStorageConsent: true, termsVersion: merchant.paymentTermsVersion, transactionToken: 'synthetic', customer: buyer });
    const results = await Promise.all([pay(), pay()]); assert.deepEqual(results.map(x => x.status).sort(), [200, 409]);
    assert.equal(await hook(id, {}, true), 401); assert.equal(await hook(id, { amount: '9.00' }), 409);
    assert.equal(await hook(id), 200); assert.equal(await hook(id), 200);
    const paid = await billing.getAttempt(a.id, id); assert.equal(paid.status, 'PAID'); assert.equal(paid.receipt.sandbox, false); assert.equal(paid.receipt.authorizationCode, 'ABC123'); assert.equal(paid.receipt.amountCents, 200);
    const state = await request(a, '/artist-subscriptions/live-verification', undefined, 'GET'); assert.equal(state.data.canRenew, true);
    const renewals = await Promise.all([request(a, '/artist-subscriptions/live-verification/renewal', dto()), request(a, '/artist-subscriptions/live-verification/renewal', dto())]);
    assert(renewals.every(x => x.status === 201), JSON.stringify(renewals)); assert.equal(renewals[0].data.id, renewals[1].data.id);
    const renewalId = renewals[0].data.id;
    assert.equal((await request(a, '/artist-subscriptions/live-verification/renewal', dto())).data.id, renewalId);
    const renewal = await billing.getAttempt(a.id, renewalId); assert.equal(renewal.status, 'PAID'); assert.equal(renewal.receipt.amountCents, 200);
    const card = (await request(a, '/artist-subscriptions/live-verification', undefined, 'GET')).data.card;
    const removal = await request(a, '/artist-subscriptions/billing/card-removals', { operationKey: randomUUID(), consent: true, cardId: card.paymentMethod.id }); assert.equal(removal.status, 201, JSON.stringify(removal)); assert.equal(removal.data.status, 'SUCCEEDED');
    const final = (await request(a, '/artist-subscriptions/live-verification', undefined, 'GET')).data; assert.equal(final.canRenew, false); assert.equal(final.card.paymentMethod, null);
  }
  assert.equal(calls.filter(x => x.payload.transactionIndicator === 'INITIAL').length, 2);
  assert.equal(calls.filter(x => x.payload.transactionIndicator === 'RECURRING').length, 2);
  assert.equal(calls.filter(x => x.path.endsWith('/deregister')).length, 2);
  assert.equal(mails.filter(x => x.attemptKind === 'RECURRING').length, 2);
});
test('Generator 2 EUR grants exactly ten credits once, signed webhook only', async () => {
  const data = dto(); const first = await request(visa, '/artist-subscriptions/live-verification/generator', data); assert.equal(first.status, 201, JSON.stringify(first));
  assert.equal(first.data.amountCents, 200); assert.equal((await request(visa, '/artist-subscriptions/live-verification/generator', data)).data.id, first.data.id);
  assert.equal((await request(visa, '/artist-subscriptions/live-verification/generator', dto())).data.id, first.data.id);
  const id = first.data.id;
  const payment = await request(visa, `/payments/allsecure/generator/purchases/${id}/debit`, { consent: true, termsVersion: merchant.paymentTermsVersion, transactionToken: 'synthetic', customer: buyer });
  assert.equal(payment.status, 200, JSON.stringify(payment));
  assert.equal(await prisma.promotionCreditLedger.count({ where: { purchaseId: id } }), 0);
  assert.equal(await hook(id), 200); assert.equal(await hook(id), 200);
  const credits = await prisma.promotionCreditLedger.findMany({ where: { purchaseId: id } }); assert.equal(credits.length, 1); assert.equal(credits[0].credits, 10);
});
test('old sandbox references and orders cannot reach LIVE, including STATUS and Deregister', async () => {
  const n = calls.length;
  await assert.rejects(gateway.debit({ merchantTransactionId: randomUUID(), amount: '2.00', currency: 'EUR' }));
  await assert.rejects(gateway.status(randomUUID()));
  await assert.rejects(gateway.deregister({ merchantTransactionId: randomUUID(), referenceUuid: 'old-sandbox-reference' }));
  assert.equal(calls.length, n);
});
test('database price exception is limited to flagged rows, normal catalogue stays unchanged', async () => {
  const invoice = await prisma.subscriptionInvoice.findFirstOrThrow({ where: { subscription: { artistAccountId: visa.id } } });
  await assert.rejects(prisma.subscriptionInvoice.update({ where: { id: invoice.id }, data: { liveVerification: false } }));
  await assert.rejects(prisma.subscriptionInvoice.update({ where: { id: invoice.id }, data: { amountCents: 890 } }));
  const sub = await prisma.artistSubscription.findUniqueOrThrow({ where: { artistAccountId: visa.id } });
  await assert.rejects(prisma.artistSubscription.update({ where: { id: sub.id }, data: { liveVerification: false } }));
  await assert.rejects(billing.changeAmount(visa.id, 890));
  await assert.rejects(billing.setRenewal(visa.id, true));
  assert.equal(await billing.claimRenewal(visa.id), null);
  assert(require('../src/modules/portfolio-projects/portfolio-prices').premiumMonthlyAmounts.includes(890));
  assert(!require('../src/modules/portfolio-projects/portfolio-prices').premiumMonthlyAmounts.includes(200));
});
test('outbound boundary rejects tampered price even for a prepared owner-authorized LIVE order', async () => {
  const marker = await prisma.allSecureLog.findFirstOrThrow({ where: { operation: 'LIVE_VERIFICATION', product: 'GENERATOR_PACK', artistAccountId: visa.id, stage: 'RESERVED' } });
  const n = calls.length;
  await assert.rejects(gateway.debit({ merchantTransactionId: marker.correlationId, amount: '0.02', currency: 'EUR' }));
  await assert.rejects(gateway.debit({ merchantTransactionId: marker.correlationId, amount: '2.00', currency: 'USD' }));
  assert.equal(calls.length, n);
});

test('renewal redirect reaches the caller and an existing renewal resumes using STATUS only', async () => {
  const account = await createUser('redirect@example.invalid');
  const initial = await request(account, '/artist-subscriptions/live-verification/premium', { ...dto(), cardStorageConsent: true });
  assert.equal(initial.status, 201);
  assert.equal((await request(account, `/payments/allsecure/premium/attempts/${initial.data.id}/debit`, { consent: true, cardStorageConsent: true, termsVersion: merchant.paymentTermsVersion, transactionToken: 'synthetic', customer: buyer })).status, 200);
  assert.equal(await hook(initial.data.id), 200);
  renewalRedirect = true;
  const renewal = await request(account, '/artist-subscriptions/live-verification/renewal', dto());
  assert.equal(renewal.status, 201); assert.equal(renewal.data.status, 'PENDING'); assert.equal(renewal.data.redirectUrl, bankUrl);
  const id = renewal.data.id, route = `/artist-subscriptions/live-verification/renewal/${id}/continue`, body = { consent: true, acknowledgement: 'CONTINUE_EXISTING' };
  const debitCount = calls.length, readsBeforeAuth = statusReads;
  assert.equal((await request(null, route, body)).status, 401);
  assert.equal((await request(outsider, route, body)).status, 403);
  assert.equal((await request(mc, route, body)).status, 404);
  assert.equal((await request(account, route, { ...body, consent: false })).status, 400);
  assert.equal((await request(account, route, { ...body, amountCents: 200 })).status, 400);
  assert.equal((await request(account, `/artist-subscriptions/live-verification/renewal/${initial.data.id}/continue`, body)).status, 404);
  assert.equal(statusReads, readsBeforeAuth);
  const repeated = await request(account, '/artist-subscriptions/live-verification/renewal', dto()); assert.equal(repeated.data.id, id); assert.equal(calls.length, debitCount);
  const resumed = await request(account, route, body);
  assert.equal(resumed.status, 201); assert.equal(resumed.data.id, id); assert.equal(resumed.data.status, 'PENDING'); assert.equal(resumed.data.redirectUrl, bankUrl);
  const original = structuredClone(transactions.get(id));
  for (const patch of [{ uuid: randomUUID() }, { merchantTransactionId: randomUUID() }, { amount: '3.00' }, { currency: 'USD' }, { transactionType: 'REGISTER' }]) {
    transactions.set(id, { ...original, ...patch });
    const r = await request(account, route, body); assert([400, 409].includes(r.status), JSON.stringify({ patch, r })); assert.equal(r.data.redirectUrl, undefined);
  }
  for (const unsafe of ['http://bank.invalid', 'javascript:alert(1)', 'https://user:synthetic-secret@bank.invalid', '', 'x'.repeat(5000)]) {
    transactions.set(id, { ...original, extraData: { ...original.extraData, redirectUrl: unsafe } });
    const r = await request(account, route, body); assert.equal(r.status, 409); assert.equal(r.data.redirectUrl, undefined);
  }
  transactions.set(id, { ...original, success: false }); assert.equal((await request(account, route, body)).status, 409);
  transactions.set(id, { ...original, transactionStatus: 'PENDING' }); assert.equal((await request(account, route, body)).status, 409);
  transactions.set(id, original);
  assert((await Promise.all([request(account, route, body), request(account, route, body)])).every(x => x.data.redirectUrl === bankUrl));
  assert.equal(calls.length, debitCount); assert.equal((await prisma.subscriptionPaymentAttempt.findUniqueOrThrow({ where: { id } })).status, 'PENDING');
  const auditRows = await prisma.allSecureLog.findMany({ where: { artistAccountId: account.id } }); assert(!JSON.stringify(auditRows).includes('synthetic-private-value'));
  transactions.set(id, { ...original, transactionStatus: 'SUCCESS' });
  const complete = await request(account, route, body); assert.equal(complete.data.status, 'PAID'); assert.equal(complete.data.redirectUrl, undefined);
  const readsAfterPaid = statusReads; assert.equal((await request(account, route, body)).data.status, 'PAID'); assert.equal(statusReads, readsAfterPaid); assert.equal(calls.length, debitCount);
});


test('operator-prepared new verification round preserves old history and permits a new INITIAL, renewal and Deregister', async () => {
  renewalRedirect = false;
  const previousAttempts = await prisma.subscriptionPaymentAttempt.findMany({ where: { invoice: { subscription: { artistAccountId: visa.id } } } });
  const previousPurchases = await prisma.portfolioPurchase.count({ where: { artistAccountId: visa.id } });
  const subscription = await prisma.artistSubscription.findUniqueOrThrow({ where: { artistAccountId: visa.id } });
  assert(await prisma.subscriptionCardRemoval.findFirst({ where: { subscriptionId: subscription.id, referenceUuid: subscription.registeredTransactionId, status: 'SUCCEEDED' } }));
  await prisma.$transaction(async tx => {
    await tx.artistSubscription.update({ where: { id: subscription.id }, data: { plan: 'BASIC', status: 'ACTIVE', provider: null,
      registeredTransactionId: null, monthlyAmountCents: null, pendingAmountCents: null, currentPeriodStart: new Date(), currentPeriodEnd: null,
      cancelAtPeriodEnd: false, canceledAt: null, nextBillingDate: null, renewalAnchorDay: null, suspendedAt: null, graceUntil: null,
      recurringConsentAt: null, recurringConsentVersion: null, billingCustomer: null } });
    await tx.allSecureLog.create({ data: { correlationId: randomUUID(), environment: 'test', sandbox: false, direction: 'INTERNAL',
      operation: 'LIVE_VERIFICATION_RECOVERY', stage: 'ROUND_RESET', artistAccountId: visa.id, product: 'PREMIUM', amountCents: 200, currency: 'EUR' } });
  });
  const state = (await request(visa, '/artist-subscriptions/live-verification', undefined, 'GET')).data;
  assert.equal(state.canStartPremium, true); assert.equal(state.canRenew, false); assert.equal(state.operations.length, 0); assert.equal(state.card.paymentMethod, null);
  assert.deepEqual(await prisma.subscriptionPaymentAttempt.findMany({ where: { id: { in: previousAttempts.map(x => x.id) } } }), previousAttempts);
  assert.equal(await prisma.portfolioPurchase.count({ where: { artistAccountId: visa.id } }), previousPurchases);
  const fresh = await request(visa, '/artist-subscriptions/live-verification/premium', { ...dto(), cardStorageConsent: true });
  assert.equal(fresh.status, 201); assert(!previousAttempts.some(x => x.id === fresh.data.id));
  assert.equal((await request(visa, `/payments/allsecure/premium/attempts/${fresh.data.id}/debit`, { consent: true, cardStorageConsent: true, termsVersion: merchant.paymentTermsVersion, transactionToken: 'synthetic', customer: buyer })).status, 200);
  assert.equal(await hook(fresh.data.id), 200);
  const beforeRenewal = (await request(visa, '/artist-subscriptions/live-verification', undefined, 'GET')).data;
  assert.equal(beforeRenewal.canStartPremium, false); assert.equal(beforeRenewal.canRenew, true);
  const renewed = await request(visa, '/artist-subscriptions/live-verification/renewal', dto());
  assert.equal(renewed.status, 201); assert.equal(renewed.data.status, 'PAID');
  const removal = await request(visa, '/artist-subscriptions/billing/card-removals', { operationKey: randomUUID(), consent: true, cardId: beforeRenewal.card.paymentMethod.id });
  assert.equal(removal.status, 201); assert.equal(removal.data.status, 'SUCCEEDED');
  assert.equal((await request(outsider, '/artist-subscriptions/live-verification', undefined, 'GET')).status, 403);
});
