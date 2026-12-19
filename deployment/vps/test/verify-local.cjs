'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),dir=path.join(root,'deployment/vps/results/local-'+Date.now());fs.mkdirSync(dir,{recursive:true});
// Preserve deployment-profile input: compiled suites validate it before choosing fixtures.
const env={...process.env};for(const key of Object.keys(env))if(/^(DATABASE_URL|DIRECT_URL|R2_|RESEND_|ALLSECURE_|ADMIN_|EMAIL_TEST_|PAYMENT_TEST_)/.test(key))delete env[key];
const tasks=[
  ['api-build',[path.join(root,'node_modules/typescript/bin/tsc'),'-p','apps/api/tsconfig.build.json']],
  ['web-typecheck',[path.join(root,'node_modules/typescript/bin/tsc'),'--noEmit','--incremental','false','-p','apps/web/tsconfig.json']],
  ['unit',['deployment/vps/test/unit.cjs']],
  ['regressions',['--test','scripts/test/copy-legacy-webflow-artworks.test.cjs','scripts/test/cutover-legacy-webflow-media.test.cjs','scripts/test/export-all-artist-qr-cards.test.cjs','scripts/test/legacy-media-resolver.test.cjs',
    'apps/api/test/promotion-renderer.test.cjs','apps/api/test/promotion-crop.test.cjs','apps/api/test/promotion-quota-display.test.cjs','apps/api/test/promotion-slide-strip.test.cjs','apps/api/test/portfolio-paged-preview.test.cjs']],
  ['native-rendering',['deployment/vps/test/rendering.cjs']]
];
const results=[];
for(const [name,args]of tasks){
  const start=Date.now(),r=spawnSync(process.execPath,args,{cwd:root,env,encoding:'utf8',maxBuffer:16*1024*1024,timeout:300000});
  fs.writeFileSync(path.join(dir,name+'.log'),(r.stdout||'')+'\n'+(r.stderr||''));
  results.push({name,command:['node',...args],exit:r.status,error:r.error?.code,durationMs:Date.now()-start});fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(results,null,2));
  console.log(name+': '+r.status);if(r.status!==0)process.exitCode=1;
}
console.log('Evidence: '+dir);
