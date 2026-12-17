const assert = require('node:assert/strict');
const path = require('node:path');
const {test}=require('node:test');
Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'postgresql://unused@127.0.0.1:1/unused',DIRECT_URL:'postgresql://unused@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated-preview-test',RESEND_API_KEY:''});
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const {PortfolioProjectsService}=require('../src/modules/portfolio-projects/portfolio-projects.service');
const {generatePortfolioPdf}=require('../src/modules/portfolio-projects/portfolio-pdf.generator');
const {portfolioWatermarkedPreviewPdf}=require('../src/modules/portfolio-projects/portfolio-live-preview');
const {minimalFixture}=require('./portfolio-minimal.fixture.cjs');
const {defaultDocumentSelection,buildPortfolioDocumentPlan}=require('@artboard/portfolio-document-plan');
const sharp=require('sharp');
function select(project, key){const selection=defaultDocumentSelection(false);for(const k of Object.keys(selection.sections))selection.sections[k]=k===key;return{...project,includeCv:false,designConfig:{...project.designConfig,documentSelection:selection}}}
async function text(bytes){const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');const task=getDocument({data:new Uint8Array(bytes)});try{const doc=await task.promise;let value='';for(let n=1;n<=doc.numPages;n++)value+=(await(await doc.getPage(n)).getTextContent()).items.map(x=>x.str).join(' ');return value}finally{await task.destroy()}}
test('live preview checks current verified entitlement, returns bounded pixels, never PDF bytes or storage links',async()=>{
 const fixture=select(await minimalFixture(),'cover');fixture.artistAccountId='owner-a';
 const active={plan:'PLATINUM',status:'ACTIVE',currentPeriodStart:new Date(Date.now()-60_000),currentPeriodEnd:new Date(Date.now()+3_600_000)};
 let subscription=active,calls=[];const service=new PortfolioProjectsService({artistSubscription:{findUnique:async({where})=>{calls.push(where.artistAccountId);return subscription}}}, {});
 service.readProject=async()=>structuredClone(fixture);
 const original=structuredClone(fixture);const clean=await service.generateLivePreview(fixture.id,'owner-a');
 assert.equal(clean.contentType,'application/json');assert.equal(clean.watermarked,false);assert(!clean.buffer.subarray(0,4).equals(Buffer.from('%PDF')));
 const result=JSON.parse(clean.buffer);assert.equal(result.kind,'portfolio-screen-preview');assert.equal(result.pages.length,1);assert.deepEqual(Object.keys(result.pages[0]).sort(),['height','src','width']);
 const fs=require('node:fs'),out=path.resolve(__dirname,'../../../.tmp/portfolio-preview');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'premium.json'),clean.buffer);
 const image=Buffer.from(result.pages[0].src.split(',')[1],'base64'),meta=await sharp(image).metadata();assert(meta.width<=640&&meta.height<=920);assert.equal(meta.format,'jpeg');
 assert(!clean.buffer.includes(Buffer.from('storagePath')));assert(!clean.buffer.includes(Buffer.from('pdfUrl')));
 subscription={...active,status:'EXPIRED',currentPeriodEnd:new Date(Date.now()-1000)};const exhausted=await service.generateLivePreview(fixture.id,'owner-a');assert.equal(exhausted.watermarked,true);assert.notDeepEqual(exhausted.buffer,clean.buffer);
 assert.notEqual(JSON.parse(exhausted.buffer).pages[0].src,result.pages[0].src,'watermark must be baked into image pixels, not just a JSON flag');
 fs.writeFileSync(path.join(out,'watermarked.json'),exhausted.buffer);
 subscription=null;assert.equal((await service.generateLivePreview(fixture.id,'owner-a')).watermarked,true);
 subscription={...active,suspendedAt:new Date()};assert.equal((await service.generateLivePreview(fixture.id,'owner-a')).watermarked,true);
 subscription=active;assert.equal((await service.generateLivePreview(fixture.id,'owner-a')).watermarked,false);
 assert.deepEqual(fixture,original);assert(calls.every(owner=>owner==='owner-a'));
});
test('foreign owner, anonymous, missing and orphan projects cannot get a clean preview',async()=>{
 const p=select(await minimalFixture(),'cover');p.artistAccountId='owner-a';const service=new PortfolioProjectsService({}, {},undefined,{entitlement:async()=>{throw Error('Entitlement must not be queried before ownership')}});service.readProject=async()=>p;
 await assert.rejects(()=>service.generateLivePreview(p.id,'owner-b'),e=>e.getStatus()===404);
 await assert.rejects(()=>service.generateLivePreview(p.id,undefined),e=>e.getStatus()===401);
 p.artistAccountId=null;await assert.rejects(()=>service.generateLivePreview(p.id,'owner-a'),e=>e.getStatus()===404);
 service.readProject=async()=>null;await assert.rejects(()=>service.generateLivePreview(p.id,'owner-a'),e=>e.getStatus()===404);
});
test('compatibility PDF previews contain baked page images, no removable watermark text or original content',async()=>{
 const p=select(await minimalFixture(),'cover');
 const raw=await generatePortfolioPdf(p,{watermark:true}),flat=await portfolioWatermarkedPreviewPdf(raw);
 assert(flat.subarray(0,5).equals(Buffer.from('%PDF-')));assert.equal((await text(flat)).trim(),'');
 const {getDocument,OPS}=await import('pdfjs-dist/legacy/build/pdf.mjs'),task=getDocument({data:new Uint8Array(flat)});
 try {const pdf=await task.promise;assert.equal(pdf.numPages,1);const ops=await(await pdf.getPage(1)).getOperatorList();assert(ops.fnArray.includes(OPS.paintImageXObject));assert(!ops.fnArray.includes(OPS.showText));}finally{await task.destroy()}
});
test('Guest and signed-in memory preview services expose flattened previews without persistence',async()=>{
 const {PortfolioGuestService}=require('../src/modules/portfolio-projects/portfolio-guest.service');
 const guest=new PortfolioGuestService();
 const snapshot=await guest.snapshot(JSON.stringify({project:{artistName:'Guest fixture',email:'guest@example.invalid',biography:'Only real biography'},artworks:[]}),[]);
 const guestPreview=await guest.preview(snapshot);assert(guestPreview.count>0);assert.equal((await text(guestPreview.buffer)).trim(),'');
 const {PortfolioEditorService}=require('../src/modules/portfolio-projects/portfolio-editor.service');
 const fixture=select(await minimalFixture(),'cover'),projects=new PortfolioProjectsService({artistSubscription:{findUnique:async({where})=>{assert.equal(where.artistAccountId,'verified-owner');return{plan:'PLATINUM',status:'ACTIVE',currentPeriodStart:new Date(Date.now()-60_000),currentPeriodEnd:new Date(Date.now()+3_600_000)}}}}, {});
 const editor=new PortfolioEditorService({}, {},projects,guest,{});
 editor.prepare=async owner=>{assert.equal(owner,'verified-owner');return{project:fixture}};
 const input=JSON.stringify({project:{artistName:'Memory fixture'},artworks:[],collections:[]});
 const live=await editor.render('verified-owner',input,[],false,true);assert.equal(live.contentType,'application/json');assert.equal(live.watermarked,false);
 const compatibility=await editor.render('verified-owner',input,[]);assert.equal(compatibility.contentType,'application/pdf');assert.equal((await text(compatibility.buffer)).trim(),'');
});
test('all six current styles omit absent work fields and collection labels, including stale legacy names on uncollected work',async()=>{
 const fixture=select(await minimalFixture(),'artworks');fixture.collections=[];fixture.discipline=null;
 fixture.artworks=[{...fixture.artworks[0],title:'ONLY_ACTUAL_TITLE',year:null,technique:null,dimensions:null,description:null,portfolioCollectionId:null,collectionName:'STALE_COLLECTION'}];
 for(const style of [undefined,'ROUNDED','GRADIENT','EDITORIAL','CARDS','BLOCKS']){
  const p={...fixture,designConfig:{...fixture.designConfig,minimal:{version:1,cover:'A',...(style?{style}:{})}}};const rendered=await text(await generatePortfolioPdf(p));
  assert(rendered.includes('ONLY_ACTUAL_TITLE'),style);assert(!/KOLEKCIJA|COLLECTION|STALE_COLLECTION|GODINA|YEAR|TEHNIKA|TECHNIQUE|Lorem ipsum|—/.test(rendered),style+': '+rendered);
 }
 const withGroup={...fixture,collections:[{id:'c',title:'REAL_COLLECTION',isIncluded:true,orderIndex:0}],artworks:[{...fixture.artworks[0],portfolioCollectionId:'c'}]};
 assert((await text(await generatePortfolioPdf(withGroup))).includes('REAL_COLLECTION'));
});
test('older Sales and Editorial templates do not invent missing metadata either',async()=>{
 const fixture=select(await minimalFixture(),'artworks');fixture.collections=[];fixture.discipline=null;
 fixture.artworks=[{...fixture.artworks[0],title:'ACTUAL_WORK',year:null,technique:null,dimensions:null,description:null,portfolioCollectionId:null,collectionName:'STALE_COLLECTION'}];
 for(const template of ['ARTBOARD_EDITORIAL','SALES_PRO']){const rendered=await text(await generatePortfolioPdf({...fixture,template}));assert(rendered.includes('ACTUAL_WORK'));assert(!/KOLEKCIJA|COLLECTION|STALE_COLLECTION|GODINA|YEAR|TEHNIKA|TECHNIQUE|Lorem ipsum/.test(rendered),rendered);}
});
test('unnamed legacy projects have no invented collection intro; named legacy collections remain',()=>{
 const p={artworks:[{id:'one',isSelected:true,orderIndex:0}]};assert(!buildPortfolioDocumentPlan(p).pages.some(p=>p.kind==='collection'));
 assert(buildPortfolioDocumentPlan({...p,collectionName:'Existing collection'}).pages.some(p=>p.kind==='collection'));
});
test('contact and profile pages omit absent optional fields and demo contacts in every template',async()=>{
 const base=await minimalFixture();
 const empty={...base,biography:null,motto:null,mottoAuthor:null,artistStatement:null,dateOfBirth:null,discipline:null,email:null,phone:null,location:null,behanceUrl:null,websiteUrl:null,instagramUrl:null,artboardProfileUrl:null};
 for(const template of ['INSTITUTIONAL_MINIMAL','ARTBOARD_EDITORIAL','SALES_PRO']){
  for(const kind of ['profile','contact']){
   const styles=template==='INSTITUTIONAL_MINIMAL'?[undefined,'ROUNDED','GRADIENT','EDITORIAL','CARDS','BLOCKS']:[undefined];
   for(const style of styles){
    const p=select({...empty,template},kind);p.designConfig={...p.designConfig,minimal:{version:1,cover:'A',...(style?{style}:{})}};
    const rendered=await text(await generatePortfolioPdf(p));
    assert(!/BIOGRAFIJA|BIOGRAPHY|MOTTO|ARTIST STATEMENT|DATUM ROĐENJA|BROJ TELEFONA|PHONE NUMBER|LOKACIJA|LOCATION|PORTFOLIO LINKOVI|PORTFOLIO LINKS|Lorem ipsum|TEST|ivonamedenica|Podgorica|262 203|ZAHVALNICA/.test(rendered),`${template}/${style}/${kind}: ${rendered}`);
   }
  }
 }
});
