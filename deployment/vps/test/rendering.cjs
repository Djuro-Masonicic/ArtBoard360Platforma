'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'../../..'),req=createRequire(path.join(root,'apps/api/package.json'));
// No dotenv, no AppModule, no DB and no real R2. Any accidental fetch fails.
global.fetch=async()=>{throw Error('External fetch forbidden in rendering fixture')};
if(require(path.join(root,'apps/api/dist/src/config/deployment-profile')).readDeploymentProfile()!=='vps') Object.assign(process.env,{
  NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/disposable',
  R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture',R2_PUBLIC_URL:'https://fixture.invalid'
});
(async()=>{
  const sharp=req('sharp'),{createCanvas}=req('@napi-rs/canvas');
  const image=await sharp({create:{width:400,height:500,channels:3,background:'#b9a8de'}}).jpeg({quality:90}).toBuffer();
  const data='data:image/jpeg;base64,'+image.toString('base64');
  const {generatePortfolioPdf}=require(path.join(root,'apps/api/dist/src/modules/portfolio-projects/portfolio-pdf.generator'));
  const {portfolioScreenPreview}=require(path.join(root,'apps/api/dist/src/modules/portfolio-projects/portfolio-live-preview'));
  const project={id:'00000000-0000-4000-8000-000000000001',artistName:'Fixture Umjetnik',title:'Offline smoke',discipline:'Slikarstvo',location:'Crna Gora',email:'fixture@example.invalid',
    profileImageUrl:data,coverImageUrl:data,artboardProfileUrl:'https://site.example.invalid/artboard/umjetnik/fixture',biography:'Izolovani prikaz. Čćžšđ.',
    template:'INSTITUTIONAL_MINIMAL',pageFormat:'A4',fontStyle:'SANS',language:'ME',includeBranding:true,includeCv:true,includePrices:false,collectionSchemaVersion:2,
    createdAt:new Date('2026-01-01'),updatedAt:new Date('2026-01-01'),designConfig:{mode:'PRESET',minimal:{version:1,cover:'A'}},collections:[],
    artworks:[{id:'work',imageUrl:data,title:'Sintetički rad',description:'Bez stvarnih podataka.',orderIndex:0,isSelected:true,availability:'UNKNOWN'}],cvSections:{version:1,education:[],experience:[],exhibitions:[],awards:[],certificates:[],publications:[],skills:'Slikarstvo',programs:''}};
  const pdf=await generatePortfolioPdf(project,{watermark:true});assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  const preview=await portfolioScreenPreview(pdf,true);assert.ok(preview.pageCount>0);
  const {PortfolioGuestService}=require(path.join(root,'apps/api/dist/src/modules/portfolio-projects/portfolio-guest.service'));
  const guest=new PortfolioGuestService();
  const guestSnapshot=await guest.snapshot(JSON.stringify({project:{artistName:'Guest Fixture',email:'fixture@example.invalid',coverImageUrl:'upload:0',biography:'Guest PDF, bez mreze.'},artworks:[{imageUrl:'upload:0',title:'Guest rad',orderIndex:0,isSelected:true}]}),[{buffer:image,size:image.length,mimetype:'image/jpeg'}]);
  assert(guestSnapshot.artworks[0].imageUrl.startsWith('data:image/jpeg;base64,'));
  const guestPreview=await guest.preview(guestSnapshot);assert.equal(guestPreview.buffer.subarray(0,5).toString(),'%PDF-');assert(guestPreview.count>0);
  const guestLive=await guest.livePreview(guestSnapshot);assert(guestLive.pageCount>0);
  await assert.rejects(guest.snapshot(JSON.stringify({project:{artistName:'Guest Fixture',email:'fixture@example.invalid',coverImageUrl:'https://fixture.invalid/image'},artworks:[]}),[]));
  const {QrCardGenerator}=require(path.join(root,'apps/api/dist/src/modules/qr-cards/qr-card.generator'));
  const {cardTemplates,cardDimensions}=req('@artboard/qr-card-renderer');
  const generator=new QrCardGenerator({readQrSourceImage:async()=>data});
  let count=0;const formats=['standard','wide'];
  for(const template of cardTemplates)for(const format of formats){
    const output=await generator.generate({profileUrl:'https://site.example.invalid/artboard/umjetnik/fixture',avatar:data,cover:data,
      config:{name:'Fixture Umjetnik',contacts:{email:'fixture@example.invalid',instagram:'fixture',behance:'',phone:''},selectedContacts:['email','instagram'],
        imageId:'fixture',format,templateId:template.id,variant:'standard',cardColor:'light',language:'ME',backTitle:'profile'}});
    assert.equal(output.pdf.subarray(0,5).toString(),'%PDF-');const meta=await sharp(output.back).metadata(),dims=cardDimensions(format);assert.equal(meta.width,dims.pngWidth);assert.equal(meta.height,dims.pngHeight);
    if(template.id==='no-cover'){
      const raw=await sharp(output.back).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      const qr=req('jsqr')(new Uint8ClampedArray(raw.data),raw.info.width,raw.info.height);
      assert.equal(qr?.data,'https://site.example.invalid/artboard/umjetnik/fixture');
    }
    count++;
  }
  const canvas=createCanvas(20,20);canvas.getContext('2d').fillRect(0,0,20,20);assert.ok((await canvas.encode('png')).length);
  const mapping=require(path.join(root,'apps/api/dist/src/config/legacy-media-map.json'));
  const {resolveLegacyMediaUrl}=require(path.join(root,'apps/api/dist/src/config/legacy-media'));
  for(const [a,b]of Object.entries(mapping))assert.equal(resolveLegacyMediaUrl(a),b);
  assert.equal(resolveLegacyMediaUrl(data),data);
  assert.throws(()=>req.resolve('playwright-core'),{code:'MODULE_NOT_FOUND'});
  assert(!fs.existsSync('/opt/artboard-browsers'));
  console.log(JSON.stringify({platform:process.platform,node:process.version,sharp:sharp.versions.sharp,portfolioPdfBytes:pdf.length,previewPages:preview.pageCount,guestPdfBytes:guestPreview.buffer.length,guestPreviewPages:guestLive.pageCount,guestNetworkInput:'REJECTED',qrCards:count,qrDecodedFormats:2,legacyAliases:Object.keys(mapping).length,browserRuntime:'ABSENT',maxRssKiB:process.resourceUsage().maxRSS,dbWrites:0,storageWrites:0,emails:0}));
})().catch(error=>{console.error('Rendering fixture failed: '+error.name+': '+error.message);process.exitCode=1});
