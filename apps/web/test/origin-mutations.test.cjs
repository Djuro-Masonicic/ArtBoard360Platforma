'use strict';
const {test}=require('node:test'),assert=require('assert/strict'),fs=require('fs'),path=require('path'),{createRequire}=require('module');
const {inventory}=require('./origin-mutation-inventory.cjs'),root=path.resolve(__dirname,'../../..'),req=createRequire(path.join(root,'apps/web/package.json')),ts=req('typescript');
test('every exported BFF POST PUT PATCH DELETE reaches the canonical guard or is the retired no-side-effect404',()=>{
 const rows=inventory();assert(rows.length>=50);for(const row of rows)assert(row.guards.includes('canonical')||row.retired,JSON.stringify(row));
 const retired=rows.filter(x=>x.retired);assert.equal(retired.length,1);assert.match(fs.readFileSync(path.join(root,retired[0].file),'utf8'),/return new Response\(null, \{ status: 404 \}\)/);
 assert(rows.some(r=>r.method==='PUT'&&r.route.includes('/collections/')));
});
test('new guards execute before cookies, request parsing and upstream side effects on every handler',async()=>{
 const Module=require('module');process.env.ARTBOARD_DEPLOYMENT_PROFILE='vps';process.env.SITE_BASE_URL='https://artstudio360.me';
 const cache=new Map();let sideEffects=0;
 function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,m);const orig=m.require.bind(m);m.require=id=>{
  if(['@/lib/artist-session','@/lib/admin-session'].includes(id))return new Proxy({},{get(){return async()=>{sideEffects++;throw Error('Must not read cookie')}}});
  if(id==='@/lib/env')return{serverEnv:{apiBaseUrl:'http://synthetic.invalid'}};
  if(id.startsWith('@/services/'))return{ApiError:class extends Error{},apiFetch:async()=>{sideEffects++;throw Error('No upstream')}};
  const p=id.startsWith('@/')?path.join(root,'apps/web',id.slice(2)):path.resolve(path.dirname(file),id);if((id.startsWith('@/')||id.startsWith('.'))&&fs.existsSync(p+'.ts'))return load(p+'.ts');return orig(id);
 };m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports;}
 for(const row of inventory()){
  if(row.retired)continue;
  // Dynamic wrapper handlers are exercised through actual Next in HTTPS matrix.
  if(!fs.readFileSync(path.join(root,row.file),'utf8').includes('rejectInvalidRequestOrigin'))continue;
  const handler=load(row.file)[row.method];assert.equal(typeof handler,'function');
  for(const origin of [null,'null','https://evil.invalid','https://artstudio360.me.evil.invalid']){
   const r=new Request('https://0.0.0.0:3000/api/fixture',{method:row.method,headers:{...(origin?{Origin:origin}:{}),'sec-fetch-site':'same-origin'},...(row.method==='DELETE'?{}:{body:'not json'})});
   const response=await handler(r,{params:Promise.resolve({id:'10000000-0000-4000-8000-000000000001'})});assert.equal(response.status,403,row.file);
  }
 }
 assert.equal(sideEffects,0);delete process.env.ARTBOARD_DEPLOYMENT_PROFILE;
});
