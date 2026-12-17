// Real templates, isolated owner/guest controllers. No database, mail or payment.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {test}=require('node:test');
Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'postgresql://unused@127.0.0.1:1/unused',DIRECT_URL:'postgresql://unused@127.0.0.1:1/unused',ADMIN_AUTH_SECRET:'isolated-detailed-preview',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',RESEND_API_KEY:''});
require('ts-node').register({project:path.resolve(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const {generatePortfolioPdf}=require('../src/modules/portfolio-projects/portfolio-pdf.generator');
const {portfolioScreenPreview}=require('../src/modules/portfolio-projects/portfolio-live-preview');
const {minimalFixture}=require('./portfolio-minimal.fixture.cjs');
const {watermarkCount}=require('./portfolio-watermark.fixture.cjs');
const {parseMinimalDesign,defaultDocumentSelection}=require('@artboard/portfolio-document-plan');
const output=path.resolve(__dirname,'../../../.tmp/detailed-preview');fs.mkdirSync(output,{recursive:true});
test('new name/QR options validate safely; older covers retain their defaults',()=>{
 assert.deepEqual(parseMinimalDesign({version:1,cover:'A'}),{version:1,cover:'A'});
 for(const nameStyle of ['BOLD','MIXED'])assert.equal(parseMinimalDesign({version:1,cover:'A',nameStyle,qrUrl:'https://example.invalid/marko'}).nameStyle,nameStyle);
 for(const qrUrl of ['javascript:alert(1)','data:text/html,test','https://user:pass@example.invalid','not a url','a'.repeat(501)])assert.throws(()=>parseMinimalDesign({version:1,cover:'A',qrUrl}));
 assert.throws(()=>parseMinimalDesign({version:1,cover:'A',nameStyle:'OTHER'}));
});
test('explicit cover name weights reach the shared PDF fonts',async()=>{
 const p=await minimalFixture();const s=defaultDocumentSelection();for(const k of Object.keys(s.sections))s.sections[k]=k==='cover';
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
 for(const nameStyle of ['BOLD','MIXED']){
  const bytes=await generatePortfolioPdf({...p,designConfig:{minimal:{version:1,cover:'A',nameStyle},documentSelection:s}});
  const task=getDocument({data:new Uint8Array(bytes)}),doc=await task.promise,content=await(await doc.getPage(1)).getTextContent();
  const first=content.items.find(i=>i.str.trim()==='TIJANA'),last=content.items.find(i=>i.str.trim()==='MARKOVIĆ');assert(first&&last);
  assert.equal(first.fontName===last.fontName,nameStyle==='BOLD');await task.destroy();
 }
});
test('six real styles: patterned watermark baked into every page, true CV page kinds, unchanged clean export',async()=>{
 const project=await minimalFixture();project.artistName='Marko Marković';project.email='marko@example.invalid';project.artboardProfileUrl='https://example.invalid/marko';
 const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
 project.collections[0].id=id(20);project.artworks.forEach((w,i)=>{w.id=id(i+2);if(w.portfolioCollectionId)w.portfolioCollectionId=id(20)});
 project.designConfig.documentSelection.featuredArtworkIds=project.artworks.map(w=>w.id);
 fs.writeFileSync(path.join(output,'project.json'),JSON.stringify(project));
 let first;
 for(const style of ['MINIMAL','ROUNDED','GRADIENT','EDITORIAL','CARDS','BLOCKS']){
  const p={...project,designConfig:{...project.designConfig,minimal:{version:1,cover:'A',style,nameStyle:'MIXED',qrUrl:'https://example.invalid/new-qr'}}};
  let kinds;const pdf=await generatePortfolioPdf(p,{watermark:true,watermarkPattern:true,onPageKinds:v=>kinds=v});
  const preview=await portfolioScreenPreview(pdf,true,kinds),data=JSON.parse(preview.buffer);
  assert.equal(data.pageCount,data.pages.length);assert.equal(kinds.length,data.pageCount);assert(kinds.includes('cv'));
  assert(!preview.buffer.includes(Buffer.from('latestPdfUrl')));fs.writeFileSync(path.join(output,`${style}.json`),preview.buffer);
  if(!first)first={pdf,p};
 }
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
 let task=getDocument({data:new Uint8Array(first.pdf)}),doc=await task.promise;
 for(let n=1;n<=doc.numPages;n++)assert.equal(await watermarkCount(await doc.getPage(n)),1,'all physical pages have a baked repeating triangle texture');
 const annotations=await (await doc.getPage(doc.numPages)).getAnnotations();assert(annotations.some(a=>a.url==='https://example.invalid/new-qr'));
 await task.destroy();
 task=getDocument({data:new Uint8Array(await generatePortfolioPdf(first.p))});doc=await task.promise;
 for(let n=1;n<=doc.numPages;n++)assert.equal(await watermarkCount(await doc.getPage(n)),0,'clean exports retain no watermark');
 await task.destroy();
});
test('preview routes enforce owner scope, watermark Free/guest, and recheck clean Premium images after expiry',async()=>{
 const {NestFactory}=require('@nestjs/core'),{Module,ValidationPipe,UnauthorizedException,NotFoundException}=require('@nestjs/common');
 const {PortfolioEditorController,PortfolioEditorProcessingGuard}=require('../src/modules/portfolio-projects/portfolio-editor.controller');
 const {PortfolioEditorService}=require('../src/modules/portfolio-projects/portfolio-editor.service');
 const {PortfolioCommerceController,GuestProcessingGuard,PortfolioPreviewProcessingGuard}=require('../src/modules/portfolio-projects/portfolio-commerce.controller');
 const {PortfolioCommerceService}=require('../src/modules/portfolio-projects/portfolio-commerce.service');
 const {PortfolioGuestService}=require('../src/modules/portfolio-projects/portfolio-guest.service');
 const {ArtistAuthGuard}=require('../src/modules/auth/artist-auth.guard'),{AuthService}=require('../src/modules/auth/auth.service');
 const base=JSON.parse(fs.readFileSync(path.join(output,'project.json'))),guest=new PortfolioGuestService();
 const forbidden=()=>{throw Error('Unexpected write, quota, export or payment operation')};
 const {PortfolioProjectsService}=require('../src/modules/portfolio-projects/portfolio-projects.service');
 let subscription=null;const projects=new PortfolioProjectsService({artistSubscription:{findUnique:async()=>subscription}},{});
 const editor=new PortfolioEditorService({}, {owned:async(owner,id)=>{if(owner!=='owner'||id!==base.id)throw new NotFoundException();return structuredClone(base)}}, projects,guest,{upload:forbidden});
 class Isolated{};Module({controllers:[PortfolioEditorController,PortfolioCommerceController],providers:[{provide:PortfolioEditorService,useValue:editor},{provide:PortfolioCommerceService,useValue:{createGuestPurchase:forbidden,createOwnerPurchase:forbidden}},{provide:PortfolioGuestService,useValue:guest},{provide:AuthService,useValue:{getAuthenticatedArtistUser:async token=>{if(!['owner','other'].includes(token))throw new UnauthorizedException();return{id:token}}}},ArtistAuthGuard,PortfolioEditorProcessingGuard,GuestProcessingGuard,PortfolioPreviewProcessingGuard]})(Isolated);
 const app=await NestFactory.create(Isolated,{logger:false});app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true}));await app.listen(0,'127.0.0.1');
 const url=await app.getUrl();
 const project={artistName:base.artistName,email:base.email,includeCv:true,cvSections:base.cvSections,designConfig:{mode:'PRESET',minimal:{version:1,cover:'A',style:'MINIMAL',nameStyle:'BOLD',qrUrl:'https://example.invalid/override'}}};
 const input={baseProjectId:base.id,project,artworks:[],collections:[],includeUncollectedArtworks:true};
 const post=(value,token='owner',route='/portfolio-projects/editor/detailed-preview')=>{const f=new FormData();f.set('document',JSON.stringify(value));return fetch(url+route,{method:'POST',body:f,headers:token?{Authorization:`Bearer ${token}`}:{}})};
 try{
  let r=await post(input);assert.equal(r.status,200,await r.clone().text());assert.match(r.headers.get('Cache-Control'),/no-store/);const s=await r.json();assert.equal(s.watermarked,true);assert.equal(s.pageKinds.length,s.pageCount);
  assert.equal((await post(input,'')).status,401);assert.equal((await post(input,'other')).status,404);
  assert.equal((await post({...input,project:{...project,coverImageUrl:'https://untrusted.invalid/image'}})).status,400);
  assert.equal((await post({...input,project:{...project,designConfig:{mode:'PRESET',minimal:{version:1,cover:'A',qrUrl:'javascript:alert(1)'}}}})).status,400);
  const previous=base.cvSections;base.cvSections=[{title:'Obrazovanje',items:['Ranije sačuvan CV']}];
  r=await post({...input,project:{...project,cvSections:base.cvSections}});assert.equal(r.status,200,await r.clone().text());assert((await r.json()).pageKinds.includes('cv'));
  assert.equal((await post({...input,project:{...project,cvSections:[{title:'Izmijenjen CV',items:['untrusted legacy payload']}]}})).status,400);base.cvSections=previous;
  r=await post({project,artworks:[]},'','/portfolio-commerce/guest/live-preview?detail=1');assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).watermarked,true);
  r=await post(input,'owner','/portfolio-projects/editor/detailed-preview?paged=1');assert.equal(r.status,200);const paged=await r.json();assert.equal(paged.version,2);assert.equal(paged.watermarked,true);assert(!JSON.stringify(paged).includes('.pdf'));
  const pageToken=new URL(paged.pages[0].src,'http://local').searchParams.get('token'),pageUrl=url+'/portfolio-projects/editor/preview-pages/'+pageToken;
  r=await fetch(pageUrl,{headers:{Authorization:'Bearer owner'}});assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'image/jpeg');assert.equal(r.headers.get('X-Portfolio-Watermarked'),'true');assert.match(r.headers.get('Server-Timing'),/preview_total/);
  assert.equal((await fetch(pageUrl)).status,401);assert.equal((await fetch(pageUrl,{headers:{Authorization:'Bearer other'}})).status,404);assert.equal((await fetch(url+'/portfolio-commerce/guest/preview-pages/'+pageToken)).status,404);
  const form=new FormData();form.set('document',JSON.stringify({...input,project:{...project,coverImageUrl:'upload:0'}}));form.append('images',new Blob([Buffer.from(base.artworks[0].imageUrl.split(',')[1],'base64')],{type:'image/jpeg'}),'fixture.jpg');
  r=await fetch(url+'/portfolio-projects/editor/detailed-preview?paged=1',{method:'POST',headers:{Authorization:'Bearer owner'},body:form});assert.equal(r.status,200,await r.clone().text());const uploaded=await r.json(),imageRef=uploaded.uploads.refs['upload:0'];assert.match(imageRef,/^preview-upload:[a-f0-9]{64}$/);
  const reuse={...input,project:{...project,coverImageUrl:imageRef}};r=await post(reuse,'owner','/portfolio-projects/editor/detailed-preview?paged=1');assert.equal(r.status,200);assert.deepEqual((await r.json()).pages,uploaded.pages);
  assert.equal((await post(reuse,'owner','/portfolio-projects/editor/preview')).status,400,'cached upload references are preview-only');
  assert.equal((await post({project:{...project,coverImageUrl:imageRef},artworks:[]},'','/portfolio-commerce/guest/live-preview?paged=1')).status,410,'upload references cannot cross owner/guest scopes');
  subscription={plan:'PLATINUM',status:'ACTIVE',currentPeriodStart:new Date(Date.now()-60_000),currentPeriodEnd:new Date(Date.now()+3_600_000)};
  r=await post(input,'owner','/portfolio-projects/editor/live-preview?paged=1');assert.equal(r.status,200);assert.equal(r.headers.get('X-Portfolio-Watermarked'),'false');const clean=await r.json();assert.equal(clean.watermarked,false);
  const cleanToken=new URL(clean.pages[0].src,'http://local').searchParams.get('token'),cleanUrl=url+'/portfolio-projects/editor/preview-pages/'+cleanToken;
  r=await fetch(cleanUrl,{headers:{Authorization:'Bearer owner'}});assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'image/jpeg');assert.equal(r.headers.get('X-Portfolio-Watermarked'),'false');
  const standalone={project:{artistName:'Standalone Premium',email:'viewer@example.invalid'},artworks:[]};
  r=await post(standalone,'owner','/portfolio-projects/editor/standalone-preview?paged=1');assert.equal(r.status,200,await r.clone().text());const emptyOwner=await r.json();assert.equal(emptyOwner.watermarked,false);assert(emptyOwner.pages.every(p=>p.src.startsWith('/api/portfolio-editor/preview-page?')));
  assert.equal((await post(standalone,'','/portfolio-projects/editor/standalone-preview?paged=1')).status,401);
  subscription={...subscription,currentPeriodEnd:new Date(Date.now()-1000)};assert.equal((await fetch(cleanUrl,{headers:{Authorization:'Bearer owner'}})).status,403);
  r=await post(standalone,'owner','/portfolio-projects/editor/standalone-preview?paged=1');assert.equal(r.status,200);assert.equal((await r.json()).watermarked,true);
 }finally{await app.close()}
});
