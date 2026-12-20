'use strict';
// Docker-stage-only, service-specific dependency closure. Resolve actual installed
// locations (including nested/optional native packages), never guesses by name.
const fs=require('node:fs'),path=require('node:path');
if(process.cwd()!=='/app')throw Error('Runtime pruning is Docker-stage only');
const service=process.argv[2];
if(!['api','web','migrator'].includes(service))throw Error('An explicit runtime service is required');
const excluded=new Set(['playwright','playwright-core','@playwright/test','typescript','tsx','ts-node-dev','ts-node',...(service==='migrator'?[]:['prisma'])]);
const retained=new Set(),visited=new Set();
function resolvePackage(name,from){
  for(let dir=from;dir.startsWith('/app');dir=path.dirname(dir)){
    const candidate=path.join(dir,'node_modules',name);
    if(fs.existsSync(path.join(candidate,'package.json')))return candidate;
    if(dir==='/app')break;
  }
}
function visit(dir){
  const actual=fs.realpathSync(dir);if(visited.has(actual))return;visited.add(actual);
  const manifest=JSON.parse(fs.readFileSync(path.join(actual,'package.json'),'utf8'));
  const optional=manifest.optionalDependencies||{},peers=manifest.peerDependencies||{};
  for(const name of new Set([...Object.keys(manifest.dependencies||{}),...Object.keys(optional),...Object.keys(peers)])){
    if(excluded.has(name))continue;
    const found=resolvePackage(name,actual);
    if(!found){if(name in optional||manifest.peerDependenciesMeta?.[name]?.optional)continue;throw Error('Missing runtime dependency '+name+' from '+manifest.name);}
    retained.add(found);visit(found);
  }
}
const application=service==='web'?'web':'api';
visit('/app/apps/'+application);
if(service==='migrator'){
 const cli=resolvePackage('prisma','/app/apps/api');
 if(!cli)throw Error('Required Prisma CLI missing');
 retained.add(cli);visit(cli);
}
function pruneModules(dir){
  if(!fs.existsSync(dir))return;
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const target=path.join(dir,entry.name);
    if(entry.name==='.bin'){fs.rmSync(target,{recursive:true,force:true});continue;}
    if(entry.name.startsWith('.'))continue;
    if(entry.name.startsWith('@')){pruneModules(target);if(!fs.readdirSync(target).length)fs.rmdirSync(target);continue;}
    if(!retained.has(target))fs.rmSync(target,{recursive:true,force:true});
    else if(!entry.isSymbolicLink())pruneModules(path.join(target,'node_modules'));
  }
}
for(const dir of ['/app/node_modules','/app/apps/api/node_modules','/app/apps/web/node_modules'])pruneModules(dir);
// Stable COPY source even when every dependency is hoisted.
fs.mkdirSync('/app/apps/'+application+'/node_modules',{recursive:true});
console.log(JSON.stringify({service,retainedPackages:visited.size-1,browserRuntime:false}));
