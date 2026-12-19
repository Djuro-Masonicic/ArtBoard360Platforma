'use strict';
// Child-process probe: imports the actual application adapters with a fresh env.ts cache.
// Only the disposable Docker TLS fixture may be contacted.
const path=require('node:path');
const root=path.resolve(__dirname,'../../..');
(async()=>{
  const [client,mode]=process.argv.slice(2);
  if(!['main','collections'].includes(client)||!['connect','construct'].includes(mode))throw Error('Invalid fixture probe');
  const target=new URL(process.env.DATABASE_URL);
  if(!['postgres','wrong-postgres'].includes(target.hostname))throw Error('Disposable fixture host required');
  const file=client==='main'?'prisma/prisma.service':'modules/artist-collections/collections-prisma.service';
  const name=client==='main'?'PrismaService':'CollectionsPrismaService';
  const db=new(require(path.join(root,'apps/api/dist/src',file))[name])();
  try {if(mode==='connect')await db.$queryRawUnsafe('SELECT 1');}
  finally {await db.$disconnect();}
  console.log('Fixture adapter '+client+' '+mode+' PASS');
})().catch(()=>{console.error('Fixture adapter configuration/connection rejected');process.exitCode=1});
