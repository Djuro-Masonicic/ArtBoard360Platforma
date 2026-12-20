'use strict';
// npm may retain optional Prisma/TypeScript peer tools after omitting dev/peer.
// They are build/migration tools; compiled API and JS Next config need neither.
// This helper runs only inside the production-dependencies Docker stage.
const fs=require('node:fs'),path=require('node:path');
if(process.cwd()!=='/app')throw Error('Runtime pruning is Docker-stage only');
for(const relative of ['node_modules/playwright','node_modules/playwright-core','node_modules/@playwright','node_modules/prisma','node_modules/typescript','node_modules/.bin/prisma','node_modules/.bin/tsc','node_modules/.bin/tsserver']){
  const target=path.resolve('/app',relative);if(!target.startsWith('/app/node_modules/'))throw Error('Invalid prune path');
  fs.rmSync(target,{recursive:true,force:true});
}
