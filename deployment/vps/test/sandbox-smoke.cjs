'use strict';
// Pure browser test: no application imports, ENV files, DB, storage or network.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const {chromium}=require('playwright-core');
function read(file){try{return fs.readFileSync(file,'utf8').trim()}catch(e){return 'unavailable:'+e.code}}
function status(pid='self'){return Object.fromEntries(read('/proc/'+pid+'/status').split('\n').filter(x=>/^(Name|Uid|Gid|NoNewPrivs|Seccomp|Seccomp_filters|CapEff|NSpid):/.test(x)).map(x=>x.split(/:\s*/,2)))}
function ns(pid,type){try{return fs.readlinkSync('/proc/'+pid+'/ns/'+type)}catch(e){return 'unavailable:'+e.code}}
async function main(){
  const executable=chromium.executablePath(),helper=path.join(path.dirname(executable),'chrome_sandbox');
  const fileInfo=file=>{try{const s=fs.statSync(file);return {file,uid:s.uid,gid:s.gid,mode:(s.mode&0o7777).toString(8)}}catch(e){return {file,error:e.code}}};
  const probe=spawnSync('unshare',['--user','--map-root-user','true'],{encoding:'utf8',timeout:3000});
  const diagnostic={playwright:require('playwright-core/package.json').version,os:read('/etc/os-release'),kernel:read('/proc/sys/kernel/osrelease'),process:status(),executable:fileInfo(executable),helper:fileInfo(helper),
    sysctls:Object.fromEntries(['/proc/sys/user/max_user_namespaces','/proc/sys/kernel/unprivileged_userns_clone','/proc/sys/kernel/apparmor_restrict_unprivileged_userns','/sys/module/apparmor/parameters/enabled','/proc/self/attr/current'].map(p=>[p,read(p)])),
    unshare:{exit:probe.status,error:probe.error?.code,stderr:probe.stderr},userNamespace:ns('self','user'),pidNamespace:ns('self','pid')};
  console.log(JSON.stringify({diagnostic}));assert.equal(process.getuid(),999);assert.equal(process.getgid(),987);assert.equal(diagnostic.process.NoNewPrivs,'1');assert.equal(diagnostic.process.CapEff,'0000000000000000');assert.equal(diagnostic.process.Seccomp,'2');
  fs.mkdirSync('/tmp/artboard-sandbox-smoke',{recursive:true});fs.writeFileSync('/tmp/artboard-sandbox-smoke/probe','writable');fs.unlinkSync('/tmp/artboard-sandbox-smoke/probe');
  if(process.argv.includes('--diagnostic-only'))return;
  const browser=await chromium.launch({executablePath:executable,headless:true,chromiumSandbox:true});
  try{
    const browserSession=await browser.newBrowserCDPSession(),commandLine=(await browserSession.send('Browser.getBrowserCommandLine')).arguments;
    assert(!commandLine.some(a=>a==='--no-sandbox'||a==='--disable-setuid-sandbox'));
    const page=await browser.newPage();await page.route('**/*',route=>route.abort());
    await page.setContent('<!doctype html><html><body><h1>ArtBoard sandbox fixture</h1><p>Offline rendering only.</p></body></html>');
    assert.equal(await page.locator('h1').innerText(),'ArtBoard sandbox fixture');
    const png=await page.screenshot();assert.equal(png.subarray(1,4).toString(),'PNG');
    const check=await browser.newPage();await check.goto('chrome://sandbox');const sandboxText=await check.locator('body').innerText();
    assert.match(sandboxText,/Seccomp-BPF sandbox\s+Yes/i);assert.match(sandboxText,/(?:PID|Namespace)\s+(?:namespaces|sandbox)\s+Yes/i);
    const children=fs.readdirSync('/proc').filter(n=>/^\d+$/.test(n)).filter(n=>{try{return fs.readFileSync('/proc/'+n+'/cmdline','utf8').includes('--type=renderer')}catch{return false}}).map(pid=>({pid,status:status(pid),user:ns(pid,'user'),pidns:ns(pid,'pid')}));
    assert(children.length>0);assert(children.some(p=>p.status.Seccomp==='2'&&/^user:\[\d+\]$/.test(p.user)&&/^pid:\[\d+\]$/.test(p.pidns)&&p.user!==diagnostic.userNamespace&&p.pidns!==diagnostic.pidNamespace),'Readable renderer namespace evidence required');
    console.log(JSON.stringify({result:'PASS',pngBytes:png.length,sandboxText,commandLine,renderers:children}));
  }finally{await browser.close()}
}
main().catch(e=>{console.error('Sandbox smoke FAILED: '+e.message);process.exitCode=1});
