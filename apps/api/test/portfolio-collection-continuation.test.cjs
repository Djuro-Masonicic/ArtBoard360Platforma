// Real PDFKit output and layout pass; no database, storage writes or payments.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const{test}=require('node:test');
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const{generatePortfolioPdf}=require('../src/modules/portfolio-projects/portfolio-pdf.generator');
const{minimalFixture}=require('./portfolio-minimal.fixture.cjs');
const{defaultDocumentSelection}=require('@artboard/portfolio-document-plan');
const{portfolioPagedPreview,portfolioPreviewPage}=require('../src/modules/portfolio-projects/portfolio-paged-preview');
const{portfolioScreenPreview}=require('../src/modules/portfolio-projects/portfolio-live-preview');

async function collectionFixture(style,count=3){
 const p=await minimalFixture(),selection=defaultDocumentSelection(false);
 for(const key of Object.keys(selection.sections))selection.sections[key]=key==='collections';
 p.includeBranding=false;p.includeCv=false;
 p.designConfig={minimal:{version:1,cover:'A',style},documentSelection:selection};
 p.collections[0].title='Collection overview';p.collections[0].year='2026';
 p.collections[0].coverImageUrl=p.artworks[0].imageUrl;
 p.artworks=p.artworks.slice(0,count).map(work=>({...work,portfolioCollectionId:p.collections[0].id}));
 return p;
}
async function read(project){
 let actualCount=0,layoutCount=0;const pdf=await generatePortfolioPdf(project,{onPageCount:n=>actualCount=n});
 await generatePortfolioPdf(project,{layoutOnly:true,onPageCount:n=>layoutCount=n});assert.equal(layoutCount,actualCount,'layout and final PDF pagination agree');
 const{getDocument,OPS}=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const task=getDocument({data:new Uint8Array(pdf),useSystemFonts:false});
 try{const document=await task.promise;assert.equal(document.numPages,actualCount);const pages=[];
  for(let number=1;number<=document.numPages;number++){const page=await document.getPage(number),content=await page.getTextContent(),operators=await page.getOperatorList();
   pages.push({items:content.items,text:content.items.map(item=>item.str).join(' '),images:operators.fnArray.filter(op=>op===OPS.paintImageXObject).length});}
  return{pdf,pages};
 }finally{await task.destroy();}
}
test('collection descriptions retain every line and show works on every continuation in all six styles',async()=>{
 const tokens=Array.from({length:145},(_,i)=>`COLL_${String(i).padStart(3,'0')} description.`),description=tokens.join(' ')+' COLLECTION_END';
 assert(description.length<=4000);
 const output=path.resolve(__dirname,'../../../.tmp/collection-continuation');fs.mkdirSync(output,{recursive:true});
 for(const style of ['MINIMAL','ROUNDED','GRADIENT','EDITORIAL','CARDS','BLOCKS']){
  const p=await collectionFixture(style);p.collections[0].description=description;
  const result=await read(p);assert(result.pages.length>1,style+' must overflow');
  const all=result.pages.map(page=>page.text).join(' ');
  for(const token of tokens)assert.equal(all.split(token.split(' ')[0]).length-1,1,style+' preserves '+token);
  assert(all.includes('COLLECTION_END'));
  for(const [index,page]of result.pages.entries()){
   assert.equal(page.images,3,style+' physical page '+(index+1)+' contains the collection mosaic');
   for(const item of page.items)if(/COLL_\d+|COLLECTION_END/.test(item.str))assert(item.transform[5]>65,style+' text stays above footer');
  }
  fs.writeFileSync(path.join(output,style.toLowerCase()+'.pdf'),result.pdf);
 }
});
test('short collections keep their original one-page layout; Letter continuations support a single available work',async()=>{
 const short=await collectionFixture('MINIMAL');short.collections[0].description='A short description.';assert.equal((await read(short)).pages.length,1);
 const single=await collectionFixture('CARDS',1);single.pageFormat='US_LETTER';single.collections[0].description='Collection text. '.repeat(180)+' LAST_LINE';
 const result=await read(single);assert(result.pages.length>1);assert(result.pages.every(page=>page.images===1));assert(result.pages.at(-1).text.includes('LAST_LINE'));
});
test('paged preview of collection continuations matches marked final pixels and following page numbers',async()=>{
 for(const style of ['MINIMAL','EDITORIAL','CARDS']){
  const p=await collectionFixture(style);p.collections[0].description='Collection description. '.repeat(135)+' FINAL_DESCRIPTION';
  p.designConfig.documentSelection.sections.cover=true;p.designConfig.documentSelection.sections.contact=true;
  // Paged screen previews deliberately bake the existing pattern watermark.
  // Compare identical policies, rather than the legacy centred-mark export.
  const expected=JSON.parse((await portfolioScreenPreview(await generatePortfolioPdf(p,{watermark:true,watermarkPattern:true}),true)).buffer);
  const scope='collection-continuation-'+style,actual=JSON.parse((await portfolioPagedPreview(p,scope)).buffer);
  assert.equal(actual.pageCount,expected.pageCount);assert(actual.pageKinds.filter(kind=>kind==='collection').length>1);
  for(const [index,page]of actual.pages.entries()){
   const token=new URL(page.src,'http://local').searchParams.get('token');const image=await portfolioPreviewPage(token,scope);
   assert(image.buffer.equals(Buffer.from(expected.pages[index].src.split(',')[1],'base64')),style+' page '+(index+1)+' exact preview pixels');
  }
 }
});
