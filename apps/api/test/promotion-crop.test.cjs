// Pure validation only: no Prisma calls, storage, rendering workers or network.
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
Object.assign(process.env, { NODE_ENV: 'test', APP_ENV: 'test', DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/unused',
  R2_ACCOUNT_ID: 'unused', R2_ACCESS_KEY_ID: 'unused', R2_SECRET_ACCESS_KEY: 'unused', R2_BUCKET_NAME: 'unused',
  R2_PUBLIC_URL: 'https://storage.invalid', ADMIN_AUTH_SECRET: 'isolated-crop-validation', SITE_BASE_URL: 'https://example.invalid', RESEND_API_KEY: '' });
require('ts-node').register({ project: path.join(__dirname, '../tsconfig.json'), transpileOnly: true }); require('reflect-metadata');
const { plainToInstance } = require('class-transformer'), { validateSync } = require('class-validator');
const { SavePromotionDto } = require('../src/modules/promotions/promotions.dto');
const { PromotionsService } = require('../src/modules/promotions/promotions.service');
const service = new PromotionsService({}, {}, {}), id = '00000000-0000-4000-8000-000000000001';
const source = { name: 'Artist', avatar: null, works: [{ id, title: 'Artwork', imageUrl: 'https://example.invalid/image.png' }] };
function config(crop, panorama) { return { artworkIds: [id], template: panorama ? 9 : 0, version: 0, color: 'light', language: 'ME', name: 'Artist', instagram: '', title: null, description: '', signature: 'instagram', ...(panorama ? { panoramaCrop: crop } : { artworkEdits: [{ artworkId: id, crop }] }) }; }
for (const panorama of [false, true]) {
  test(`${panorama ? 'Panorama' : 'Artwork'} accepts and preserves the full QR crop range`, () => {
    for (const crop of [{ fit: 'cover', zoom: 6, x: -100, y: 200 }, { fit: 'contain', zoom: 0.25, x: 200, y: -100 }, { fit: 'cover', zoom: 5.5, x: -80, y: 180 }]) {
      const c = config(crop, panorama);
      assert.deepEqual(validateSync(plainToInstance(SavePromotionDto, { config: c, revision: 0 })), []);
      const saved = service.config(c, source);
      assert.deepEqual(panorama ? saved.panoramaCrop : saved.artworkEdits[0].crop, crop);
    }
  });
  test(`${panorama ? 'Panorama' : 'Artwork'} rejects out-of-range and non-finite crop values`, () => {
    for (const patch of [{ zoom: 6.01 }, { zoom: 0.24 }, { x: -101 }, { x: 201 }, { y: -101 }, { y: 201 }, { zoom: NaN }, { x: Infinity }]) {
      const c = config({ fit: 'cover', zoom: 1, x: 50, y: 50, ...patch }, panorama);
      assert(validateSync(plainToInstance(SavePromotionDto, { config: c, revision: 0 })).length);
      assert.throws(() => service.config(c, source), /Provjeri kadar/);
    }
  });
}
