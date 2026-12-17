// Current membership is read from an isolated database stub. No payments/writes.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'postgresql://unused@127.0.0.1:1/unused',DIRECT_URL:'postgresql://unused@127.0.0.1:1/unused',ADMIN_AUTH_SECRET:'isolated-premium-preview',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',RESEND_API_KEY:''});
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const{PortfolioProjectsService}=require('../src/modules/portfolio-projects/portfolio-projects.service');
const{portfolioPagedPreview,portfolioPreviewPage}=require('../src/modules/portfolio-projects/portfolio-paged-preview');
const{generatePortfolioPdf}=require('../src/modules/portfolio-projects/portfolio-pdf.generator');
const{portfolioScreenPreview}=require('../src/modules/portfolio-projects/portfolio-live-preview');
const{minimalFixture}=require('./portfolio-minimal.fixture.cjs');
const{defaultDocumentSelection}=require('@artboard/portfolio-document-plan');
const token=page=>new URL(page.src,'http://local').searchParams.get('token')??page.src.split('/').at(-1);
test('Premium clean page pixels match export, stay owner-scoped, and are denied after expiry even if cached',async()=>{
 const project=await minimalFixture(),selection=defaultDocumentSelection(false);for(const key of Object.keys(selection.sections))selection.sections[key]=key==='cover';project.designConfig.documentSelection=selection;
 const active={plan:'PLATINUM',status:'ACTIVE',currentPeriodStart:new Date(Date.now()-60_000),currentPeriodEnd:new Date(Date.now()+3_600_000)};
 let subscription=active;
 const projects=new PortfolioProjectsService({artistSubscription:{findUnique:async({where})=>{assert.equal(where.artistAccountId,'premium-owner');return subscription}}},{},undefined,{entitlement:()=>{throw Error('Preview must not spend or depend on export credits')}});
 const clean=JSON.parse((await projects.renderLivePreview(project,'premium-owner',true)).buffer);
 assert.equal(clean.watermarked,false);assert(!JSON.stringify(clean).includes('.pdf'));const pageToken=token(clean.pages[0]);
 const pixels=await projects.previewPage('premium-owner',pageToken);assert.equal(pixels.watermarked,false);assert.equal(pixels.contentType,'image/jpeg');assert.equal(pixels.buffer[0],255);
 const full=JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(project,{watermark:false}),false)).buffer);assert(pixels.buffer.equals(Buffer.from(full.pages[0].src.split(',')[1],'base64')));
 await assert.rejects(()=>portfolioPreviewPage(pageToken,'another-owner',true));await assert.rejects(()=>portfolioPreviewPage(pageToken,'guest',true));await assert.rejects(()=>portfolioPreviewPage(pageToken,'premium-owner'));
 subscription={...active,currentPeriodEnd:new Date(Date.now()-1000)};
 await assert.rejects(()=>projects.previewPage('premium-owner',pageToken),e=>e.getStatus()===403);
 const marked=JSON.parse((await projects.renderLivePreview(project,'premium-owner',true)).buffer);assert.equal(marked.watermarked,true);assert.notEqual(marked.pages[0].src,clean.pages[0].src);
 const markedPixels=await projects.previewPage('premium-owner',token(marked.pages[0]));assert.equal(markedPixels.watermarked,true);assert(!markedPixels.buffer.equals(pixels.buffer));
});
test('live and detailed Free previews share the same repeating watermark; guest cannot opt out',async()=>{
 const project=await minimalFixture(),selection=defaultDocumentSelection(false);for(const key of Object.keys(selection.sections))selection.sections[key]=key==='cover';project.designConfig.documentSelection=selection;
 const live=JSON.parse((await portfolioPagedPreview(project,'free-owner',false)).buffer),detail=JSON.parse((await portfolioPagedPreview(project,'free-owner',true)).buffer);
 assert.deepEqual(live.pages,detail.pages);assert.equal(live.watermarked,true);
 const actual=await portfolioPreviewPage(token(live.pages[0]),'free-owner');
 const expected=JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(project,{watermark:true,watermarkPattern:true}),true)).buffer);
 assert(actual.buffer.equals(Buffer.from(expected.pages[0].src.split(',')[1],'base64')));
 const guest=JSON.parse((await portfolioPagedPreview({...project,access:{reason:'PREMIUM'}},'guest',false,new Map(),false)).buffer);assert.equal(guest.watermarked,true);
 assert.equal((await portfolioPreviewPage(token(guest.pages[0]),'guest')).watermarked,true);
});
