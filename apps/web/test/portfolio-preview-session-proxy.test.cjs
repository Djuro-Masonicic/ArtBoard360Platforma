// Test the actual Next route with isolated session and upstream HTTP adapters.
const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module'),{test}=require('node:test'),{build}=require('esbuild');
test('standalone preview uses only the server session, keeps anonymous previews marked and falls back after login expiry',async()=>{
 const root=path.resolve(__dirname,'../../..');
 const result=await build({entryPoints:[path.join(root,'apps/web/app/api/portfolio-commerce/[...operation]/route.ts')],bundle:true,write:false,platform:'node',format:'cjs',tsconfig:path.join(root,'apps/web/tsconfig.json'),plugins:[{name:'isolated-session',setup(b){
  b.onResolve({filter:/^(next\/headers|@\/lib\/(env|artist-session))$/},args=>({path:args.path,namespace:'isolated'}));
  b.onLoad({filter:/.*/,namespace:'isolated'},args=>({loader:'js',contents:args.path==='next/headers'?'export async function cookies(){return{set(){throw Error("Preview must not write cookies")}}}':args.path==='@/lib/env'?'export const serverEnv={apiBaseUrl:"https://api.invalid"}':'export async function getArtistSessionToken(){return globalThis.__previewSession??null}'}));
 }}]});
 const compiled=new Module('isolated-preview-route',module);compiled.paths=module.paths;compiled._compile(result.outputFiles[0].text,'isolated-preview-route.cjs');
 const {POST}=compiled.exports,originalFetch=global.fetch,calls=[];let expired=false;
 global.fetch=async(url,options)=>{calls.push({url,headers:options.headers,document:options.body.get('document')});return new Response(JSON.stringify({watermarked:!String(url).includes('standalone-preview')}),{status:expired&&String(url).includes('standalone-preview')?401:200,headers:{'Content-Type':'application/json','X-Portfolio-Watermarked':String(!String(url).includes('standalone-preview'))}})};
 const post=()=>{const form=new FormData();form.set('document',JSON.stringify({project:{artistName:'Test'},artworks:[]}));return POST(new Request('http://localhost:3000/api/portfolio-commerce/guest/live-preview?paged=1&detail=1&watermarked=false',{method:'POST',headers:{Origin:'http://localhost:3000',Authorization:'Bearer forged-client-token'},body:form}),{params:Promise.resolve({operation:['guest','live-preview']})})};
 try{
  global.__previewSession=null;let response=await post();assert.equal(response.status,200);assert(calls[0].url.includes('/portfolio-commerce/guest/live-preview?detail=1&paged=1'));assert.equal(calls[0].headers,undefined);assert(!calls[0].url.includes('watermarked'));assert.equal((await response.json()).watermarked,true);
  global.__previewSession='verified-server-session';response=await post();assert(calls[1].url.includes('/portfolio-projects/editor/standalone-preview'));assert.equal(calls[1].headers.Authorization,'Bearer verified-server-session');assert.equal((await response.json()).watermarked,false);
  expired=true;response=await post();assert.equal(response.status,200);assert.equal((await response.json()).watermarked,true);assert(calls[2].url.includes('/standalone-preview'));assert(calls[3].url.includes('/guest/live-preview'));assert.equal(calls[3].headers,undefined);assert.equal(calls[2].document,calls[3].document);
 }finally{global.fetch=originalFetch;delete global.__previewSession;}
});
