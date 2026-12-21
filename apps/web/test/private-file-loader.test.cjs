'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'../../..'),req=Module.createRequire(path.join(root,'apps/web/package.json')),ts=req('typescript'),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,m);const original=m.require.bind(m);m.require=id=>{if(id.endsWith('.css'))return {__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})};let p=id.startsWith('@/')?path.resolve(root,'apps/web',id.slice(2)):path.resolve(path.dirname(file),id);if(id.startsWith('.')||id.startsWith('@/'))for(const suffix of ['.ts','.tsx'])if(fs.existsSync(p+suffix))return load(p+suffix);return original(id)};m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);return m.exports}
const {PrivateFileLoader}=load('apps/web/lib/private-file-loader.ts');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const response=()=>new Response('synthetic image',{headers:{'Content-Type':'image/png'}});
test('shared client queue delivers28, never exceeds2, deduplicates and revokes all Blob URLs',async()=>{
 let active=0,peak=0,calls=0,created=0;const revoked=[];
 const loader=new PrivateFileLoader(async()=>{calls++;active++;peak=Math.max(peak,active);await sleep(5);active--;return response()},()=>`blob:${++created}`,u=>revoked.push(u));
 const leases=Array.from({length:28},(_,i)=>loader.acquire({url:'/private/'+i}));const duplicate=loader.acquire({url:'/private/0'});
 const urls=await Promise.all(leases.map(l=>l.promise));assert.equal(await duplicate.promise,urls[0]);assert.equal(calls,28);assert.equal(peak,2);
 for(const l of leases)l.release();assert(!revoked.includes(urls[0]));duplicate.release();assert.equal(new Set(revoked).size,28);
});
test('bounded retry only for classified transient503; no retry on auth, not-found or integrity',async()=>{
 for(const [status,code] of [[401,undefined],[403,undefined],[404,undefined],[503,'PRIVATE_FILE_INTEGRITY_MISMATCH'],[503,'PRIVATE_FILE_CONFIGURATION'],[503,undefined]]){
  let calls=0;const loader=new PrivateFileLoader(async()=>{calls++;return Response.json({code},{status})});const lease=loader.acquire({url:'/private'});await assert.rejects(lease.promise);lease.release();assert.equal(calls,1);
 }
 let calls=0;const loader=new PrivateFileLoader(async()=>{calls++;return calls<3?Response.json({code:'PRIVATE_FILE_BUSY'},{status:503,headers:{'Retry-After':'0'}}):response()},()=> 'blob:ok',()=>{});
 const lease=loader.acquire({url:'/private'});assert.equal(await lease.promise,'blob:ok');assert.equal(calls,3);lease.release();
});
test('one subscriber abort cannot cancel another; final abort and immediate resubscribe are safe',async()=>{
 let calls=0,aborted=0;const loader=new PrivateFileLoader(async(_url,{signal})=>{calls++;await new Promise((ok,fail)=>{const t=setTimeout(ok,15);signal.addEventListener('abort',()=>{clearTimeout(t);aborted++;fail(Error('abort'))},{once:true})});return response()},()=> 'blob:ready',()=>{});
 const a=loader.acquire({url:'/same'}),b=loader.acquire({url:'/same'});a.release();assert.equal(await b.promise,'blob:ready');assert.equal(calls,1);b.release();
 const c=loader.acquire({url:'/strict'});const rejected=assert.rejects(c.promise);c.release();const d=loader.acquire({url:'/strict'});await rejected;assert.equal(await d.promise,'blob:ready');d.release();assert(aborted>=1);
});
test('private sources are absent from SSR HTML; public migrated images remain usable',()=>{
 const React=req('react'),{renderToString}=req('react-dom/server');const {PrivateSubmissionImage}=load('apps/web/components/private-submission-file.tsx');
 const src='https://artstudio360.me/api/admin/submissions/10000000-0000-4000-8000-000000000001/files/10000000-0000-4000-8000-000000000002';
 const html=renderToString(React.createElement(PrivateSubmissionImage,{src,alt:'synthetic'}));assert(!html.includes('src='));
 assert(renderToString(React.createElement(PrivateSubmissionImage,{src:'https://media.example.invalid/legacy.png',alt:'synthetic'})).includes('src="https://media.example.invalid/legacy.png"'));
});


test('opt-in admin image cache survives tab/lightbox unmount, stays bounded and clears on logout',async()=>{
 let calls=0; const revoked=[];
 const loader=new PrivateFileLoader(async()=>{calls++;return response()},()=>`blob:${calls}`,url=>revoked.push(url));
 const input={url:'/private/cached',retainImage:true};
 const first=loader.acquire(input), url=await first.promise; first.release();
 assert.equal(revoked.length,0);
 const revisit=loader.acquire(input);assert.equal(await revisit.promise,url);assert.equal(calls,1);revisit.release();
 for(let i=0;i<34;i++){const lease=loader.acquire({url:'/private/cache/'+i,retainImage:true});await lease.promise;lease.release()}
 assert(revoked.includes(url));assert.equal(revoked.length,3);
 loader.clear();assert.equal(new Set(revoked).size,35);
 const fresh=loader.acquire(input);await fresh.promise;assert.equal(calls,36);fresh.release();loader.clear();
});

test('revision tokens, PDFs and authorization failures cannot retain private images',async()=>{
 let calls=0;const revoked=[];
 const loader=new PrivateFileLoader(async(url)=>{calls++;
  if(url==='/denied')return Response.json({},{status:403});
  return new Response('fixture',{headers:{'Content-Type':url==='/pdf'?'application/pdf':'image/png'}});
 },()=>`blob:${calls}`,url=>revoked.push(url));
 for(const input of [{url:'/revision',token:'synthetic-only',retainImage:true},{url:'/pdf',retainImage:true}]){
  const lease=loader.acquire(input);const url=await lease.promise;lease.release();assert(revoked.includes(url));
 }
 const cached=loader.acquire({url:'/admin-image',retainImage:true}), url=await cached.promise;cached.release();
 const denied=loader.acquire({url:'/denied'});await assert.rejects(denied.promise);denied.release();assert(revoked.includes(url));loader.clear();
});

test('cached private images expire after five idle minutes',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date']});
 let calls=0;const revoked=[];
 const loader=new PrivateFileLoader(async()=>{calls++;return response()},()=>`blob:${calls}`,url=>revoked.push(url));
 const input={url:'/private/expiry',retainImage:true};
 const first=loader.acquire(input);const url=await first.promise;first.release();
 t.mock.timers.tick(299999);assert(!revoked.includes(url));
 t.mock.timers.tick(2);assert(revoked.includes(url));
 const next=loader.acquire(input);await next.promise;assert.equal(calls,2);next.release();loader.clear();
});
