// Preview by default. --apply changes one sandbox account's simulated cycle;
// it never calls the gateway, sends mail, or starts the billing worker.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'..');
async function main(){
  const args=process.argv.slice(2),allowed=new Set(['--email','--env-file','--check','--apply','--help']);
  if(args.includes('--help')){console.log('Pregled: node scripts/prepare-billing-test.cjs --email "test@example.com"\nPrimjena: ista komanda uz --apply');return;}
  const values={};
  for(let i=0;i<args.length;i++){
    if(!allowed.has(args[i])||values[args[i]]!==undefined)throw Error('INVALID_ARGUMENTS');
    if(['--email','--env-file'].includes(args[i])){if(!args[i+1]||args[i+1].startsWith('--'))throw Error('ARGUMENT_VALUE_REQUIRED');values[args[i]]=args[++i];}
    else values[args[i]]=true;
  }
  if(!values['--email']||values['--check']&&values['--apply'])throw Error('EMAIL_AND_ONE_MODE_REQUIRED');
  const privateFile=values['--env-file']||path.join(process.env.USERPROFILE||process.env.HOME||'','.artboard-secrets/allsecure.env');
  const dotenv=require('dotenv'),base=path.join(root,'.env');
  if(!fs.existsSync(privateFile))throw Error('PRIVATE_ENV_FILE_REQUIRED');
  const config={...(fs.existsSync(base)?dotenv.parse(fs.readFileSync(base)):{}),...dotenv.parse(fs.readFileSync(privateFile))};
  if(config.APP_ENV!=='staging'||config.ALLSECURE_SANDBOX_ENABLED!=='true'||config.ALLSECURE_API_ORIGIN!=='https://asxgw.paymentsandbox.cloud')throw Error('SHARED_SANDBOX_CONFIGURATION_REQUIRED');
  const database=new URL(config.DATABASE_URL||'postgresql://invalid');
  if(!/(?:railway|rlwy)/i.test(database.hostname)||database.hostname.endsWith('.railway.internal'))throw Error('SHARED_PUBLIC_TEST_DATABASE_REQUIRED');
  const service=path.join(root,'apps/api/dist/src/modules/payments/premium-sandbox-due-test.js');
  if(!fs.existsSync(service))throw Error('BUILD_API_BEFORE_PREPARATION');
  Object.assign(process.env,config);
  const {PrismaClient}=require('@prisma/client'),{PrismaPg}=require('@prisma/adapter-pg');
  const db=new PrismaClient({adapter:new PrismaPg({connectionString:database.toString()}),log:[]});
  let backupFile;
  try{
    const result=await require(service).prepareSandboxDueTest(db,values['--email'],{now:new Date(),apply:values['--apply']===true,
      saveBackup:async snapshot=>{
        const folder=path.join(root,'.data/billing-test-job/preparations');fs.mkdirSync(folder,{recursive:true});
        backupFile=path.join(folder,snapshot.capturedAt.replaceAll(':','-')+'-'+randomUUID()+'.json');
        fs.writeFileSync(backupFile,JSON.stringify(snapshot,null,2),{flag:'wx',mode:0o600});
      }});
    console.log(result.alreadyDue?'Testna pretplata već dospijeva danas.':result.applied?'Testno dospijeće je pripremljeno.':'Pregled pripreme — bez izmjene datuma');
    console.log('Nalog: '+result.email);
    console.log('Iznos naredne obnove: '+new Intl.NumberFormat('sr-Latn-ME',{style:'currency',currency:'EUR'}).format(result.amountCents/100));
    const date=v=>new Intl.DateTimeFormat('sr-Latn-ME',{timeZone:'Europe/Podgorica',dateStyle:'short',timeStyle:'short'}).format(new Date(v));
    console.log('Trenutni završetak perioda: '+date(result.previousAccessUntil));
    console.log('Testno dospijeće: '+date(result.dueAt)+' (Europe/Podgorica)');
    if(backupFile)console.log('Prethodno stanje: '+path.relative(root,backupFile));
    console.log(result.applied||result.alreadyDue?'Priprema nije poslala naplatu. Naredno pokretanje billing joba može obraditi ovu pretplatu.':'Datumi nijesu promijenjeni. Za primjenu ponovi komandu uz --apply.');
    if(!result.readyToRunNow)console.log('Obrada danas počinje od 18:30; primjena pripreme je dostupna poslije tog termina.');
  }finally{await db.$disconnect();}
}
main().catch(e=>{const code=/^[A-Z_]+$/.test(e.message||'')?e.message:'BILLING_TEST_PREPARATION_FAILED';console.error('Priprema nije izvršena: '+code);process.exitCode=1;});
