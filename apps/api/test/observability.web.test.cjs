'use strict';
// Server rendering with module-scoped mocks. No Next server, DB or network.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const root=path.resolve(__dirname,'../../..'),reader='10000000-0000-4000-8000-000000000001';
class ApiError extends Error{constructor(status){super('synthetic failure');this.status=status}}
function page(rows=[],failure,detail){
 const filename=path.join(root,'apps/web/app/admin/application-logs/page.tsx');
 const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));
 const real=m.require.bind(m),capture={enabled:true,databaseEnabled:true,queued:0,dropped:3,failures:0,written:1,cooldown:false,stdoutDropped:0,retentionEnabled:false};
 m.require=id=>{
  if(id==='@/lib/admin-session')return{requireAdminSession:async()=>({token:'synthetic-token'})};
  if(id==='@/services/api')return{ApiError};
  if(id==='@/services/application-logs')return{applicationLogs:async()=>{if(failure)throw new ApiError(failure);return{items:rows,from:'2026-12-19T12:00:00.000Z',to:'2026-12-20T12:00:00.000Z',nextCursor:rows.length?'2026-12-20T11:00:00.000Z~'+reader:null,capture}},applicationLog:async()=>detail};
  if(id.endsWith('.module.css'))return new Proxy({},{get:(_,key)=>String(key)});
  if(id==='next/link')return{__esModule:true,default:({children,prefetch,...props})=>React.createElement('a',props,children)};
  return real(id);
 };
 m._compile(code,filename);return m.exports.default;
}
test('admin SSR keeps filters, readable state, pinned pagination, and detail context',async()=>{
 const row={id:reader,occurredAt:'2026-12-20T11:00:00.000Z',module:'generator',service:'worker',level:'ERROR',eventName:'generator.attempt.failed',message:'Generator attempt failed',errorCode:'ECONNRESET',requestId:reader,correlationId:reader,actorType:'ARTIST',actorId:reader,entityId:reader,attempt:1,release:'unknown',metadata:{statusCode:503}};
 const html=renderToStaticMarkup(await page([row],undefined,row)({searchParams:Promise.resolve({event:reader})}));
 assert(html.includes('Aplikativne greške'));assert(html.includes('Generator attempt failed'));assert(html.includes('ECONNRESET'));assert(html.includes('Odbačeno iz reda: 3'));assert(html.includes('Detalji događaja'));assert(html.includes('cursor='));assert(html.includes('from='));assert(!html.includes('synthetic-token'));assert(!html.includes('example.invalid'));
});
test('unavailable/denied/rate limit states are distinct from an empty successful list',async()=>{
 for(const [status,text]of[[403,'nemaš dodijeljeno pravo'],[503,'trenutno nije dostupna'],[429,'limit pregleda']]){
  const html=renderToStaticMarkup(await page([],status)({}));assert(html.includes(text));assert(!html.includes('Nema zabilježenih grešaka'));
 }
 const empty=renderToStaticMarkup(await page()({}));assert(empty.includes('Nema zabilježenih grešaka'));
});
test('log text is escaped, never treated as HTML',async()=>{
 const html=renderToStaticMarkup(await page([{id:reader,occurredAt:'2026-12-20T11:00:00.000Z',module:'qr',level:'ERROR',message:'<script>alert(1)</script>',eventName:'qr.failed',errorCode:'UNKNOWN'}])({}));
 assert(!html.includes('<script>alert(1)</script>'));assert(html.includes('&lt;script&gt;'));
});
test('web diagnostics contain no raw exception, body, URL or browser log',()=>{
 const filename=path.join(root,'apps/web/lib/observability.ts'),code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));m._compile(code,filename);
 const {webObservation,upstreamRequestId}=m.exports;
 assert.equal(upstreamRequestId(new Response(null,{headers:{'x-request-id':'token=secret'}})),undefined);
 assert.equal(upstreamRequestId(new Response(null,{headers:{'x-request-id':reader}})),reader);
 const previous=process.env.OBSERVABILITY_ENABLED,write=process.stdout.write;let lines=[];
 try{process.env.OBSERVABILITY_ENABLED='true';process.stdout.write=line=>{lines.push(line);return true};webObservation('web.upstream.failed','generator',reader,503);assert.equal(lines.length,1);assert.equal(JSON.parse(lines[0]).requestId,reader);assert(!lines[0].includes('Bearer'));global.window={};webObservation('web.upstream.failed','api');assert.equal(lines.length,1)}finally{delete global.window;process.stdout.write=write;if(previous===undefined)delete process.env.OBSERVABILITY_ENABLED;else process.env.OBSERVABILITY_ENABLED=previous}
});
