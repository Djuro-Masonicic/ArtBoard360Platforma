'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
module.exports=function sourceFingerprint(root){
 const files=[];
 function walk(relative){const absolute=path.join(root,relative);if(!fs.existsSync(absolute))return;for(const entry of fs.readdirSync(absolute,{withFileTypes:true})){if(['node_modules','.next','dist','results','.git','.data'].includes(entry.name)||entry.name.startsWith('.env'))continue;const name=relative+'/'+entry.name;if(entry.isDirectory())walk(name);else if(entry.isFile())files.push(name)}}
 for(const d of ['apps/api/test','apps/api/src','apps/api/scripts','apps/api/assets','apps/api/prisma','apps/web/app','apps/web/components','apps/web/lib','apps/web/services','apps/web/types','apps/web/actions','apps/web/hooks','apps/web/public','packages'])walk(d);
 for(const f of ['package.json','package-lock.json','tsconfig.base.json','apps/api/package.json','apps/api/prisma.config.ts','apps/api/tsconfig.json','apps/api/tsconfig.build.json','apps/web/package.json','apps/web/next.config.ts','apps/web/tsconfig.json','apps/web/next-env.d.ts','apps/web/postcss.config.mjs'])if(fs.existsSync(path.join(root,f)))files.push(f);
 for(const d of ['deployment/vps','deployment/vps/test'])for(const n of fs.readdirSync(path.join(root,d)))if(n.endsWith('.cjs')||n.endsWith('Dockerfile')||n.endsWith('.dockerignore')||n.endsWith('.sh')||n.endsWith('.sql')||n.endsWith('.yml')||n.endsWith('.env.example')||n==='prisma.config.ts')files.push(d+'/'+n);
 const hash=crypto.createHash('sha256');for(const f of [...new Set(files)].sort()){hash.update(f+'\0');hash.update(fs.readFileSync(path.join(root,f)));hash.update('\0')}return hash.digest('hex');
};
