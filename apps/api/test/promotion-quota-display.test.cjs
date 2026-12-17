const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildSync } = require('esbuild');
const { quotaPresentation } = require('../../../packages/promotion-renderer/quota.cjs');
const compiled = buildSync({ entryPoints: [require.resolve('../src/modules/promotions/promotion.access.ts')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text;
const api = { exports: {} }; new Function('module', 'exports', compiled)(api, api.exports);
const base = { plan: 'PREMIUM', used: 10, reserved: 0, limit: 10, purchased: 30, purchasedTotal: 30, purchasedUsed: 0, purchasedReserved: 0 };
test('Each purchased pack starts at zero and advances independently of the monthly quota', () => {
  for (let used = 0; used <= 30; used++) {
    const quota = quotaPresentation({ ...base, purchasedUsed: used, purchased: 30 - used });
    assert.equal(quota.usedN, used === 30 ? 10 : used % 10);
    assert.equal(quota.limitN, 10);
    assert.equal(quota.segs.filter(s => s.bg.startsWith('linear-gradient')).length, quota.usedN);
    assert.match(quota.counterLine, /^Kupljeni set:/);
  }
});
test('A further purchase resets an exhausted pack without changing real usage', () => {
  const usage = { ...base, purchasedUsed: 30, purchased: 10, purchasedTotal: 40 };
  assert.equal(quotaPresentation(usage).usedN, 0);
  assert.equal(usage.used, 10); assert.equal(usage.purchasedUsed, 30); assert.equal(usage.purchased, 10);
});
test('Included quota remains visible until actually exhausted and returns on renewal', () => {
  assert.equal(quotaPresentation({ ...base, used: 9, reserved: 1 }).usedN, 9);
  const renewed = quotaPresentation({ ...base, used: 0, purchasedUsed: 1, purchased: 29 });
  assert.equal(renewed.usedN, 0); assert.match(renewed.counterLine, /^Instagram objave:/);
  const free = quotaPresentation({ ...base, plan: 'FREE', limit: 1, used: 1, purchased: 9, purchasedTotal: 10, purchasedUsed: 1 });
  assert.equal(free.limitN, 10); assert.equal(free.usedN, 1);
});
test('Queued and failed jobs do not appear as successful consumed exports', () => {
  const processing = quotaPresentation({ ...base, purchased: 28, purchasedUsed: 1, purchasedReserved: 1 });
  assert.equal(processing.usedN, 1); assert.match(processing.counterLine, /1 u obradi/);
  const released = quotaPresentation({ ...base, purchased: 29, purchasedUsed: 1 });
  assert.equal(released.usedN, 1); assert.doesNotMatch(released.counterLine, /u obradi/);
});
test('Older API balances still display the correct active pack', () => {
  for (const [purchased, expected] of [[30, 0], [29, 1], [20, 0], [11, 9], [10, 0], [1, 9]]) {
    const v = quotaPresentation({ plan: 'PREMIUM', used: 10, limit: 10, purchased });
    assert.equal(v.usedN, expected);
  }
});
test('API exposes confirmed and reserved paid usage without resetting the account balance', async () => {
  const tx = {
    promotionGeneration: { groupBy: async () => [
      { kind: 'FREE', status: 'READY', _count: { _all: 1 } },
      { kind: 'PAID', status: 'READY', _count: { _all: 11 } },
      { kind: 'PAID', status: 'PROCESSING', _count: { _all: 1 } },
    ] },
    promotionCreditLedger: { aggregate: async () => ({ _sum: { credits: 30 } }) },
  };
  const usage = await api.exports.promotionUsage(tx, 'fixture-owner', null);
  assert.equal(usage.purchased, 18); assert.equal(usage.remaining, 18);
  assert.equal(usage.purchasedTotal, 30); assert.equal(usage.purchasedUsed, 11); assert.equal(usage.purchasedReserved, 1);
  assert.equal(quotaPresentation(usage).usedN, 1);
});
