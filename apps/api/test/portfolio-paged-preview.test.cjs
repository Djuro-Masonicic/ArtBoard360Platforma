// Pure renderer/caches, no database, storage writes or payment services.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');const{test}=require('node:test');
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const{minimalFixture}=require('./portfolio-minimal.fixture.cjs');
const{generatePortfolioPdf}=require('../src/modules/portfolio-projects/portfolio-pdf.generator');
const{portfolioScreenPreview}=require('../src/modules/portfolio-projects/portfolio-live-preview');
const{portfolioPagedPreview,portfolioPreviewPage}=require('../src/modules/portfolio-projects/portfolio-paged-preview');
const manifest=async(p,scope='owner',detail=true)=>JSON.parse((await portfolioPagedPreview(p,scope,detail)).buffer);
const token=p=>new URL(p.src,'http://local').searchParams.get('token')??p.src.split('/').at(-1);

test('changing gallery stars preserves unchanged artwork/CV image URLs when pagination stays the same',async()=>{
 const p=await minimalFixture();p.designConfig.documentSelection.featuredArtworkIds=['work-0','work-1','work-2'];
 const before=await manifest(p,'featured-selection');const changed=structuredClone(p);changed.designConfig.documentSelection.featuredArtworkIds=['work-0','work-2'];
 const after=await manifest(changed,'featured-selection');assert.equal(after.pageCount,before.pageCount);
 for(let i=0;i<before.pages.length;i++){if(['cover','featured'].includes(before.pageKinds[i]))assert.notEqual(after.pages[i].src,before.pages[i].src);else assert.equal(after.pages[i].src,before.pages[i].src,'unchanged '+before.pageKinds[i]);}
});

test('PDF section changes retain unchanged page URLs and returning to an earlier selection reuses its manifest',async()=>{
 const p=await minimalFixture(),before=await manifest(p,'section-selection',false);
 const changed=structuredClone(p);changed.includeCv=false;
 const without=await manifest(changed,'section-selection',false);
 assert(!without.pageKinds.includes('cv'));assert(without.pageCount<before.pageCount);
 for(let i=1;i<before.pageKinds.indexOf('cv');i++)assert.equal(without.pages[i].src,before.pages[i].src,'unchanged page '+i+' keeps its image URL');
 assert.notEqual(without.pages.at(-1).src,before.pages.at(-1).src,'contact footer reflects its new physical page number');
 const restored=await manifest(p,'section-selection',false);assert.deepEqual(restored.pages,before.pages);
});
test('all six styles: segmented physical pages, page numbers and overflow exactly match the full PDF',async()=>{
 const p=await minimalFixture();
 for(const style of ['MINIMAL','ROUNDED','GRADIENT','EDITORIAL','CARDS','BLOCKS']){
  p.designConfig.minimal={version:1,cover:'G',style};let kinds;
  const full=JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(p,{watermark:true,watermarkPattern:true,onPageKinds:v=>kinds=v}),true,kinds)).buffer);
  const value=await manifest(p,'style-'+style);
  assert.equal(value.version,2);assert.equal(value.watermarked,true);assert.equal(value.pageCount,full.pageCount,style);assert.deepEqual(value.pageKinds,kinds);
  for(let i=0;i<value.pages.length;i++){
   const page=await portfolioPreviewPage(token(value.pages[i]),'style-'+style);
   assert.equal(page.contentType,'image/jpeg');assert(page.buffer.equals(Buffer.from(full.pages[i].src.split(',')[1],'base64')),`${style} physical page ${i+1} matches final PDF pixels`);
  }
 }
});
test('cover/work/CV dependencies invalidate affected pages; cached image URLs and overflow offsets remain correct',async()=>{
 const p=await minimalFixture();const before=await manifest(p,'dependencies');
 let changed=structuredClone(p);changed.designConfig.minimal.cover='C';let after=await manifest(changed,'dependencies');
 assert.notEqual(before.pages[0].src,after.pages[0].src);assert.deepEqual(before.pages.slice(1),after.pages.slice(1));
 changed=structuredClone(p);changed.biography=changed.biography.replace('Tijana','Tamara');after=await manifest(changed,'dependencies');
 assert.equal(after.pageCount,before.pageCount);assert(after.pages.some((page,i)=>page.src!==before.pages[i].src));
 for(let i=0;i<before.pages.length;i++)if(before.pageKinds[i]!=='profile')assert.equal(after.pages[i].src,before.pages[i].src,'biography text does not invalidate cover/contact or unrelated pages');
 changed=structuredClone(p);changed.artworks[1].title='Novi naslov rada';after=await manifest(changed,'dependencies');
 const differences=after.pages.map((page,i)=>page.src!==before.pages[i].src?i:-1).filter(i=>i>=0);assert.equal(differences.length,1);assert.equal(after.pageKinds[differences[0]],'artwork');
 changed=structuredClone(p);changed.cvSections.publications[0].values.link='https://example.invalid/new-link';after=await manifest(changed,'dependencies');
 assert(after.pages.some((page,i)=>page.src!==before.pages[i]?.src));
 for(let i=0;i<before.pages.length;i++)if(before.pageKinds[i]!=='cv'&&before.pageKinds[i]!=='contact')assert.equal(after.pages[i].src,before.pages[i].src);
 changed.cvSections.experience=Array.from({length:12},(_,i)=>({id:'long-'+i,values:{organization:'Organizacija '+i,description:'Dugačak opis. '.repeat(70)}}));after=await manifest(changed,'dependencies');assert(after.pageCount>before.pageCount);
 const final=JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(changed,{watermark:true,watermarkPattern:true}),true)).buffer);
 const contact=await portfolioPreviewPage(token(after.pages.at(-1)),'dependencies');assert(contact.buffer.equals(Buffer.from(final.pages.at(-1).src.split(',')[1],'base64')),'footer offset after CV overflow');
 const first=await portfolioPreviewPage(token(before.pages[0]),'dependencies'),again=await portfolioPreviewPage(token(before.pages[0]),'dependencies');assert(first.buffer.equals(again.buffer));assert.match(again.serverTiming,/desc="hit"/);
});
test('opaque page capabilities cannot cross owner/guest scope and only return watermarked JPEG bytes',async()=>{
 const p=await minimalFixture(),value=await manifest(p,'private-owner');const pageToken=token(value.pages[0]);
 for(const scope of ['other-owner','guest'])await assert.rejects(()=>portfolioPreviewPage(pageToken,scope));
 await assert.rejects(()=>portfolioPreviewPage('a'.repeat(64),'private-owner'));
 assert(!JSON.stringify(value).includes('data:image'));assert(!JSON.stringify(value).includes('imageUrl'));assert(!JSON.stringify(value).includes('.pdf'));
 const page=await portfolioPreviewPage(pageToken,'private-owner');assert.equal(page.buffer[0],0xff);assert.equal(page.buffer[1],0xd8);assert(!page.buffer.subarray(0,5).equals(Buffer.from('%PDF-')));
 const guest=await manifest(p,'guest');assert.match(guest.pages[0].src,/^\/api\/portfolio-commerce\/guest\/preview-pages\/[a-f0-9]{64}$/);
 await assert.rejects(()=>portfolioPreviewPage(token(guest.pages[0]),'private-owner'));
});
test('Letter/Serif, legacy and mixed designs keep physical page count and final pixels',async()=>{
 const fixture=await minimalFixture();fixture.artworks=fixture.artworks.slice(0,1);fixture.collections=[];
 for(const key of Object.keys(fixture.designConfig.documentSelection.sections))fixture.designConfig.documentSelection.sections[key]=['cover','artworks','contact'].includes(key);
 const cases=[
  {...fixture,pageFormat:'US_LETTER',fontStyle:'SERIF',language:'EN',designConfig:{...fixture.designConfig,minimal:{version:1,cover:'D',style:'CARDS'}}},
  {...fixture,template:'ARTBOARD_EDITORIAL'},
  {...fixture,template:'SALES_PRO'},
  {...fixture,designConfig:{...fixture.designConfig,mode:'CUSTOM',pages:{cover:'ARTBOARD_EDITORIAL',profile:'INSTITUTIONAL_MINIMAL',collection:'SALES_PRO',artwork:'SALES_PRO',contact:'INSTITUTIONAL_MINIMAL'},footer:'SALES'}},
 ];
 for(const [i,p]of cases.entries()){
  let kinds;const expected=JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(p,{watermark:true,watermarkPattern:true,onPageKinds:v=>kinds=v}),true,kinds)).buffer);
  const scope='fallback-'+i,actual=await manifest(p,scope,false);assert.equal(actual.pageCount,expected.pageCount);assert.deepEqual(actual.pageKinds,kinds);
  for(let index=0;index<actual.pages.length;index++){const image=await portfolioPreviewPage(token(actual.pages[index]),scope);assert(image.buffer.equals(Buffer.from(expected.pages[index].src.split(',')[1],'base64')),`case ${i}, page ${index+1}`);}
 }
});

test('benchmark: baseline all-page preview vs layout + first page, cached manifest and isolated work edit',async()=>{
 const p=await minimalFixture();const results={pages:0};let at=performance.now();
 const pdf=await generatePortfolioPdf(p,{watermark:true});results.fullPdfMs=performance.now()-at;at=performance.now();
 const full=await portfolioScreenPreview(pdf,true);results.allRasterMs=performance.now()-at;results.pages=full.pageCount;
 at=performance.now();const first=await manifest(p,'benchmark',false);results.coldManifestMs=performance.now()-at;at=performance.now();await portfolioPreviewPage(token(first.pages[0]),'benchmark');results.coldFirstPageMs=performance.now()-at;
 at=performance.now();await manifest(p,'benchmark',false);results.warmManifestMs=performance.now()-at;
 const edit=structuredClone(p);edit.artworks[0].description+=' Jedna nova rečenica.';at=performance.now();const next=await manifest(edit,'benchmark',false);results.workEditManifestMs=performance.now()-at;
 results.changedPages=next.pages.filter((v,i)=>v.src!==first.pages[i]?.src).length;at=performance.now();for(let i=0;i<next.pages.length;i++)if(next.pages[i].src!==first.pages[i]?.src)await portfolioPreviewPage(token(next.pages[i]),'benchmark');results.workEditRasterMs=performance.now()-at;
 const output=path.resolve(__dirname,'../../../.tmp/preview-paging');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'benchmark.json'),JSON.stringify(results,null,2));console.log('BENCHMARK '+JSON.stringify(results));
 assert.equal(results.changedPages,1);
});
