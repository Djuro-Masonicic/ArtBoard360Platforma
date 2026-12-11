// Isolated synthetic tests: no env files, database, gateway or email calls.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { EventEmitter } = require('node:events');
Object.assign(process.env, {
  NODE_ENV: 'test', APP_ENV: 'test', DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/unused',
  R2_ACCOUNT_ID: 'unused', R2_ACCESS_KEY_ID: 'unused', R2_SECRET_ACCESS_KEY: 'unused', R2_BUCKET_NAME: 'unused', R2_PUBLIC_URL: 'https://storage.invalid',
  ADMIN_AUTH_SECRET: 'isolated-admin-secret', ALLSECURE_SANDBOX_ENABLED: 'true',
  ALLSECURE_API_ORIGIN: 'https://asxgw.paymentsandbox.cloud', ALLSECURE_API_KEY: 'isolated-api-key',
  ALLSECURE_API_USERNAME: 'isolated-username', ALLSECURE_API_PASSWORD: 'isolated-password', ALLSECURE_SHARED_SECRET: 'isolated-shared-secret',
});
require('ts-node').register({ project: path.join(__dirname, '../tsconfig.json'), transpileOnly: true });
require('reflect-metadata');
const { sanitizeAllSecureJson, sanitizeAllSecureBody } = require('../src/modules/payments/allsecure-log-sanitizer');
const { AllSecureAuditService } = require('../src/modules/payments/allsecure-audit.service');
const { AllSecureAuditMiddleware } = require('../src/modules/payments/allsecure-audit.middleware');
const { AllSecureGatewayService } = require('../src/modules/payments/allsecure-gateway.service');
const { AllSecureWebhookGuard } = require('../src/modules/payments/allsecure-webhook.guard');
const { createAllSecureSignature } = require('../src/modules/payments/allsecure-signature');
const { createHash } = require('node:crypto');
const id = '00000000-0000-4000-8000-000000000001';
const card = { type: 'visa', cardNumber: '4111111111111111', cvv: '123', firstSixDigits: '411111', lastFourDigits: '1111', expiry: '12/2099' };
const response = { success: true, uuid: 'synthetic-gateway-id', transactionStatus: 'SUCCESS', transactionType: 'DEBIT',
  returnData: { creditcardData: card }, extraData: { authCode: '001234', authorizationCode: '001234', adapterDetails: { result: 'APPROVED', unknownFlag: true, absent: null } },
  errors: [{ code: 'TEST_CODE', message: 'Synthetic provider description', adapterMessage: 'More details' }] };
function setup() {
  const rows = [];
  const audit = new AllSecureAuditService({ allSecureLog: { create: async ({ data }) => { rows.push(data); return { id }; } } });
  return { audit, rows, gateway: new AllSecureGatewayService(audit) };
}

function signedWebhook(value) {
  const body = Buffer.from(JSON.stringify(value, null, 2));
  const date = new Date().toUTCString(), contentType = 'application/json';
  const request = { method: 'POST', originalUrl: '/payments/allsecure/webhook', rawBody: body,
    // Deliberately omit connector fields from the parsed body: the capture must
    // use the actual signed bytes, not a normalized request object.
    body: { merchantTransactionId: id }, headers: { 'content-type': contentType, 'x-date': date } };
  request.headers['x-signature'] = createAllSecureSignature({ method: request.method,
    requestUri: request.originalUrl, body, date, contentType, sharedSecret: process.env.ALLSECURE_SHARED_SECRET });
  return { request, context: { switchToHttp: () => ({ getRequest: () => request }) } };
}

test('verified webhook captures signed raw JSON with unnormalized auth fields and unknown connector data', async () => {
  const { audit, rows } = setup(), guard = new AllSecureWebhookGuard(audit);
  const value = { ...response, merchantTransactionId: id, referenceId: 'private-reference',
    extraData: { authCode: '001234', ConnectorTxID3: 'ABC12300-extra', connectorExtension: { flags: [false, null, 7], unexpectedKey: 'provider-value' } },
    resultDetails: { ConnectorTxID3: 'XYZ98700' }, customer: { email: 'fixture@example.invalid' } };
  const { request, context } = signedWebhook(value), before = Buffer.from(request.rawBody);
  await audit.run(async () => assert.equal(await guard.canActivate(context), true));
  const captured = rows.find(row => row.operation === 'WEBHOOK' && row.stage === 'RAW_PAYLOAD');
  assert(captured); assert.equal(captured.signatureVerified, true);
  assert.equal(captured.requestData.extraData.authCode, '001234');
  assert.equal(captured.requestData.extraData.ConnectorTxID3, 'ABC12300-extra');
  assert.equal(captured.requestData.resultDetails.ConnectorTxID3, 'XYZ98700');
  assert.deepEqual(captured.requestData.extraData.connectorExtension.flags, [false, null, 7]);
  assert.equal(captured.requestData.extraData.connectorExtension.unexpectedKey, 'provider-value');
  assert.equal(captured.requestData.customer.email, 'fixture@example.invalid');
  assert.equal(captured.requestData.returnData.creditcardData.cardNumber, '411111******1111');
  assert.equal(captured.requestData.returnData.creditcardData.cvv, '[REDACTED]');
  assert.equal(captured.requestData.referenceId, '[REDACTED]');
  assert.equal(captured.metadata.bodySource, 'rawBody');
  assert.equal(captured.metadata.payloadFormat, 'sanitized_json');
  assert.equal(captured.metadata.redacted, true);
  assert.equal(captured.metadata.byteLength, before.length);
  assert.equal(captured.metadata.bodySha256, createHash('sha256').update(before).digest('hex'));
  assert.deepEqual(request.rawBody, before);
  assert.equal(captured.correlationId, rows.find(row => row.stage === 'SIGNATURE_VERIFIED').correlationId);
  assert(!JSON.stringify(rows).includes(card.cardNumber));
  assert(!JSON.stringify(rows).includes('private-reference'));
});

test('raw webhook capture distinguishes missing, null and empty authorization fields without inventing values', async () => {
  for (const extraData of [{}, { authCode: null }, { authCode: '' }]) {
    const { audit, rows } = setup(), guard = new AllSecureWebhookGuard(audit);
    const { context } = signedWebhook({ result: 'OK', merchantTransactionId: id, extraData });
    await audit.run(async () => assert.equal(await guard.canActivate(context), true));
    const captured = rows.find(row => row.stage === 'RAW_PAYLOAD');
    assert.deepEqual(JSON.parse(JSON.stringify(captured.requestData.extraData)), extraData);
  }
});

test('invalid webhook signature cannot produce a verified raw-payload record', async () => {
  const { audit, rows } = setup(), guard = new AllSecureWebhookGuard(audit);
  const { request, context } = signedWebhook(response);
  request.rawBody = Buffer.from(JSON.stringify({ ...response, extraData: { authCode: 'TAMPER' } }));
  await audit.run(async () => assert.rejects(() => guard.canActivate(context), /potpis/));
  assert.equal(rows.some(row => row.stage === 'RAW_PAYLOAD'), false);
  assert.equal(rows.find(row => row.stage === 'REJECTED').signatureVerified, false);
});
test('keeps complete provider JSON structure, primitive arrays, nulls and authorization details', () => {
  const safe = sanitizeAllSecureJson({ ...response, extra: { items: [false, null, 5, 'message', { adapterField: 'value' }] } });
  assert.equal(safe.transactionStatus, 'SUCCESS');
  assert.equal(safe.extraData.authCode, '001234');
  assert.equal(safe.extraData.authorizationCode, '001234');
  assert.equal(safe.extraData.adapterDetails.absent, null);
  assert.equal(safe.errors[0].message, 'Synthetic provider description');
  assert.deepEqual(JSON.parse(JSON.stringify(safe.extra.items)), [false, null, 5, 'message', { adapterField: 'value' }]);
  assert.equal(safe.returnData.creditcardData.cardNumber, '411111******1111');
  assert.equal(safe.returnData.creditcardData.firstSixDigits, '411111');
  assert.equal(safe.returnData.creditcardData.lastFourDigits, '1111');
  for (const key of ['cvv', 'expiry']) assert.equal(safe.returnData.creditcardData[key], '[REDACTED]');
});
test('redacts credentials and card data at every depth, in echoes, headers, URLs and embedded JSON', () => {
  const input = { transactionToken: 'private-transaction-token', note: 'echo private-transaction-token',
    header: { Authorization: 'Basic dXNlcjpwYXNz', 'X-Signature': 'private-signature', Cookie: 'private-cookie', 'set-cookie': ['private-set-cookie'], 'X-Portfolio-Delivery': 'private-delivery' },
    nested: [{ 'C-V-V': '123', PAN: 4111111111111111, secret: 'private-secret', note: 'private-secret' }],
    message: 'Bank https://example.invalid/private?token=access#capability declined 4111 1111 1111 1111',
    returnData: card, rawArray: [4111111111111111], encoded: JSON.stringify({ cvc: '123', token: 'embedded-token', message: 'echo embedded-token' }) };
  const serialized = JSON.stringify(sanitizeAllSecureJson(input));
  for (const forbidden of ['private-transaction-token', 'dXNlcjpwYXNz', 'private-signature', 'private-cookie', 'private-set-cookie', 'private-delivery', 'private-secret', '4111111111111111', '4111 1111', '/private', 'token=access', 'capability', 'embedded-token', '12/2099']) assert(!serialized.includes(forbidden), forbidden);
  assert(!serialized.includes('"123"'));
  assert(serialized.includes('001234') === false);
  const malformed = sanitizeAllSecureJson({ firstSixDigits: card.cardNumber, lastFourDigits: card.cardNumber });
  assert.equal(malformed.firstSixDigits, '[REDACTED]'); assert.equal(malformed.lastFourDigits, '[REDACTED]');
});
test('limits large/cyclic/untrusted input explicitly and hashes non-JSON bodies', () => {
  const circular = {}; circular.self = circular;
  assert.equal(sanitizeAllSecureJson(circular).self, '[CIRCULAR]');
  assert(sanitizeAllSecureJson('x'.repeat(70000)).endsWith('[TRUNCATED]'));
  assert(JSON.stringify(sanitizeAllSecureJson(Array(1200).fill(false))).includes('TRUNCATED_ARRAY'));
  const payload = Object.fromEntries(Array.from({ length: 1200 }, (_, i) => [i, 'x'.repeat(1000)]));
  assert(JSON.stringify(sanitizeAllSecureJson(payload)).length < 280000);
  const nonJson = sanitizeAllSecureBody('<html>private-body</html>');
  assert.equal(nonJson.body, '[OMITTED_NON_JSON]'); assert.equal(nonJson.bodySha256.length, 64);
  assert(!JSON.stringify(nonJson).includes('private-body'));
  assert.equal(sanitizeAllSecureBody('OK'), 'OK');
  const before = JSON.stringify(response); sanitizeAllSecureJson(response); assert.equal(JSON.stringify(response), before);
});
test('DEBIT and STATUS record detailed sanitized messages and HTTP headers without changing gateway behavior', async () => {
  const originalFetch = global.fetch, { audit, rows, gateway } = setup();
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify(response), { headers: { 'content-type': 'application/json', 'x-request-id': 'provider-request-id', 'set-cookie': 'do-not-log-cookie' } });
  };
  try {
    const result = await gateway.debit({ merchantTransactionId: id, amount: '4.90', currency: 'EUR', transactionToken: 'private-transaction-token' });
    const status = await gateway.status(id);
    assert.equal(result.success, true); assert.equal(status.extraData.authCode, '001234');
    assert.equal(calls.length, 2); assert.equal(calls[0].options.method, 'POST'); assert.equal(calls[1].options.method, 'GET');
    assert(JSON.parse(calls[0].options.body).transactionToken === 'private-transaction-token');
    for (const operation of ['DEBIT', 'STATUS']) {
      const request = rows.find(r => r.operation === operation && r.stage === 'REQUEST');
      const reply = rows.find(r => r.operation === operation && r.stage === 'RESPONSE');
      assert.equal(reply.responseData.extraData.authCode, '001234'); assert.equal(reply.responseData.transactionStatus, 'SUCCESS');
      assert.equal(reply.metadata.responseHeaders['x-request-id'], 'provider-request-id');
      assert.equal(reply.metadata.responseHeaders['set-cookie'], '[REDACTED]');
      assert.equal(reply.httpStatus, 200); assert(reply.durationMs >= 0);
      assert.equal(request.metadata.requestHeaders.Authorization, '[REDACTED]');
      assert.equal(request.correlationId, reply.correlationId);
    }
    const logs = JSON.stringify(rows);
    for (const forbidden of ['isolated-api-key', 'isolated-password', 'private-transaction-token', 'do-not-log-cookie', card.cardNumber]) assert(!logs.includes(forbidden), forbidden);
  } finally { global.fetch = originalFetch; }
});
test('STATUS records malformed JSON, HTTP failures and network errors with no debit retry', async () => {
  const originalFetch = global.fetch;
  try {
    for (const kind of ['json', 'http', 'network', 'timeout']) {
      const { rows, gateway } = setup(); let calls = 0;
      global.fetch = async () => {
        calls++;
        if (kind === 'timeout') throw Object.assign(new Error('secret timeout'), { name: 'TimeoutError' });
        if (kind === 'network') throw Object.assign(new Error('secret network error'), { cause: { code: 'ENOTFOUND' } });
        return new Response(kind === 'json' ? '<html>secret body</html>' : JSON.stringify({ errors: [{ message: 'Unavailable' }] }), { status: 503 });
      };
      await assert.rejects(() => gateway.status(id)); assert.equal(calls, 1);
      const error = rows.find(r => r.stage === 'ERROR'); assert(error); assert(error.durationMs >= 0);
      if (kind === 'network') assert.equal(error.errorCode, 'ENOTFOUND');
      else if (kind === 'timeout') assert.equal(error.errorCode, 'GATEWAY_TIMEOUT');
      else assert.equal(rows.find(r => r.stage === 'RESPONSE').httpStatus, 503);
      if (kind === 'json') assert.equal(rows.find(r => r.stage === 'RESPONSE').responseData.body, '[OMITTED_NON_JSON]');
      assert(!JSON.stringify(rows).includes('secret body')); assert(!JSON.stringify(rows).includes('secret network error'));
    }
  } finally { global.fetch = originalFetch; }
});
test('middleware captures the final parsed request and serialized response, without changing either', async () => {
  const { audit, rows } = setup(), middleware = new AllSecureAuditMiddleware(audit);
  const request = { method: 'POST', originalUrl: '/payments/allsecure/webhook', headers: { 'x-signature': 'private-signature', 'content-type': 'application/json' } };
  const reply = Object.assign(new EventEmitter(), { statusCode: 200, writableFinished: true, getHeaders: () => ({ 'content-type': 'text/plain', 'set-cookie': 'private-cookie' }),
    send(body) { this.sent = body; this.emit('finish'); return this; } });
  await new Promise((resolve, reject) => {
    middleware.use(request, reply, () => {
      try {
        request.body = { merchantTransactionId: id, ...response }; request.rawBody = Buffer.from(JSON.stringify(request.body));
        reply.send('OK'); resolve();
      } catch (error) { reject(error); }
    });
  });
  const done = rows.find(r => r.stage === 'HTTP_COMPLETED'); assert(done);
  assert.equal(reply.sent, 'OK'); assert.equal(request.body.returnData.creditcardData.cardNumber, card.cardNumber);
  assert.equal(done.requestData.extraData.authCode, '001234'); assert.equal(done.responseData, 'OK');
  assert.equal(done.metadata.bodySha256.length, 64); assert.equal(done.metadata.responseHeaders['set-cookie'], '[REDACTED]');
  assert.equal(done.metadata.requestHeaders['x-signature'], '[REDACTED]');
  assert(!JSON.stringify(rows).includes(card.cardNumber));
});
test('middleware records rejected checkout JSON responses and masks delivery/session credentials', async () => {
  const { audit, rows } = setup(), middleware = new AllSecureAuditMiddleware(audit);
  const request = { method: 'POST', originalUrl: `/payments/allsecure/purchases/${id}/debit`,
    headers: { authorization: 'Bearer private-session', 'x-portfolio-delivery': 'private-access' } };
  const sent = JSON.stringify({ statusCode: 400, message: ['consent must be true'], transactionToken: 'private-token' });
  const reply = Object.assign(new EventEmitter(), { statusCode: 400, writableFinished: true, getHeaders: () => ({ 'content-type': 'application/json' }),
    send(body) { this.sent = body; this.emit('finish'); return this; } });
  await new Promise(resolve => middleware.use(request, reply, () => {
    request.body = { transactionToken: 'private-token', consent: false }; reply.send(sent); resolve();
  }));
  const done = rows.find(r => r.stage === 'HTTP_COMPLETED');
  assert.equal(reply.sent, sent); assert.equal(done.httpStatus, 400);
  assert.deepEqual(done.responseData.message, ['consent must be true']);
  assert.equal(done.responseData.transactionToken, '[REDACTED]');
  assert.equal(done.requestData.consent, false);
  for (const secret of ['private-session', 'private-access', 'private-token']) assert(!JSON.stringify(rows).includes(secret));
});
