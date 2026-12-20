'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),{EventEmitter}=require('node:events');
const root=path.resolve(__dirname,'../../..'),req=Module.createRequire(path.join(root,'apps/api/package.json')),ts=req('typescript'),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,m);const original=m.require.bind(m);m.require=id=>{const p=path.resolve(path.dirname(file),id)+'.ts';return id.startsWith('.')&&fs.existsSync(p)?load(p):original(id)};m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,emitDecoratorMetadata:true,esModuleInterop:true}}).outputText,file);return m.exports}
const {PrivateFileQueue,deliverPrivateFile}=load('apps/api/src/common/private-file-delivery.ts');
const {PrivateFileError}=load('apps/api/src/common/private-file-errors.ts');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const data={body:Buffer.from('synthetic'),mimeType:'image/png'};
class Response extends EventEmitter{destroyed=false;headers={};setHeader(k,v){this.headers[k]=v}send(v){this.body=v;return this}off(...a){return super.off(...a)}destroy(){this.destroyed=true;this.emit('close')}finish(){this.emit('finish')}}
test('two active deliveries and bounded FIFO waiting; duplicate release cannot increase capacity',async()=>{
 const q=new PrivateFileQueue(2,4,1000),a=new AbortController(),r1=await q.acquire(a.signal),r2=await q.acquire(a.signal),order=[];
 const p3=q.acquire(a.signal).then(r=>{order.push(3);return r}),p4=q.acquire(a.signal).then(r=>{order.push(4);return r});
 await sleep(5);assert.deepEqual(order,[]);r1();r1();const r3=await p3;assert.deepEqual(order,[3]);r2();const r4=await p4;assert.deepEqual(order,[3,4]);r3();r4();
});
test('queue full, wait timeout and waiting abort are bounded and do not acquire a slot',async()=>{
 const q=new PrivateFileQueue(2,1,15),a=new AbortController(),r1=await q.acquire(a.signal),r2=await q.acquire(a.signal);
 const waiting=q.acquire(a.signal);const rejected=assert.rejects(waiting,e=>e.code==='PRIVATE_FILE_BUSY');
 await assert.rejects(q.acquire(a.signal),e=>e.code==='PRIVATE_FILE_BUSY');await Promise.all([rejected,sleep(30)]);
 const b=new AbortController(),p=q.acquire(b.signal),aborted=assert.rejects(p);b.abort();await aborted;r1();r2();const r3=await q.acquire(a.signal);r3();
});
test('holds capacity through slow response completion, including PDF headers',async()=>{
 const q=new PrivateFileQueue(1,2,1000),a=new Response(),b=new Response();let calls=0;
 await deliverPrivateFile(a,async()=>({...data,mimeType:'application/pdf'}),q);const wait=deliverPrivateFile(b,async()=>{calls++;return data},q);
 await sleep(10);assert.equal(calls,0);assert.match(a.headers['Content-Disposition'],/attachment/);assert.equal(a.headers['Cache-Control'],'private, no-store');
 a.finish();await wait;assert.equal(calls,1);b.finish();
});
test('disconnect during ignored cancellation retains slot until the read settles',async()=>{
 const q=new PrivateFileQueue(1,2,1000),a=new Response(),b=new Response();let resolve,started=0;
 const first=deliverPrivateFile(a,()=>new Promise(r=>{resolve=r}),q);await sleep(5);a.destroy();
 const second=deliverPrivateFile(b,async()=>{started++;return data},q);await sleep(10);assert.equal(started,0);
 resolve(data);await first;await second;assert.equal(a.body,undefined);assert.equal(started,1);b.finish();
});
test('waiting disconnect removes request without loading it',async()=>{
 const q=new PrivateFileQueue(1,2,1000),a=new Response(),b=new Response();await deliverPrivateFile(a,async()=>data,q);let loads=0;
 const wait=deliverPrivateFile(b,async()=>{loads++;return data},q);b.destroy();await wait;assert.equal(loads,0);a.finish();
});
test('failure releases exactly once, classifies busy and integrity distinctly, recovers',async()=>{
 const q=new PrivateFileQueue(1,0),a=new Response(),b=new Response(),c=new Response();await deliverPrivateFile(a,async()=>data,q);
 await assert.rejects(deliverPrivateFile(b,async()=>data,q),e=>e.code==='PRIVATE_FILE_BUSY');assert.equal(b.headers['Retry-After'],'2');a.finish();
 await assert.rejects(deliverPrivateFile(c,async()=>{throw new PrivateFileError('PRIVATE_FILE_INTEGRITY_MISMATCH')},q),e=>e.code==='PRIVATE_FILE_INTEGRITY_MISMATCH');assert.equal(c.headers['Retry-After'],undefined);
 const d=new Response();await deliverPrivateFile(d,async()=>data,q);d.finish();
});
test('overall deadline cancels reads and bounds slow consumers',async()=>{
 const q=new PrivateFileQueue(1,1),a=new Response();const pending=deliverPrivateFile(a,signal=>new Promise((ok,fail)=>signal.addEventListener('abort',()=>fail(signal.reason),{once:true})),q,15);
 await Promise.all([assert.rejects(pending,e=>e.code==='PRIVATE_FILE_READ_UNAVAILABLE'),sleep(30)]);
 const b=new Response();await deliverPrivateFile(b,async()=>data,q,15);await sleep(30);assert.equal(b.destroyed,true);
 const r=await q.acquire(new AbortController().signal);r();
});
test('observability and HTTP errors expose only safe private-file codes',()=>{
 const {classifyError,safeEvent}=load('apps/api/src/observability/telemetry.ts');const {GlobalHttpExceptionFilter}=load('apps/api/src/common/filters/http-exception.filter.ts');
 for(const code of ['PRIVATE_FILE_BUSY','PRIVATE_FILE_READ_UNAVAILABLE','PRIVATE_FILE_INTEGRITY_MISMATCH','PRIVATE_FILE_CONFIGURATION']){
  const error=new PrivateFileError(code);assert.equal(classifyError(error),code);assert.equal(safeEvent('http.failed',{error}).errorCode,code);
  let body;const response={setHeader(){},status(){return this},json(v){body=v}};
  new GlobalHttpExceptionFilter().catch(error,{switchToHttp:()=>({getRequest:()=>({route:{path:'/private/:id'},method:'GET'}),getResponse:()=>response})});assert.equal(body.code,code);
 }
 const hostile={code:'private@synthetic.invalid',message:'Bearer synthetic-secret',stack:'synthetic reset link'};
 assert.equal(classifyError(hostile),'UNKNOWN');assert(!JSON.stringify(safeEvent('http.failed',{error:hostile})).includes('synthetic-secret'));
});
