'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),id=crypto.randomBytes(8).toString('hex'),marker='PRIVATE_CANARY_'+id;
const evidence=path.join(root,'deployment/vps/results/context-'+id);fs.mkdirSync(evidence,{recursive:true});
const canaries=[path.join(root,'.env.phase1-canary'),path.join(root,'.data','phase1-canary-'+id+'.txt'),path.join(root,'apps/api/assets/phase1-canary-'+id+'.key')];
const created=[];
try{
  for(const file of canaries){if(fs.existsSync(file))throw Error('Refusing to overwrite canary path');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,marker,{flag:'wx',mode:0o600});created.push(file)}
  for(const kind of ['api','web']){
    const archive=path.join(evidence,kind+'-context.tar');
    const args=['build','--platform','linux/amd64','--file','deployment/vps/'+kind+'.Dockerfile','--target','context-audit','--output','type=tar,dest='+archive,'.'];
    const result=spawnSync('docker',args,{cwd:root,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
    fs.writeFileSync(path.join(evidence,kind+'-build.log'),JSON.stringify({command:['docker',...args],exit:result.status})+'\n'+result.stdout+'\n'+result.stderr);
    assert.equal(result.status,0);const bytes=fs.readFileSync(archive);assert.equal(bytes.includes(Buffer.from(marker)),false);
    // Only our newly created diagnostic archives are inspected; no real env is read.
    const names=spawnSync('tar',['-tf',archive],{encoding:'utf8',maxBuffer:4*1024*1024});assert.equal(names.status,0);
    assert.doesNotMatch(names.stdout,/(?:^|\/)(?:\.git|\.data|node_modules|\.next|\.env[^/]*|dist)(?:\/|\s|$)/m);
    assert.doesNotMatch(names.stdout,/context\/deployment\/vps\/results\//);
    assert.ok(names.stdout.includes('context/package-lock.json'));assert.ok(names.stdout.includes('context/apps/'+kind+'/package.json'));
    for(const file of ['packages/promotion-renderer/catalog.json','packages/promotion-renderer/logos.json','packages/qr-card-renderer/basic-font-metrics.json'])assert.ok(names.stdout.includes('context/'+file));
    if(kind==='web')for(const file of ['apps/web/hooks/use-upload-artwork.ts','apps/web/actions/admin-auth.ts','packages/promotion-renderer/reference-light.css'])assert.ok(names.stdout.includes('context/'+file));
    if(kind==='api')assert.doesNotMatch(names.stdout,/context\/apps\/web\/(?:components|lib|\.next|public\/artboard-why)\//);
    else assert.doesNotMatch(names.stdout,/context\/apps\/api\/src\/(?:config\/env\.ts|modules\/portfolio-projects)\b/);
    fs.writeFileSync(path.join(evidence,kind+'-files.txt'),names.stdout);
    console.log(kind+' source allowlist + env/key/data/node_modules exclusion PASS ('+bytes.length+' bytes)');
  }
  console.log('Evidence: '+evidence);
}finally{for(const file of created)fs.unlinkSync(file)}
