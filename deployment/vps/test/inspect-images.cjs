'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),release=process.argv[2];
if(!/^artboard-phase1-[a-f0-9]{10}$/.test(release||''))throw Error('Only task-owned disposable image tags may be inspected');
const dir=path.join(root,'deployment/vps/results',release,'image-inspection');fs.mkdirSync(dir,{recursive:true});
let command=0;function docker(args){const r=spawnSync('docker',args,{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024,timeout:120000});fs.writeFileSync(path.join(dir,'command-'+(++command)+'.log'),JSON.stringify({command:['docker',...args],exit:r.status})+'\n'+r.stdout+'\n'+r.stderr);assert.equal(r.status,0);return r.stdout}
const images=[];
for(const kind of ['api','web','migrator','bootstrap']){
  const name='artboard-'+kind+':'+release,info=JSON.parse(docker(['image','inspect',name]))[0];
  assert.equal(info.Os,'linux');assert.equal(info.Architecture,'amd64');
  const history=docker(['image','history','--no-trunc','--format','{{json .}}',name]);fs.writeFileSync(path.join(dir,kind+'-history.txt'),history);
  const config=info.Config.Env.join('\n');assert.doesNotMatch(config,/^(?:DATABASE_URL|DIRECT_URL|R2_SECRET_ACCESS_KEY|RESEND_API_KEY|ADMIN_AUTH_SECRET|ALLSECURE_API_PASSWORD)=/m);
  assert.doesNotMatch(history,/postgres(?:ql)?:\/\/[^\s]+|PRIVATE_CANARY_[a-f0-9]{16}/);
  const uid=kind==='web'?997:999,gid=kind==='web'?986:987,runtime=kind==='api'||kind==='web';
  const code="const fs=require('fs'),a=require('assert/strict');a.equal(process.getuid(),"+uid+");a.equal(process.getgid(),"+gid+");for(const p of ['/.env','/app/.env','/app/.git','/app/.data'])a.equal(fs.existsSync(p),false);"+
    (runtime?"for(const p of ['prisma','typescript','tsx','ts-node-dev'])a.equal(fs.existsSync('/app/node_modules/'+p),false,p);":"a.ok(fs.existsSync('/app/node_modules/prisma/build/index.js'));a.ok(fs.existsSync('/app/apps/api/prisma/schema.prisma'));a.ok(fs.existsSync('/app/apps/api/dist/scripts/bootstrap-admin.js'));")+
    (kind==='api'?"a.ok(fs.existsSync('/app/apps/api/assets/portfolio-fonts/Alcyone-Regular.ttf'));a.ok(fs.existsSync('/app/apps/web/app/fonts/Alcyone-Regular.woff2'));require('@prisma/client');require('.prisma/collections-client');require('@artboard/promotion-renderer');require('@artboard/qr-card-renderer');":"")+
    (kind==='web'?"a.ok(fs.existsSync('/app/apps/web/.next/BUILD_ID'));a.ok(fs.existsSync('/app/apps/web/next.config.js'));a.equal(fs.existsSync('/app/apps/web/next.config.ts'),false);":"")+
    "console.log(JSON.stringify({node:process.version,uid:process.getuid(),gid:process.getgid(),runtimeDependencies:'PASS'}));";
  const stdout=docker(['run','--rm','--network','none','--read-only','--user',uid+':'+gid,'--cap-drop','ALL','--security-opt','no-new-privileges:true','--entrypoint','node',name,'-e',code]);
  images.push({name,id:info.Id,sizeBytes:info.Size,architecture:info.Architecture,user:info.Config.User,check:JSON.parse(stdout.trim())});
}
fs.writeFileSync(path.join(dir,'images.json'),JSON.stringify(images,null,2));console.log(JSON.stringify(images));
