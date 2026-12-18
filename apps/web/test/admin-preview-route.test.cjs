const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'../../..');
const source=fs.readFileSync(path.join(root,'apps/web/app/api/admin/portfolios/[id]/preview-pdf/route.ts'),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function route({token='admin-only-cookie',status=200,fail=false}={}){
 const calls=[],exports={};vm.runInNewContext(code,{exports,URL,Response,Request,require(name){if(name==='@/lib/admin-session')return{getAdminSessionToken:async()=>token};if(name==='@/lib/env')return{serverEnv:{apiBaseUrl:'https://api.example.invalid'}};throw Error(name)},async fetch(url,options){calls.push({url,options});if(fail)throw Error('internal network failure');return new Response(status===200?'%PDF-synthetic':'Denied',{status,headers:{'content-type':status===200?'application/pdf':'application/json'}})}});
 return{get:id=>exports.GET(new Request('https://example.invalid/admin'),{params:Promise.resolve({id})}),calls};
}
const id='11111111-1111-4111-8111-111111111111';
test('Admin PDF proxy uses admin endpoint and secure cookie, preserves PDF/no-store headers',async()=>{const h=route(),r=await h.get(id);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(h.calls[0].url,'https://api.example.invalid/admin/portfolio-projects/'+id+'/preview-pdf');assert.equal(h.calls[0].options.headers.Authorization,'Bearer admin-only-cookie');assert.equal(await r.text(),'%PDF-synthetic')});
test('Missing session or malformed ID never reach backend',async()=>{const no=route({token:null});assert.equal((await no.get(id)).status,401);assert.equal(no.calls.length,0);const invalid=route();assert.equal((await invalid.get('../private')).status,404);assert.equal(invalid.calls.length,0)});
test('Backend denial is preserved; transport errors become a safe retryable response',async()=>{assert.equal((await route({status:401}).get(id)).status,401);const r=await route({fail:true}).get(id);assert.equal(r.status,502);assert(!(await r.text()).includes('internal network failure'))});
