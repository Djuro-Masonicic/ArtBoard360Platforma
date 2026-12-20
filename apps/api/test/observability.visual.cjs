'use strict';
// Isolated SSR component screenshots, not a running authenticated application.
// Network is blocked. Installed desktop Chrome only; no download/image build.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'.data/observability-visual');
function load(file,mocks){const filename=path.join(root,file),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));const real=m.require.bind(m);m.require=name=>name in mocks?mocks[name]:name.endsWith('.module.css')?{__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})}:real(name);m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);return m.exports}
const link={__esModule:true,default:({children,prefetch,...props})=>React.createElement('a',props,children)};
const capture={queued:2,dropped:0,failures:0,enabled:true,stdoutDropped:0};
const common={'@/lib/admin-session':{requireAdminSession:async()=>({token:'offline'})},'next/link':link,'@/services/api':{ApiError:class ApiError extends Error{}}};
async function main(){fs.mkdirSync(out,{recursive:true});let browser;try{
 browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true});const page=await browser.newPage();await page.route('**/*',route=>route.abort());
 const analytics=load('apps/web/components/admin-analytics.tsx',{...common,'@/services/analytics':{analytics:async()=>({capture,data:{summary:[{dau:'12',wau:'25',mau:'40'}],period:[{active:'12',returning:'8'}],registrations:[{total:'3'}],daily:[{day:'2026-12-19',total:'5'},{day:'2026-12-20',total:'12'}],operations:[{feature:'generator',status:'READY',total:'9'},{feature:'qr',status:'FAILED',total:'1'}],guestDelivery:[{outcome:'completed',total:'2'}],pages:[{page:'artist',total:'25'}]}})}}).AdminAnalytics;
 const logs=load('apps/web/app/admin/application-logs/page.tsx',{...common,'@/services/application-logs':{applicationLogs:async()=>({capture,from:'2026-12-19T12:00:00.000Z',to:'2026-12-20T12:00:00.000Z',nextCursor:null,items:Array.from({length:4},(_,i)=>({id:String(i),occurredAt:'2026-12-20T11:00:00.000Z',level:'ERROR',module:'generator',message:'Generator attempt failed',eventName:'generator.attempt.failed',errorCode:'ECONNRESET'}))}),applicationLog:async()=>null}}).default;
 const font=fs.readFileSync(path.join(root,'apps/web/app/fonts/Alcyone-Regular.woff2')).toString('base64'),bold=fs.readFileSync(path.join(root,'apps/web/app/fonts/Alcyone-SemiBold.woff2')).toString('base64');
 const css=fs.readFileSync(path.join(root,'apps/web/app/admin/application-logs/page.module.css'),'utf8');
 for(const width of [390,768,1440])for(const kind of ['logs','users','features','visitors']){
  await page.setViewportSize({width,height:950});const content=renderToStaticMarkup(await(kind==='logs'?logs({}):analytics({kind})));
  await page.setContent('<!doctype html><html lang="sr-Latn"><meta charset="utf-8"><style>@font-face{font-family:Alcyone;src:url(data:font/woff2;base64,'+font+')}@font-face{font-family:Alcyone;src:url(data:font/woff2;base64,'+bold+');font-weight:700}*{box-sizing:border-box}body{margin:0;background:#f6f6f9;font-family:Alcyone,Arial,sans-serif}main{padding:24px;max-width:1300px;margin:auto}'+css+'</style><main>'+content+'</main></html>');
  await page.evaluate(()=>document.fonts.ready);assert(await page.locator('h1').isVisible());assert.equal(await page.locator('.card').first().evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(255, 255, 255)');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow '+kind+' '+width);await page.screenshot({path:path.join(out,kind+'-'+width+'.png'),fullPage:true});
 }
 console.log('PASS: 12 isolated SSR Chrome screenshots, 390/768/1440 px, visible headings and no horizontal overflow. No full-app navigation/auth claim.');
}finally{await browser?.close()}}
main().catch(error=>{console.error(error);process.exitCode=1});
