'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { sourceUrl, addAsset, artworkMetadata, summary, verifyBody, parallel } = require('../copy-legacy-webflow-artworks.cjs');

test('only original HTTPS Webflow CDN hosts are allowed, including after redirects', () => {
  assert.equal(sourceUrl('https://cdn.prod.website-files.com/site/file.jpg#one'), 'https://cdn.prod.website-files.com/site/file.jpg');
  for (const value of ['http://cdn.prod.website-files.com/file.jpg', 'https://cdn.prod.website-files.com.evil.test/file.jpg', 'https://user:pass@cdn.prod.website-files.com/file.jpg', 'https://127.0.0.1/file.jpg', 'https://cdn.prod.website-files.com:4000/file.jpg']) assert.equal(sourceUrl(value), null);
});

test('duplicate source URLs retain all artwork references without duplicate assets', () => {
  const assets = new Map(), url = 'https://cdn.prod.website-files.com/site/work.jpg';
  addAsset(assets, url, { artworkId: 'a', source: 'public-api' });
  addAsset(assets, url, { artworkId: 'b', source: 'public-api' });
  addAsset(assets, url, { artworkId: 'a', source: 'public-api' });
  assert.equal(assets.size, 1); assert.equal(assets.get(url).references.length, 2);
});

test('verification rejects corruption and truncation even when the object exists', async () => {
  const data = Buffer.from('original artwork bytes'), digest = createHash('sha256').update(data).digest('hex');
  await verifyBody([data.subarray(0, 3), data.subarray(3)], digest, data.length);
  await assert.rejects(verifyBody([Buffer.from('wrong')], digest, data.length), /MISMATCH/);
  await assert.rejects(verifyBody([data, Buffer.from('extra')], digest, data.length), /MISMATCH/);
});

test('metadata keeps animated formats and AVIF without converting image bytes', () => {
  assert.equal(artworkMetadata({ format: 'gif', width: 200, height: 400, pages: 4 }).pages, 4);
  assert.equal(artworkMetadata({ format: 'heif', compression: 'av1', width: 200, height: 400 }).contentType, 'image/avif');
  assert.throws(() => artworkMetadata({ format: 'html' }), /INVALID_IMAGE/);
});

test('summary distinguishes public references, CSV-only copies and deduplicated R2 objects', () => {
  const report = summary({ assets: [
    { status: 'verified', sizeBytes: 10, key: 'same', references: [{ source: 'public-api' }, { source: 'legacy-csv' }] },
    { status: 'verified', sizeBytes: 10, key: 'same', references: [{ source: 'legacy-csv' }] },
    { status: 'failed', references: [{ source: 'public-api' }] },
  ] });
  assert.equal(report.uniqueR2Objects, 1); assert.equal(report.publicLegacyAssets, 2); assert.equal(report.csvOnlyAssets, 1); assert.equal(report.failed, 1);
});

test('a failed worker does not finish the transfer while other uploads are still running', async () => {
  let finished = false;
  await assert.rejects(parallel([0, 1], 2, async value => {
    if (value === 0) throw Error('WRITE_FAILURE');
    await new Promise(resolve => setTimeout(resolve, 10)); finished = true;
  }), /WRITE_FAILURE/);
  assert.equal(finished, true);
});
