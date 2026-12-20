'use strict';
// Synthetic fixtures only. No dotenv, database, provider credentials or network.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});
require('../src/config/deployment-profile').readDeploymentProfile();delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;
Object.assign(process.env,{NODE_ENV:'test',APP_ENV:'test',DATABASE_URL:'postgresql://fixture:fixture@127.0.0.1:1/unused',R2_ACCOUNT_ID:'unused',R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',R2_PUBLIC_URL:'https://fixture.invalid',ADMIN_AUTH_SECRET:'native-only-fixture',RESEND_API_KEY:''});
require('ts-node').register({project:path.join(__dirname,'../tsconfig.json'),transpileOnly:true});require('reflect-metadata');
const r=require('@artboard/promotion-renderer'),text=require('@artboard/promotion-renderer/native-text.cjs'),sharp=require('sharp');
const {PromotionGenerator}=require('../src/modules/promotions/promotion.generator'),{promotionTextOutlines,usesSvgPromotion}=require('../src/modules/promotions/promotion-svg.generator'),{PromotionsService}=require('../src/modules/promotions/promotions.service');
const config={template:1,version:0,color:'light',language:'ME',name:'\u0402\u0443\u0440\u043e \u041c\u0430\u0441\u043e\u043d\u0438\u0447\u0438\u045b',instagram:'@artboard',title:'Rad',description:'Opis',collectionTitle:'Kolekcija',publicationTitle:'Objava',signature:'logo',artworkIds:['w0']};
const source={name:config.name,avatar:null,form:'n',profileUrl:'https://fixture.invalid/artist',shortUrl:'fixture.invalid/artist',qrPath:'',qrView:'0 0 1 1',year:2026,works:[{id:'w0',title:'Rad',description:'Opis',imageUrl:'https://fixture.invalid/work'}]};
test('new renderer identity is always native, including unsupported input; never select historical HTML',()=>{
  for(let template=0;template<r.catalog.templates.length;template++)for(let version=0;version<r.catalog.templates[template].vers.length;version++)assert.equal(r.rendererVersionFor({...config,template,version,name:'\u{1f642}'}),14);
  for(const title of ['\u{1f642}','\u4f5c\u54c1','A\u200dB','A\ufe0f','\u0000','\uffff','\ufdd0','\u{10ffff}'])assert(r.promotionTextIssues({...config,title},source).some(i=>i.field==='title'));
  assert.equal(r.promotionTextIssues({...config,name:'\u0110uro Masoni\u010di\u0107',title:'Cafe\u0301'},source).length,0);
  assert.equal(r.normalizeConfig({...config,title:'Cafe\u0301'}).title,'Caf\u00e9');
});
test('source overrides and Photo Dump counts cannot switch renderer revisions',()=>{
  const works=Array.from({length:9},(_,i)=>({...source.works[0],id:'w'+i,title:'\u4f5c\u54c1'}));
  const c={...config,template:3,version:1,artworkIds:works.map(w=>w.id),artworkEdits:works.map(w=>({artworkId:w.id,title:'Rad'}))};
  assert(r.supportsSvg(c,{...source,works}));assert.equal(r.selected(c).slides,1);
  assert(r.promotionTextIssues({...c,artworkEdits:[]},{...source,works}).some(i=>i.field==='works.w0.title'));
});

test('regional Latin, Serbian/Montenegrin Cyrillic, NFC, symbols and hidden input have one bounded native contract',()=>{
  for(const value of ['\u010c\u0106\u017d\u0160\u0110 \u010d\u0107\u017e\u0161\u0111 \u015a\u0179\u015b\u017a','\u0402\u0408\u0409\u040a\u040b\u040f \u0452\u0458\u0459\u045a\u045b\u045f','Latin \u0421\u0301\u0435\u043a\u0438\u0440\u0430 \u0417\u0301\u0435\u043d\u0438\u0446\u0430','Cafe\u0301 S\u0301 Z\u0301 C\u030c','& < > " \' \u20ac $ \u00a3 \u2014 \u2013 \u2026 \u201c\u201d'])assert.deepEqual(text.unsupportedCharacters(value),[],value);
  for(const value of ['\u0301','x\u0301','\u{1f600}','A\u200dB','A\u200bB','A\u2060B','A\ufeffB','A\u00adB','A\u202eB','A\u0000B','A\u000bB','A\u007fB','\ud800'])assert(text.unsupportedCharacters(value).length,value);
  for(const field of ['name','instagram','title','description','publicationTitle','collectionTitle'])assert(r.promotionTextIssues({...config,[field]:'\u{1f600}'},source).some(i=>i.field===field),field);
  assert(r.promotionTextIssues({...config,artworkEdits:[{artworkId:'w0',description:'\u200b'}]},source).some(i=>i.field.endsWith('.description')));
  const c={...config,name:'\u0421\u0301\u0417\u0301 '.repeat(12),title:'VrloDugaRijec'.repeat(10)};
  const svg=r.graphicSvg({config:c,source},0,{});assert(svg&&!/NaN|Infinity/.test(svg));assert(!promotionTextOutlines(svg).includes('<text'));
});
test('every accepted primary/fallback glyph and uppercase/lowercase is present and outlineable at all weights',()=>{
  const tables=require('@artboard/promotion-renderer/svg-fallback-metrics.json');
  for(const cut of ['Regular','Bold'])assert.equal(createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../../web/public/generator-fonts',tables[cut].font))).digest('hex'),tables[cut].sha256);
  const primary=require('@artboard/promotion-renderer/svg-font-metrics.json');
  const values=[...new Set([...Object.keys(primary.widths),...Object.keys(tables.Regular.widths)])].map(c=>String.fromCodePoint(Number(c))).filter(c=>!text.unsupportedCharacters(c).length);
  assert(values.includes('\u0459')&&values.includes('\u045a')&&values.includes('\u0452')&&values.includes('\u045b')&&values.includes('\u045f'));
  for(const weight of [400,500,600,700,800,900])for(let i=0;i<values.length;i+=100){const value=values.slice(i,i+100).join(''),escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');const svg=promotionTextOutlines(`<svg><text x="0" y="70" font-size="60" font-weight="${weight}" fill="#000">${escape(value+value.toUpperCase()+value.toLowerCase())}</text></svg>`);assert(!svg.includes('<text'));assert(!/NaN|Infinity/.test(svg));}
});
test('all variants and palettes generate Cyrillic and Latin PNGs with no browser or network',async()=>{
  const bytes=await sharp({create:{width:120,height:160,channels:3,background:'#5783af'}}).png().toBuffer(),uri='data:image/png;base64,'+bytes.toString('base64');
  const generator=new PromotionGenerator({readQrSourceImage:async()=>uri});assert.equal(generator.capabilities.chromium,false);
  const base={...source,avatar:uri,works:Array.from({length:9},(_,i)=>({id:'w'+i,title:'\u0420\u0430\u0434 '+i,description:'\u0409\u0443\u0431\u0430\u0432 \u0458\u0435 \u0443\u043c\u0458\u0435\u0442\u043d\u043e\u0441\u0442',imageUrl:uri}))};let palettes=0;
  for(let template=0;template<r.catalog.templates.length;template++)for(let version=0;version<r.catalog.templates[template].vers.length;version++)for(const color of ['light','dark']){
    if(!r.catalog.templates[template].vers[version][color==='light'?1:2])continue;
    const c={...config,template,version,color,artworkIds:base.works.slice(0,r.selectionRules({template,version}).min).map(w=>w.id)};let count=0;
    await generator.generate({config:c,source:base,rendererVersion:14},async body=>{const m=await sharp(body).metadata();assert.deepEqual([m.width,m.height],[1080,1440]);count++;});assert.equal(count,r.selected(c).slides);palettes++;
  }
  assert.equal(palettes,51);
});
test('unsupported text rejects before transaction, quota reservation and source image fetching',async()=>{
  let transactions=0,reads=0;const service=new PromotionsService({$transaction:async()=>{transactions++;throw Error('Forbidden transaction');}},{available:true},new PromotionGenerator({readQrSourceImage:async()=>{reads++;throw Error('Forbidden image fetch');}}));
  service.requireReady=async()=>{};service.source=async()=>({source});
  await assert.rejects(service.generate('owner',{config:{...config,title:'\u{1f642}'},operationKey:'unused'}),e=>e.getStatus()===400&&e.message.includes('Naslov rada'));
  assert.equal(transactions,0);assert.equal(reads,0);await service.onModuleDestroy();
});
test('historical native revisions stay native, HTML and unknown revisions never launch a browser',async()=>{
  const c={...config,template:0,version:0,name:'Artist'},snapshot={config:c,source,rendererVersion:14},generator=new PromotionGenerator({readQrSourceImage:async()=>{throw Error('No image read for unsupported revision');}});
  for(const revision of [10,11,12,13,14])assert(usesSvgPromotion({...snapshot,rendererVersion:revision}));
  for(const revision of [1,2,3,4,5,6,7,8,9,15,0,-1,'14',null]){assert(!usesSvgPromotion({...snapshot,rendererVersion:revision}));await assert.rejects(generator.generate({...snapshot,rendererVersion:revision},async()=>{}),e=>e.getStatus()===400);}
  for(const snapshot of [{},{rendererVersion:14,config:{},source:{}}])assert.equal(usesSvgPromotion(snapshot),false);
  const code=fs.readFileSync(path.join(__dirname,'../src/modules/promotions/promotion.generator.ts'),'utf8');assert(!/playwright|puppeteer|chromium\.launch|executablePath/.test(code));
});
test('worker rejects a historical HTML snapshot under its lock without rendering or rewriting it',async()=>{
  const snapshot={config,source,rendererVersion:2},before=JSON.stringify(snapshot),updates=[];
  const tx={$queryRaw:async()=>[{id:'legacy'}],promotionGeneration:{findUniqueOrThrow:async()=>({id:'legacy',snapshot,attempts:0}),update:async data=>{updates.push(data);return data;}}};
  const service=new PromotionsService({$transaction:async callback=>callback(tx)},{available:true},{available:true,generate:async()=>{throw Error('Legacy must never render');}});
  service.ready=async()=>true;
  await service.tick();assert.equal(updates.length,1);assert.equal(updates[0].data.status,'FAILED');assert.equal(updates[0].data.errorCode,'UNSUPPORTED_NATIVE_SNAPSHOT');assert.equal(JSON.stringify(snapshot),before);await service.onModuleDestroy();
});
test('historical READY output downloads without a renderer and without reserving quota',async()=>{
  const body=Buffer.from('existing-private-png'),file={slide:0,storagePath:'fixture',contentHash:createHash('sha256').update(body).digest('hex')};let downloads=0;
  const prisma={promotionGeneration:{findFirst:async()=>({id:'ready',status:'READY',files:[file],snapshot:{config,source,rendererVersion:2},versionNumber:1}),update:async()=>{downloads++;}}};
  const service=new PromotionsService(prisma,{read:async()=>body},{generate:async()=>{throw Error('Must not render READY output');}});
  const result=await service.download('owner','ready','0');assert.deepEqual(result.body,body);assert.equal(downloads,1);await service.onModuleDestroy();
});
