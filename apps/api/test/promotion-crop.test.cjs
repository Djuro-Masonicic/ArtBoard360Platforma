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
const {promotionEditorConfig}=require('../../web/lib/promotions');
function config(crop, panorama) { return { artworkIds: [id], template: panorama ? 9 : 0, version: 0, color: 'light', language: 'ME', name: 'Artist', instagram: '', title: null, description: '', signature: 'instagram', ...(panorama ? { panoramaCrop: crop } : { artworkEdits: [{ artworkId: id, crop }] }) }; }
test('opening an old editable draft upgrades contain to cover without changing its stored snapshot',()=>{
 const old=config({fit:'contain',zoom:1,x:45,y:7},false),before=JSON.stringify(old);
 const opened=promotionEditorConfig(old);
 assert.deepEqual(opened.artworkEdits[0].crop,{fit:'cover',zoom:1,x:45,y:7,fitVersion:1});
 assert.equal(JSON.stringify(old),before);
 assert.equal(promotionEditorConfig(opened),opened);
 const r=require('@artboard/promotion-renderer');
 const historical=r.configFromState(r.initialState(old,source,{plan:'FREE',limit:1,used:0,remaining:1}),source);
 assert.equal(historical.artworkEdits[0].crop.fit,'contain');
});
test('all newly chosen fits survive draft validation, serialization and reopening',()=>{
 const r=require('@artboard/promotion-renderer');
 for(const fit of ['contain','cover','layout']){
  const c=config({fit,zoom:1.3,x:45,y:7,fitVersion:1},false);
  assert.deepEqual(validateSync(plainToInstance(SavePromotionDto,{config:c,revision:0})),[]);
  const serialized=r.configFromState(r.initialState(c,source,{plan:'FREE',limit:1,used:0,remaining:1}),source);
  const saved=service.config(serialized,source);
  assert.deepEqual(promotionEditorConfig(saved).artworkEdits[0].crop,c.artworkEdits[0].crop);
  const unversioned=config({fit,zoom:1.3,x:45,y:7},false);
  assert.equal(r.contentKey(c,source),r.contentKey(unversioned,source),'UI choice metadata must not create a separate paid generation');
 }
 for(const fitVersion of [0,2,'1']){
  const c=config({fit:'contain',zoom:1,x:50,y:50,fitVersion},false);
  assert(validateSync(plainToInstance(SavePromotionDto,{config:c,revision:0})).length);
  assert.throws(()=>service.config(c,source),/Provjeri kadar rada/);
 }
});
test('template fit is saved explicitly for artwork and cannot leak into Panorama',()=>{
  const crop={fit:'layout',zoom:1,x:50,y:50},c=config(crop,false);
  assert.deepEqual(validateSync(plainToInstance(SavePromotionDto,{config:c,revision:0})),[]);
  assert.deepEqual(service.config(c,source).artworkEdits[0].crop,crop);
  const r=require('@artboard/promotion-renderer');
  const roundTrip=r.configFromState(r.initialState(c,source,{plan:'FREE',limit:1,used:0,remaining:1}),source);
  assert.deepEqual(roundTrip.artworkEdits[0].crop,crop);
  assert.notEqual(r.configKey(c),r.configKey(config({...crop,fit:'cover'},false)));
  assert.notEqual(r.configKey(c),r.configKey({...c,artworkEdits:[]}));
  const panorama=config(crop,true);
  assert(validateSync(plainToInstance(SavePromotionDto,{config:panorama,revision:0})).length);
  assert.throws(()=>service.config(panorama,source),/Provjeri kadar Panorame/);
});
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
