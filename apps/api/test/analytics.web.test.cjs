'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const{NextRequest}=require('next/server'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const root=path.resolve(__dirname,'../../..'),consent='artboard_cookie_consent='+encodeURIComponent(JSON.stringify({version:'2026-10-10',analytics:true,updatedAt:new Date().toISOString()})),id='10000000-0000-4000-8000-000000000001';
const modules=new Map();
function load(file,mocks={}){
 const filename=path.join(root,file),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));const real=m.require.bind(m);
 m.require=name=>{if(name in mocks)return mocks[name];if(name==='./legal-policy')return load('apps/web/lib/legal-policy.ts');if(name.endsWith('.module.css'))return new Proxy({},{get:(_,key)=>String(key)});if(name.startsWith('@/'))return load('apps/web/'+name.slice(2)+'.ts');return real(name)};
 m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);return m.exports;
}
const{analyticsPage}=load('apps/web/lib/analytics.ts'),{analyticsAllowed}=load('apps/web/lib/cookie-consent.ts');
test('route allowlist excludes admin/auth/checkout/static/health and labels canonical profiles',()=>{
 for(const route of ['/admin','/api/private','/health','/artist/dashboard','/placanje','/artboard/pretplata','/_next/a.js','/unknown-secret-token'])assert.equal(analyticsPage(route),null);
 assert.equal(analyticsPage('/artboard/umjetnik/fixture'),'artist');assert.equal(analyticsPage('/artboard/umjetnik/fixture',true),'gallery');assert.equal(analyticsPage('/artboard'),'home');
 assert.equal(analyticsAllowed(''),false);assert.equal(analyticsAllowed(consent),true);assert.equal(analyticsAllowed(consent.replace('2026-10-10','old-policy')),false);
});
const route=load('apps/web/app/api/analytics/page/route.ts',{'@/lib/env':{serverEnv:{apiBaseUrl:'https://api.fixture.invalid'}}});
const request=(body,headers={})=>new NextRequest('https://fixture.invalid/api/analytics/page',{method:'POST',headers:{origin:'https://fixture.invalid','sec-fetch-site':'same-origin','content-type':'application/json',cookie:consent,...headers},body:JSON.stringify(body)});
test('ingest OFF is a no-op; missing consent, bot/admin/prefetch/cross-origin never forwards',async()=>{
 const fetch=global.fetch;let called=0;global.fetch=async()=>{called++;return new Response(null,{status:202})};
 try{
  process.env.ANALYTICS_VISITORS_ENABLED='false';assert.equal((await route.POST(request({}))).status,204);
  process.env.ANALYTICS_VISITORS_ENABLED='true';process.env.ANALYTICS_INGEST_SECRET='synthetic-secret-that-is-long-enough-123';
  for(const headers of [{cookie:''},{'user-agent':'Googlebot'},{cookie:consent+'; artboard_admin_session=synthetic'},{purpose:'prefetch'},{origin:'https://outside.invalid'}])assert([204,403].includes((await route.POST(request({},headers))).status));
  assert.equal(called,0);
 }finally{global.fetch=fetch}
});
test('ingest bounds body/shape, forwards no cookies/IP/URL, uses deadline and no redirects',async()=>{
 const fetch=global.fetch,calls=[];global.fetch=async(...args)=>{calls.push(args);return new Response(null,{status:202})};
 try{
  const valid={id,visitorId:id,sessionId:id,page:'artist'};
  assert.equal((await route.POST(request({...valid,url:'private?token=secret'}))).status,400);
  assert.equal((await route.POST(request({x:'x'.repeat(600)}))).status,413);
  assert.equal((await route.POST(request(valid))).status,202);assert.equal(calls.length,1);
  assert.equal(calls[0][1].redirect,'error');assert(calls[0][1].signal);assert(!JSON.stringify(calls[0]).includes('artboard_cookie_consent'));assert(!JSON.stringify(calls[0]).includes('user-agent'));
 }finally{global.fetch=fetch}
});
class ApiError extends Error{constructor(status){super('synthetic');this.status=status}}
function admin(data,status){return load('apps/web/components/admin-analytics.tsx',{'@/lib/admin-session':{requireAdminSession:async()=>({token:'secret-fixture'})},'@/services/analytics':{analytics:async()=>{if(status)throw new ApiError(status);return{data,capture:{queued:0,dropped:0,failures:0}}}},'@/services/api':{ApiError},'next/link':{__esModule:true,default:({children,prefetch,...props})=>React.createElement('a',props,children)}}).AdminAnalytics}
test('admin metrics SSR has independent empty, denied and unavailable states with escaped labels',async()=>{
 const html=renderToStaticMarkup(await admin({summary:[{dau:'2',wau:'3',mau:'4'}],period:[{active:'2',returning:'1'}],registrations:[{total:'1'}],daily:[{day:'2026-12-20',total:'2'}]})({kind:'users'}));assert(html.includes('DAU'));assert(html.includes('meter'));assert(!html.includes('secret-fixture'));
 const empty=renderToStaticMarkup(await admin({operations:[],guestDelivery:[]})({kind:'features'}));assert(empty.includes('Nema operacija'));
 const denied=renderToStaticMarkup(await admin({},403)({kind:'users'}));assert(denied.includes('Pristup nije omogućen'));
 const failed=renderToStaticMarkup(await admin({},503)({kind:'users'}));assert(failed.includes('nije dostupna'));assert(!failed.includes('Nema operacija'));
 const xss=renderToStaticMarkup(await admin({operations:[{feature:'<script>bad</script>',status:'READY',total:'1'}]})({kind:'features'}));assert(!xss.includes('<script>'));assert(xss.includes('&lt;script&gt;'));
});
module.exports={admin};
