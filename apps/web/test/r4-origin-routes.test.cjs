'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module');
const root=path.resolve(__dirname,'../../..'),req=Module.createRequire(path.join(root,'apps/web/package.json')),ts=req('typescript');
let token=null;const calls=[];
function loader(){const cache=new Map();return function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,m);const original=m.require.bind(m);m.require=id=>{
 if(id==='@/lib/artist-session')return{getArtistSessionToken:async()=>token};
 if(id==='@/lib/admin-session')return{getAdminSessionToken:async()=>token};
 if(id==='@/lib/env')return{serverEnv:{apiBaseUrl:'http://synthetic-api.invalid'}};
 if(id==='@/lib/observability')return{upstreamRequestId:()=>null,webObservation(){}};
 const p=id.startsWith('@/')?path.join(root,'apps/web',id.slice(2)):path.resolve(path.dirname(file),id);
 if((id.startsWith('.')||id.startsWith('@/'))&&fs.existsSync(p+'.ts'))return load(p+'.ts');return original(id);
 };m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports}}
test('Generator POST generations and PUT draft, and Portfolio live-preview accept canonical public origin behind internal Next URL',async()=>{
 const saved=global.fetch;global.fetch=async(url,init)=>{calls.push({url:String(url),method:init.method,auth:new Headers(init.headers).get('Authorization')});return Response.json({ok:true})};
 const prior={profile:process.env.ARTBOARD_DEPLOYMENT_PROFILE,site:process.env.SITE_BASE_URL};
 process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';process.env.SITE_BASE_URL='https://artstudio360.me';
 try{
  const load=loader(),generator=load('apps/web/app/api/artist/promotions/[[...path]]/route.ts'),portfolio=load('apps/web/app/api/portfolio-editor/[action]/route.ts');
  const cases=[{handler:generator.POST,method:'POST',path:'/api/artist/promotions/generations',params:{path:['generations']}},{handler:generator.PUT,method:'PUT',path:'/api/artist/promotions/draft',params:{path:['draft']}},{handler:portfolio.POST,method:'POST',path:'/api/portfolio-editor/live-preview?paged=1',params:{action:'live-preview'}}];
  for(const c of cases){
   const make=origin=>new Request('https://0.0.0.0:3000'+c.path,{method:c.method,headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{}),'sec-fetch-site':'same-origin','x-forwarded-host':'attacker.invalid'},body:'{}'});
   token=null;assert.equal((await c.handler(make('https://artstudio360.me'),{params:Promise.resolve(c.params)})).status,401);const before=calls.length;
   token='synthetic-account-token';for(const origin of ['https://attacker.invalid','https://0.0.0.0:3000',null])assert.equal((await c.handler(make(origin),{params:Promise.resolve(c.params)})).status,403);
   assert.equal(calls.length,before);assert.equal((await c.handler(make('https://artstudio360.me'),{params:Promise.resolve(c.params)})).status,200);assert.equal(calls.at(-1).auth,'Bearer synthetic-account-token');assert.equal(calls.at(-1).method,c.method);
  }
  assert(calls.at(-1).url.endsWith('/portfolio-projects/editor/live-preview?paged=1'));
 }finally{global.fetch=saved;for(const[k,v]of [['ARTBOARD_DEPLOYMENT_PROFILE',prior.profile],['SITE_BASE_URL',prior.site]])if(v===undefined)delete process.env[k];else process.env[k]=v}
});
test('private BFF forwards only bounded numeric Retry-After and preserves no-store',async()=>{
 const saved=global.fetch;token='synthetic-admin-token';let retry='2';global.fetch=async()=>Response.json({code:'PRIVATE_FILE_BUSY'},{status:503,headers:{'Retry-After':retry}});
 try{const handler=loader()('apps/web/app/api/admin/submissions/[id]/files/[fileId]/route.ts');
  const request=new Request('https://example.invalid/api/admin/submissions/file');
  const context={params:Promise.resolve({id:'10000000-0000-4000-8000-000000000001',fileId:'10000000-0000-4000-8000-000000000002'})};
  for(const value of ['2','60','61','9999','bad']){retry=value;const result=await handler.GET(request,context);assert.equal(result.status,503);assert.equal(result.headers.get('retry-after'),['2','60'].includes(value)?value:null);assert.equal(result.headers.get('cache-control'),'private, no-store');assert.equal((await result.json()).code,'PRIVATE_FILE_BUSY')}
 }finally{global.fetch=saved}
});
