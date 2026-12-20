'use strict';
// Offline production-image fixture. No AppModule, dotenv, DB, R2 or credentials.
const assert=require('node:assert/strict'),path=require('node:path'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'../../..'),req=createRequire(path.join(root,'apps/api/package.json'));
require(path.join(root,'apps/api/dist/src/config/deployment-profile')).readDeploymentProfile();
delete process.env.ARTBOARD_DEPLOYMENT_PROFILE; // Explicitly install offline-only fixtures after validating inherited configuration.
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'fixture',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'fixture',R2_PUBLIC_URL:'https://fixture.invalid'});
global.fetch=async()=>{throw Error('Network forbidden in native promotion fixture')};
(async()=>{
  const started=Date.now(),sharp=req('sharp');
  const png=await sharp({create:{width:600,height:400,channels:3,background:'#2478ae'}}).png().toBuffer();
  const data='data:image/png;base64,'+png.toString('base64');
  const {PromotionGenerator}=require(path.join(root,'apps/api/dist/src/modules/promotions/promotion.generator'));
  const {catalog,selectionRules,rendererVersionFor,selected,supportsSvg}=req('@artboard/promotion-renderer');
  const generator=new PromotionGenerator({readQrSourceImage:async()=>data});
  assert.throws(()=>req.resolve('playwright-core'),{code:'MODULE_NOT_FOUND'});
  assert.equal(generator.capabilities.chromium,false);
  const base={name:'Fixture \u0402\u0443\u0440\u043e \u0409\u0438\u0459\u0430\u043d\u0430',avatar:data,form:'n',profileUrl:'https://fixture.invalid/artboard/umjetnik/fixture',shortUrl:'fixture.invalid/fixture',qrPath:'M4 4h1v1h-1z',qrView:'0 0 29 29',year:2026,
    works:Array.from({length:9},(_,i)=>({id:'work-'+i,title:'\u0420\u0430\u0434 '+i,description:'Latinica i \u045b\u0438\u0440\u0438\u043b\u0438\u0446\u0430.',imageUrl:data}))};
  let variants=0,palettes=0,slides=0,bytes=0;
  for(const [template,group] of catalog.templates.entries())for(const [version,definition] of group.vers.entries()){
    variants++;
    for(const color of ['light','dark']){
      if(!definition[color==='light'?1:2])continue;
      const count=selectionRules({template,version}).max;
      const config={template,version,color,language:'ME',name:base.name,instagram:'@fixture',title:'Naslov',description:'Opis.',signature:'logo',publicationTitle:'Umjetnicki radovi',collectionTitle:'Kolekcija',artworkIds:base.works.slice(0,count).map(w=>w.id)};
      const snapshot={config,source:{...base,works:base.works.slice(0,count)},rendererVersion:rendererVersionFor(config,base)};
      assert(supportsSvg(config,base));const before=JSON.stringify(snapshot);let actual=0;
      await generator.generate(snapshot,async(body,index)=>{
        const meta=await sharp(body).metadata();assert.equal(index,actual++);assert.deepEqual([meta.format,meta.width,meta.height],['png',1080,1440]);assert(body.length<=12*1024*1024);bytes+=body.length;
      });
      assert.equal(actual,selected(config,snapshot.rendererVersion).slides);assert.equal(JSON.stringify(snapshot),before);slides+=actual;palettes++;
    }
  }
  assert.equal(variants,31);
  const config={template:7,version:0,color:'light',language:'ME',name:base.name,instagram:'@fixture',title:'Naslov',description:'',signature:'logo',artworkIds:['work-0','work-1']};
  const abort=new AbortController();let callbacks=0;
  await assert.rejects(generator.generate({config,source:base,rendererVersion:rendererVersionFor(config,base)},async()=>{callbacks++;abort.abort();},abort.signal),{name:'AbortError'});assert.equal(callbacks,1);
  console.log(JSON.stringify({status:'PASS',platform:process.platform,architecture:process.arch,node:process.version,sharp:sharp.versions.sharp,variants,palettes,slides,pngBytes:bytes,elapsedMs:Date.now()-started,cpu:process.cpuUsage(),maxRssKiB:process.resourceUsage().maxRSS,cancellation:'PASS',browserLookups:0,dbWrites:0,storageWrites:0,emails:0}));
})().catch(error=>{console.error(error);process.exitCode=1});
