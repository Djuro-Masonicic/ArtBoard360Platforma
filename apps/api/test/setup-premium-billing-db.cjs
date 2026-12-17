// Creates schema ONLY inside an explicitly supplied, empty/local disposable database.
// Does not read .env or create/drop any database. Existing test data is retained.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Client } = require('pg');
const root = path.resolve(__dirname, '../../..');
async function main() {
  const u = new URL(process.env.ARTBOARD_BILLING_TEST_DATABASE_URL || 'postgresql://invalid/invalid');
  assert.equal(u.hostname,'127.0.0.1'); assert.equal(u.pathname,'/artboard_recurring_test');
  const db = new Client({connectionString:u.toString()}); await db.connect();
  try {
    const ready = (await db.query(`SELECT to_regclass('public."SubscriptionInvoice"') AS t`)).rows[0].t;
    if (ready) {
      if (!(await db.query(`SELECT to_regclass('public."ArtistSubmissionRevisionRequest"') AS t`)).rows[0].t)
        await db.query(fs.readFileSync(path.join(root,'apps/api/prisma/migrations/20261217160000_submission_corrections/migration.sql'),'utf8'));
      if (!(await db.query(`SELECT to_regclass('public."SubscriptionCardRemoval"') AS t`)).rows[0].t)
        await db.query(fs.readFileSync(path.join(root,'apps/api/prisma/migrations/20261215150000_premium_saved_card/migration.sql'),'utf8'));
      if (!(await db.query(`SELECT 1 FROM information_schema.columns WHERE table_name='ArtistSubscription' AND column_name='billingCustomer'`)).rowCount)
        await db.query(fs.readFileSync(path.join(root,'apps/api/prisma/migrations/20261216110000_allsecure_billing_customer/migration.sql'),'utf8'));
      console.info('Isolated recurring and saved-card schema ready.'); return;
    }
    assert.equal((await db.query(`SELECT to_regclass('public."Artist"') AS t`)).rows[0].t,null,'Use an empty dedicated database');
    const original = fs.readFileSync(path.join(root,'apps/api/prisma/schema.prisma'),'utf8');
    const fields = ['monthlyAmountCents','pendingAmountCents','renewalAnchorDay','nextBillingDate','registeredTransactionId','billingCustomer','recurringConsentAt','recurringConsentVersion','graceUntil','suspendedAt','invoices','cardRemovals'];
    const baseline = original.replace(/model Subscription(?:Invoice|PaymentAttempt|CardRemoval) \{[^}]*\}/g,'')
      .replace(/model ArtistSubscription \{([\s\S]*?)\n\}/,(_match,body)=>`model ArtistSubscription {${body.split('\n').filter(line=>!fields.some(f=>new RegExp('^\\s*'+f+'\\s').test(line))).join('\n')}\n}`);
    const out=path.join(root,'.tmp/premium-billing-setup');fs.mkdirSync(out,{recursive:true});
    const schema=path.join(out,'baseline.prisma'),sql=path.join(out,'baseline.sql');fs.writeFileSync(schema,baseline);
    execFileSync(process.execPath,[path.join(root,'node_modules/prisma/build/index.js'),'migrate','diff','--from-empty','--to-schema',schema,'--script','--output',sql,'--config',path.join(root,'apps/api/prisma.config.ts')],{
      cwd:root,stdio:'pipe',env:{...process.env,DATABASE_URL:u.toString(),DIRECT_URL:u.toString()},
    });
    await db.query(fs.readFileSync(sql,'utf8'));
    // The reviewed migration includes its own BEGIN/COMMIT boundary.
    await db.query(fs.readFileSync(path.join(root,'apps/api/prisma/migrations/20261202120000_premium_recurring/migration.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'apps/api/prisma/migrations/20261215150000_premium_saved_card/migration.sql'),'utf8'));
    await db.query(fs.readFileSync(path.join(root,'apps/api/prisma/migrations/20261216110000_allsecure_billing_customer/migration.sql'),'utf8'));
    console.info('Baseline and exact recurring migration applied to isolated artboard_recurring_test only.');
  } finally {await db.end();}
}
main().catch(e=>{console.error('Isolated setup failed:',e.code||e.name);process.exitCode=1;});
