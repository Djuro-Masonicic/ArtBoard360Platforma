'use strict';
// Local application regressions; unlike the production-image acceptance suite,
// this explicitly allows installed Web development testing packages.
const assert=require('node:assert/strict'),path=require('node:path'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'../../..'),req=createRequire(path.join(root,'apps/api/package.json'));
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://fixture.invalid',OBSERVABILITY_ENABLED:'false',OBSERVABILITY_DB_ENABLED:'false',OBSERVABILITY_ADMIN_ENABLED:'false'});
global.fetch=async()=>{throw Error('Network forbidden in local rendering fixture')};
(async()=>{
 const sharp=req('sharp'),{QrCardGenerator}=require('../dist/src/modules/qr-cards/qr-card.generator');
 const {cardTemplates,cardDimensions}=req('@artboard/qr-card-renderer');
 const image=await sharp({create:{width:300,height:400,channels:3,background:'#2478ae'}}).jpeg().toBuffer(),data='data:image/jpeg;base64,'+image.toString('base64');
 const generator=new QrCardGenerator({readQrSourceImage:async()=>data});let cards=0,decoded=0;
 for(const template of cardTemplates)for(const format of ['standard','wide']){
  const output=await generator.generate({profileUrl:'https://fixture.invalid/artboard/umjetnik/fixture',avatar:data,cover:data,config:{name:'Fixture Artist',contacts:{email:'fixture@example.invalid',instagram:'fixture',behance:'',phone:''},selectedContacts:['email','instagram'],imageId:'fixture',format,templateId:template.id,variant:'standard',cardColor:'light',language:'ME',backTitle:'profile'}});
  assert.equal(output.pdf.subarray(0,5).toString(),'%PDF-');const dimensions=cardDimensions(format),meta=await sharp(output.back).metadata();assert.equal(meta.width,dimensions.pngWidth);assert.equal(meta.height,dimensions.pngHeight);
  if(template.id==='no-cover'){const raw=await sharp(output.back).ensureAlpha().raw().toBuffer({resolveWithObject:true});assert.equal(req('jsqr')(new Uint8ClampedArray(raw.data),raw.info.width,raw.info.height)?.data,'https://fixture.invalid/artboard/umjetnik/fixture');decoded++}cards++;
 }
 const {PortfolioGuestService}=require('../dist/src/modules/portfolio-projects/portfolio-guest.service'),guest=new PortfolioGuestService();
 const snapshot=await guest.snapshot(JSON.stringify({project:{artistName:'Guest Fixture',email:'fixture@example.invalid',coverImageUrl:'upload:0'},artworks:[{imageUrl:'upload:0',title:'Guest work',orderIndex:0,isSelected:true}]}),[{buffer:image,size:image.length,mimetype:'image/jpeg'}]);
 const before=JSON.stringify(snapshot),pdf=await guest.preview(snapshot),preview=await guest.livePreview(snapshot);assert.equal(pdf.buffer.subarray(0,5).toString(),'%PDF-');assert(preview.pageCount>0);assert.equal(JSON.stringify(snapshot),before);
 console.log(JSON.stringify({status:'PASS',cards,decodedFormats:decoded,guestPdf:true,guestLivePreview:true,guestSnapshotUnchanged:true,network:false,providerOperations:0}));
})().catch(error=>{console.error(error);process.exitCode=1});
