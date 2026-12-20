'use strict';
// Run inside each final runtime image. No application initialization or network.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const packages=[],browsers=[];let files=0;
function walk(dir){
  if(!fs.existsSync(dir))return;
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);if(entry.isSymbolicLink())continue;
    if(entry.isDirectory())walk(file);
    else{
      files++;
      if(/^(?:chrome|chromium|chromium-browser|chrome-headless-shell|headless_shell|firefox|pw_run\.sh)(?:\.exe)?$/i.test(entry.name))browsers.push(file);
      if(entry.name==='package.json'){
        try{const p=JSON.parse(fs.readFileSync(file,'utf8'));if(/^(?:@playwright\/|playwright(?:-core)?$|puppeteer(?:-core)?$|@puppeteer\/)/.test(p.name||''))packages.push({file,name:p.name});}catch{}
      }
    }
  }
}
for(const root of ['/app','/opt','/usr/local','/usr/bin'])walk(root);
for(const dir of ['/opt/artboard-browsers','/ms-playwright','/root/.cache/ms-playwright','/home/node/.cache/ms-playwright','/usr/local/lib/node_modules/npm','/usr/local/lib/node_modules/corepack'])assert(!fs.existsSync(dir),dir);
assert.deepEqual(browsers,[]);assert.deepEqual(packages,[]);
for(const file of ['CapInh','CapPrm','CapEff','CapBnd','CapAmb'])assert.match(fs.readFileSync('/proc/self/status','utf8'),new RegExp('^'+file+':\\s+0+$','m'));
assert.match(fs.readFileSync('/proc/self/status','utf8'),/^NoNewPrivs:\s+1$/m);
assert.match(fs.readFileSync('/proc/self/status','utf8'),/^Seccomp:\s+2$/m);
console.log(JSON.stringify({browserFree:'PASS',filesInspected:files,browserPackages:packages.length,browserExecutables:browsers.length,uid:process.getuid(),gid:process.getgid(),capabilities:'NONE',noNewPrivileges:true,seccomp:2,node:process.version}));
