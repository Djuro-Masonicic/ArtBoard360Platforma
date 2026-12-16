// Isolated HTTP + real PDF renderer. No database, storage writes, email or bank.
const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
Object.assign(process.env, { NODE_ENV:'test', DATABASE_URL:'postgresql://unused@127.0.0.1:1/unused', DIRECT_URL:'postgresql://unused@127.0.0.1:1/unused', R2_ACCOUNT_ID:'unused', R2_ACCESS_KEY_ID:'unused', R2_SECRET_ACCESS_KEY:'unused', R2_BUCKET_NAME:'unused', R2_PUBLIC_URL:'https://storage.invalid', ADMIN_AUTH_SECRET:'isolated-preview-test', RESEND_API_KEY:'' });
require('ts-node').register({ project:path.resolve(__dirname,'../tsconfig.json'), transpileOnly:true });
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { Module, ValidationPipe, UnauthorizedException } = require('@nestjs/common');
const { PortfolioProjectsController } = require('../src/modules/portfolio-projects/portfolio-projects.controller');
const { PortfolioProjectsService } = require('../src/modules/portfolio-projects/portfolio-projects.service');
const { PortfolioCommerceController, GuestProcessingGuard, PortfolioPreviewProcessingGuard } = require('../src/modules/portfolio-projects/portfolio-commerce.controller');
const { PortfolioCommerceService } = require('../src/modules/portfolio-projects/portfolio-commerce.service');
const { PortfolioGuestService } = require('../src/modules/portfolio-projects/portfolio-guest.service');
const { PortfolioAccessGuard } = require('../src/modules/portfolio-projects/portfolio-access.guard');
const { ArtistAuthGuard } = require('../src/modules/auth/artist-auth.guard');
const { AuthService } = require('../src/modules/auth/auth.service');
const { generatePortfolioPdf } = require('../src/modules/portfolio-projects/portfolio-pdf.generator');
const { portfolioScreenPreview } = require('../src/modules/portfolio-projects/portfolio-live-preview');
const { minimalFixture } = require('./portfolio-minimal.fixture.cjs');
const { defaultDocumentSelection } = require('@artboard/portfolio-document-plan');

test('transient live previews use final PDF pixels and never save or charge', async t => {
  let stored = await minimalFixture(), quota = { plan:'FREE', remaining:1 }, reads = 0;
  stored.artistAccountId = 'owner'; stored.collections = [];
  stored.artworks = [{ ...stored.artworks[0], id:'00000000-0000-4000-8000-000000000002', portfolioCollectionId:null }];
  const selection = defaultDocumentSelection(true);
  for (const key of Object.keys(selection.sections)) selection.sections[key] = ['artworks','cv'].includes(key);
  stored.designConfig.documentSelection = selection;
  const forbidden = () => { throw Error('Preview attempted a write or external operation'); };
  const db = { $transaction: async fn => fn({ portfolioProject:{ findFirst:async query => {
    reads++; return query.where.id === stored.id && query.where.artistAccountId === stored.artistAccountId ? structuredClone(stored) : null;
  }, create:forbidden, update:forbidden } }) };
  const service = new PortfolioProjectsService(db, { upload:forbidden }, undefined, { entitlement:async () => quota });
  const guest = new PortfolioGuestService();
  class IsolatedPreviewModule {}
  Module({ controllers:[PortfolioProjectsController, PortfolioCommerceController], providers:[
    { provide:PortfolioProjectsService, useValue:service }, { provide:PortfolioGuestService, useValue:guest },
    { provide:PortfolioCommerceService, useValue:{ createGuestPurchase:forbidden, createOwnerPurchase:forbidden } },
    { provide:AuthService, useValue:{ getAuthenticatedArtistUser:async token => {
      if (!['owner','other'].includes(token)) throw new UnauthorizedException(); return { id:token };
    } } }, ArtistAuthGuard, PortfolioAccessGuard, GuestProcessingGuard, PortfolioPreviewProcessingGuard,
  ] })(IsolatedPreviewModule);
  const app = await NestFactory.create(IsolatedPreviewModule, { logger:false, abortOnError:false });
  app.useGlobalPipes(new ValidationPipe({ transform:true, whitelist:true, forbidNonWhitelisted:true }));
  await app.listen(0,'127.0.0.1');
  const base = await app.getUrl(), url = `${base}/portfolio-projects/public/${stored.id}/live-preview`;
  const post = (body, token='owner', target=url) => fetch(target, { method:'POST', headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:`Bearer ${token}` } : {}) }, body:JSON.stringify(body) });
  const guestPost = (document, operation='live-preview') => { const form = new FormData(); form.set('document', JSON.stringify(document));
    if (operation !== 'live-preview') { form.set('operationKey','00000000-0000-4000-8000-000000000009'); form.set('deliverySecret','a'.repeat(64)); }
    return fetch(`${base}/portfolio-commerce/guest/${operation}`, { method:'POST', body:form }); };
  try {
    await t.test('saved V1 and V2 previews include unsaved work text and CV, identical to the final renderer', async () => {
      for (const version of [1,2]) for (const style of ['MINIMAL','ROUNDED','GRADIENT','EDITORIAL','CARDS','BLOCKS']) {
        stored.collectionSchemaVersion = version;
        stored.designConfig.minimal = { version:1, cover:'A', ...(style === 'MINIMAL' ? {} : { style }) };
        const cvSections = { version:1, education:[], experience:[{ id:'draft-row', values:{ description:'Unsaved first line\nUnsaved second line' } }], exhibitions:[], awards:[], certificates:[], publications:[], skills:'', programs:'' };
        const dto = { expectedRevision:stored.revision, cvSections, artworks:[{ id:stored.artworks[0].id, title:' Unsaved work ', description:'Changed description\nSecond line' }] };
        const before = structuredClone(stored), response = await post(dto);
        assert.equal(response.status,200,response.ok ? '' : await response.clone().text()); assert.match(response.headers.get('Cache-Control'),/no-store/);
        const actual = await response.json();
        const expectedProject = { ...stored, cvSections, artworks:[{ ...stored.artworks[0], title:'Unsaved work', description:'Changed description\nSecond line' }] };
        const expected = JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(expectedProject,{ watermark:true }),true)).buffer);
        assert(JSON.stringify(actual) === JSON.stringify(expected),`${version}/${style}: preview pixels match final PDF`);
        assert.deepEqual(stored,before,'no draft updates');
      }
    });
    await t.test('every allowance receives marked preview pixels; only the export flow can issue a clean PDF', async () => {
      quota = { plan:'PREMIUM', remaining:1 };
      const response = await post({ expectedRevision:stored.revision }); assert.equal(response.status,200); assert.equal((await response.json()).watermarked,true);
      quota = { plan:'PREMIUM', remaining:0 }; assert.equal((await (await post({ expectedRevision:stored.revision })).json()).watermarked,true);
      quota = { plan:'FREE', remaining:1 }; assert.equal((await post({ watermark:false })).status,400);
    });
    await t.test('anonymous, foreign owner, stale revision, foreign/duplicate works and image URL patches are rejected', async () => {
      assert.equal((await post({},'')).status,401); assert.equal((await post({},'other')).status,404);
      assert.equal((await post({ expectedRevision:stored.revision-1 })).status,409);
      assert.equal((await post({ expectedRevision:stored.revision, artworks:[{ id:'00000000-0000-4000-8000-000000000099' }] })).status,400);
      const row = { id:stored.artworks[0].id, title:'test' };
      assert.equal((await post({ expectedRevision:stored.revision, artworks:[row,row] })).status,400);
      assert.equal((await post({ artworks:[{ ...row, imageUrl:'https://untrusted.invalid/image' }] })).status,400);
      assert.equal((await post({},'owner',`${base}/portfolio-projects/public/not-a-uuid/live-preview`)).status,400);
    });
    await t.test('Guest live preview accepts incomplete identity while checkout retains strict validation', async () => {
      const input = { project:{ artistName:'', email:'unfinished@', includeCv:true, cvSections:{ version:1,education:[],experience:[],exhibitions:[],awards:[],certificates:[],publications:[],skills:'CV draft',programs:'' } }, artworks:[] };
      const response = await guestPost(input); assert.equal(response.status,200,response.ok ? '' : await response.clone().text());
      assert.equal(response.headers.get('X-Portfolio-Watermarked'),'true');
      const actual = await response.json(), snapshot = await guest.snapshot(JSON.stringify(input),[],true);
      const expected = JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(snapshot,{ watermark:true }),true)).buffer);
      assert(JSON.stringify(actual) === JSON.stringify(expected),'Guest preview pixels match the final renderer');
      assert.equal((await guestPost(input,'preview')).status,400); assert.equal((await guestPost(input,'purchase')).status,400);
      assert.equal((await guestPost({ project:{ email:'a'.repeat(255) },artworks:[] })).status,400);
      assert.equal((await guestPost({ project:{ coverImageUrl:'https://untrusted.invalid/image' },artworks:[] })).status,400);
      assert.equal((await guestPost({ project:{ ownerId:'forged' },artworks:[] })).status,400);
    });
    assert(reads > 0);
  } finally { await app.close(); }
});
