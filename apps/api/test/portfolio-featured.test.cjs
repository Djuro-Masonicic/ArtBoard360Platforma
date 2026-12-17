const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const{buildPortfolioDocumentPlan,defaultDocumentSelection,parseDocumentSelection}=require('@artboard/portfolio-document-plan');
const{generatePortfolioPdf}=require('../src/modules/portfolio-projects/portfolio-pdf.generator');
const{minimalFixture}=require('./portfolio-minimal.fixture.cjs');
test('only explicitly starred, included works enter the gallery; normal pages and collection order stay independent',()=>{
 const selection=defaultDocumentSelection();selection.sections.featured=true;selection.featuredArtworkIds=['b','a','c','hidden','foreign'];
 const p={collectionSchemaVersion:2,documentSelection:selection,collections:[{id:'c',isIncluded:true,orderIndex:0},{id:'off',isIncluded:false,orderIndex:1}],artworks:[{id:'a',portfolioCollectionId:'c',isSelected:true,orderIndex:0},{id:'b',portfolioCollectionId:null,isSelected:true,orderIndex:1},{id:'c',portfolioCollectionId:'c',isSelected:false,orderIndex:2},{id:'hidden',portfolioCollectionId:'off',isSelected:true,orderIndex:3}]};
 const original=structuredClone(p),plan=buildPortfolioDocumentPlan(p);assert.deepEqual(plan.featuredArtworks.map(w=>w.id),['a','b']);assert.equal(plan.pages.filter(p=>p.kind==='featured').length,1);assert.deepEqual(plan.pages.filter(p=>p.kind==='artwork').map(p=>p.artworkId),['a','b']);assert.deepEqual(p,original);
 selection.featuredArtworkIds=[];assert(!buildPortfolioDocumentPlan(p).pages.some(p=>p.kind==='featured'));delete selection.featuredArtworkIds;assert.equal(buildPortfolioDocumentPlan(p).featuredArtworks.length,0);
});
test('featured references survive JSON roundtrip and reject duplicates, unbounded arrays and malformed IDs',()=>{
 const selection={...defaultDocumentSelection(),featuredArtworkIds:['work-1','work-2']};assert.deepEqual(parseDocumentSelection(JSON.parse(JSON.stringify(selection))),selection);
 for(const ids of [['a','a'],[''],['a b'],['x'.repeat(161)],Array.from({length:31},(_,i)=>'w'+i),false])assert.throws(()=>parseDocumentSelection({...selection,featuredArtworkIds:ids}));
});
test('all six PDF styles draw only the two starred works in the featured gallery',async()=>{
 const p=await minimalFixture();p.includeBranding=false;p.includeCv=false;p.designConfig.documentSelection=defaultDocumentSelection();for(const key of Object.keys(p.designConfig.documentSelection.sections))p.designConfig.documentSelection.sections[key]=key==='featured';p.designConfig.documentSelection.featuredArtworkIds=['work-0','work-2'];
 const{getDocument,OPS}=await import('pdfjs-dist/legacy/build/pdf.mjs');
 for(const style of ['MINIMAL','ROUNDED','GRADIENT','EDITORIAL','CARDS','BLOCKS']){
  p.designConfig.minimal.style=style;const task=getDocument({data:new Uint8Array(await generatePortfolioPdf(p))});try{const pdf=await task.promise;assert.equal(pdf.numPages,1,style);const page=await pdf.getPage(1),ops=await page.getOperatorList();assert.equal(ops.fnArray.filter(op=>op===OPS.paintImageXObject).length,2,style+' only includes two artwork images');}finally{await task.destroy();}
 }
});
