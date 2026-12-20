// Real PNG rendering, synthetic images only. No database/provider access.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto');
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://test:test@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://storage.invalid',ADMIN_AUTH_SECRET:'isolated-svg-test',SITE_BASE_URL:'https://example.invalid',RESEND_API_KEY:''});
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const sharp=require('sharp');
const {PromotionGenerator}=require('../src/modules/promotions/promotion.generator');
const {generateSvgPromotion,promotionTextOutlines}=require('../src/modules/promotions/promotion-svg.generator');
const {graphicSvg,graphicHTML,rendererVersionFor,contentKey,supportsSvgClassic,selected,view,initialState,renderGraphic}=require('@artboard/promotion-renderer');
const {createElement,Fragment}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const source={name:'Nadežda Bojana Babović',avatar:'https://storage.invalid/avatar',form:'f',profileUrl:'https://example.invalid/test',shortUrl:'example.invalid/test',year:2026,works:Array.from({length:9},(_,i)=>({id:'work-'+i,title:'Rad '+i,imageUrl:'https://storage.invalid/'+i}))};
const config={template:0,version:0,color:'light',language:'ME',name:source.name,instagram:'@test',artworkIds:['work-2','work-0'],title:null,description:'',signature:'instagram'};
const snapshot=(c=config)=>({config:c,source:{...source,works:c.artworkIds.map(id=>source.works.find(w=>w.id===id))},rendererVersion:rendererVersionFor(c)});
const usage={plan:'FREE',used:0,reserved:0,limit:1,remaining:1,purchased:0};
const png=async color=>sharp({create:{width:240,height:320,channels:3,background:color}}).png().toBuffer();
const uri=buffer=>'data:image/png;base64,'+buffer.toString('base64');

test('Classic gets a new immutable renderer identity; historical Classic stays HTML and other current templates get native output',()=>{
  assert.equal(rendererVersionFor(config),14);
  assert.notEqual(contentKey(config,source),contentKey(config,source,2));
  for(let version=1;version<=9;version++){
    const old={...snapshot(),rendererVersion:version};assert.equal(graphicSvg(old),null);assert(!graphicHTML(old).includes('data-promotion-svg='));
  }
  assert(graphicSvg(snapshot({...config,version:1})).includes('data-promotion-svg='));
  assert(supportsSvgClassic(config));
  assert(!supportsSvgClassic({...config,name:'Artist 漢字'}));
  assert.equal(rendererVersionFor({...config,name:'Artist 漢字'}),14);
  assert.equal(graphicSvg(snapshot({...config,name:'Artist 漢字'})),null);
});

test('preview and export contain exactly the same SVG for both colors, languages, signatures and selected slides',()=>{
  for(const color of ['light','dark'])for(const language of ['ME','EN'])for(const signature of ['logo','instagram']){
    const c={...config,color,language,signature};
    for(let slide=0;slide<2;slide++){
      const v=view(color,{...initialState(c,source,usage),slide},source,()=>{},{history:[]},usage);
      const preview=renderToStaticMarkup(renderGraphic(color,v,createElement,Fragment)),svg=graphicSvg(snapshot(c),slide);
      assert(preview.includes(svg));assert(svg.includes(`data-promotion-work="${c.artworkIds[slide]}"`));
      assert(svg.includes(language==='EN'?'ARTBOARD ARTIST':'ARTBOARD UMJETNICA'));
      assert(!svg.includes('<foreignObject'));assert(!svg.includes('<script'));
    }
  }
});

test('SVG escapes text and attributes; font tables match the checked-in font bytes',()=>{
  const svg=graphicSvg(snapshot({...config,name:'Ivona <script>',instagram:'@x" onload="x'}));
  assert(svg.includes('&lt;script&gt;'));assert(!svg.includes('<script>'));assert(!svg.includes('" onload="'));
  const metrics=require('@artboard/promotion-renderer/svg-font-metrics.json');
  assert.equal(metrics.sha256,createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../../web/app/fonts/Alcyone-Bold.woff2'))).digest('hex'));
  const outlined=promotionTextOutlines(svg);assert(!outlined.includes('<text'));assert(outlined.includes('<path'));
});

test('Classic generates real PNGs without consulting or launching Chrome, preserving source/order and callback backpressure',async()=>{
  const calls=[],red=await png('#ef2233'),blue=await png('#2255ef');
  const generator=new PromotionGenerator({readQrSourceImage:async(url,max)=>{calls.push({url,max});return uri(url.endsWith('/2')?red:blue);}});
  generator.executable=()=>{throw Error('Chrome must not be consulted for native export');};
  const snap=snapshot(),before=JSON.stringify(snap),files=[];
  let release,entered;
  const blocked=new Promise(r=>release=r),first=new Promise(r=>entered=r);
  const running=generator.generate(snap,async(buffer,index)=>{files.push({buffer,index});if(index===0){entered();await blocked;}});
  await first;assert.equal(files.length,1);release();await running;
  assert.deepEqual(files.map(f=>f.index),[0,1]);assert.equal(JSON.stringify(snap),before);
  assert.deepEqual(calls.map(c=>c.max),[4500,4500,undefined]);
  for(const file of files){const meta=await sharp(file.buffer).metadata();assert.equal(meta.format,'png');assert.equal(meta.width,1080);assert.equal(meta.height,1440);assert(file.buffer.length<12*1024*1024);}
  const sample=async file=>[...(await sharp(file.buffer).extract({left:400,top:500,width:1,height:1}).removeAlpha().raw().toBuffer())];
  assert.deepEqual(await sample(files[0]),[239,34,51]);assert.deepEqual(await sample(files[1]),[34,85,239]);
});

test('all nine selected works and extreme contain crops remain valid, including PNG transparency',async()=>{
  const bytes=await sharp({create:{width:320,height:240,channels:4,background:{r:30,g:120,b:220,alpha:.5}}}).png().toBuffer();
  const c={...config,color:'dark',artworkIds:source.works.map(w=>w.id),artworkEdits:source.works.map(w=>({artworkId:w.id,crop:{fit:'contain',zoom:.25,x:-100,y:200}}))};
  const generator=new PromotionGenerator({readQrSourceImage:async()=>uri(bytes)});generator.executable=()=>{throw Error('Unexpected browser lookup');};
  const slides=[];await generator.generate(snapshot(c),async(body,i)=>{slides.push(i);assert.equal((await sharp(body).metadata()).height,1440);});
  assert.deepEqual(slides,Array.from({length:9},(_,i)=>i));assert.equal(selected(c).slides,9);
});

test('native export refuses non-normalized URLs and obeys abort and failed delivery callbacks',async()=>{
  await assert.rejects(()=>generateSvgPromotion(snapshot(),async()=>{}),/normalized PNG/);
  const bytes=await png('red'),generator=new PromotionGenerator({readQrSourceImage:async()=>uri(bytes)});
  const controller=new AbortController();controller.abort();let delivered=0;
  await assert.rejects(()=>generator.generate(snapshot(),async()=>delivered++,controller.signal),{name:'AbortError'});assert.equal(delivered,0);
  await assert.rejects(()=>generator.generate(snapshot(),async()=>{delivered++;throw Error('Storage interrupted');}),/Storage interrupted/);assert.equal(delivered,1);
});

test('availability is per template when Chrome is absent, and unavailable layouts fail before quota reservation',async()=>{
  const generator=new PromotionGenerator({});generator.executable=()=>undefined;
  assert.equal(generator.available,true);assert.deepEqual(generator.capabilities,{svgClassic:true,svg:true,chromium:false});
  assert.equal(generator.availableFor(config),true);assert.equal(generator.availableFor({...config,version:1}),true);
  assert.equal(generator.availableFor({...config,name:'Artist 漢字'}),false);
  const {PromotionsService}=require('../src/modules/promotions/promotions.service');
  let reservations=0;
  const tx={promotionGeneration:{findUnique:async()=>null,findFirst:async()=>null,create:async()=>{reservations++;}}};
  const service=new PromotionsService({$transaction:async callback=>callback(tx)},{available:true},generator);
  service.requireReady=async()=>{};service.source=async()=>({source,account:{isActive:true}});service.lock=async()=>({isActive:true});
  await assert.rejects(()=>service.generate('fixture-owner',{config:{...config,version:1,name:'Artist \u6f22\u5b57'},operationKey:'fixture'}),error=>error.getStatus()===400);
  assert.equal(reservations,0);
});
