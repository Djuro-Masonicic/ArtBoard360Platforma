const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readBillingReport, formatBillingSummary } = require('../billing-job-report.cjs');
const report = data => 'ARTBOARD_BILLING_REPORT ' + JSON.stringify(data);
const ready = { mode:'check', date:'2026-12-15', time:'18:30', zone:'Europe/Podgorica', due:0, unresolved:0 };
test('readiness counters are visible without forwarding unrelated output or private fields', () => {
  const parsed = readBillingReport('PRIVATE-CREDENTIAL\n'+report({...ready,token:'PRIVATE-CREDENTIAL'}),true);
  assert.deepEqual(parsed,ready);
  const text = formatBillingSummary({checkOnly:true,exitCode:0,success:true,result:parsed});
  assert.match(text,/Dospjele pretplate: 0/);assert.match(text,/Nerazriješene transakcije: 0/);assert.match(text,/bez naplate/);
  assert(!text.includes('PRIVATE-CREDENTIAL'));
});
test('malformed, wrong-mode, negative and injected counters do not become billing results', () => {
  for(const value of [{...ready,due:-1},{...ready,due:'0\nPRIVATE'},{...ready,due:1.5},{...ready,zone:'PRIVATE'},[],null])
    assert.equal(readBillingReport(report(value),true),null);
  assert.equal(readBillingReport(report(ready),false),null);
  assert.equal(readBillingReport('ARTBOARD_BILLING_REPORT {broken',true),null);
  assert.match(formatBillingSummary({checkOnly:true,success:true,exitCode:0,result:null}),/detalji nijesu dostupni/);
});
test('processing a debit is distinguished from a confirmed successful payment', () => {
  const result = readBillingReport(report({mode:'run',processed:1,reconciled:2,response:{card:'PRIVATE'}}),false);
  assert.deepEqual(result,{mode:'run',processed:1,reconciled:2});
  const text = formatBillingSummary({checkOnly:false,success:true,exitCode:0,result});
  assert.match(text,/Obrađeni pokušaji naplate: 1/);assert.match(text,/Konačan uspjeh naplate provjeri/);assert(!text.includes('PRIVATE'));
  const skipped=readBillingReport(report({mode:'run',skipped:'BEFORE_1830',processed:0}),false);
  assert.match(formatBillingSummary({success:true,result:skipped,exitCode:0}),/preskočena/);
  assert.equal(readBillingReport(report({mode:'run',skipped:'PRIVATE',processed:0,reconciled:0}),false),null);
});
test('a failed worker never renders its counters as a successful result', () => {
  const text=formatBillingSummary({checkOnly:false,success:false,exitCode:1,result:{mode:'run',processed:1,reconciled:0}});
  assert.match(text,/nije uspješno završen/);assert(!text.includes('Obrađeni pokušaji naplate: 1'));
});

test('first-renewal counters preserve only validated public fields',()=>{
  const check=readBillingReport(report({...ready,sandboxFirstRenewal:{enabled:true,delayMinutes:30,due:1,private:'HIDDEN'}}),true);
  assert.deepEqual(check.sandboxFirstRenewal,{enabled:true,delayMinutes:30,due:1});
  assert.match(formatBillingSummary({checkOnly:true,success:true,exitCode:0,result:check}),/Prve sandbox obnove spremne nakon 30 minuta: 1/);
  assert(!JSON.stringify(check).includes('HIDDEN'));
  const run=readBillingReport(report({mode:'run',processed:1,reconciled:0,firstRenewalsProcessed:1}),false);
  assert.equal(run.firstRenewalsProcessed,1);
  assert.match(formatBillingSummary({success:true,exitCode:0,result:run}),/prve ubrzane sandbox obnove: 1/);
  assert.equal(readBillingReport(report({...ready,sandboxFirstRenewal:{enabled:true,delayMinutes:30,due:-1}}),true),null);
  assert.equal(readBillingReport(report({mode:'run',processed:1,reconciled:0,firstRenewalsProcessed:2}),false),null);
});

test('manual readiness shows immediate first renewals without accepting arbitrary delays or private fields',()=>{
  const result=readBillingReport(report({...ready,sandboxFirstRenewal:{enabled:true,delayMinutes:0,due:1,private:'HIDDEN'}}),true);
  assert.deepEqual(result.sandboxFirstRenewal,{enabled:true,delayMinutes:0,due:1});
  assert.match(formatBillingSummary({checkOnly:true,success:true,exitCode:0,result}),/Prve sandbox obnove spremne odmah: 1/);
  assert(!JSON.stringify(result).includes('HIDDEN'));
  for(const delayMinutes of [-1,1,31,'0'])assert.equal(readBillingReport(report({...ready,sandboxFirstRenewal:{enabled:true,delayMinutes,due:1}}),true),null);
});

test('expiry card cleanup counters are visible even when debit processing is skipped',()=>{
  const cardCleanup={requested:1,confirmed:1,pending:0,failed:0,deferred:0};
  const result=readBillingReport(report({mode:'run',processed:0,skipped:'BEFORE_1830',cardCleanup:{...cardCleanup,referenceUuid:'PRIVATE'}}),false);
  assert.deepEqual(result.cardCleanup,cardCleanup);assert(!JSON.stringify(result).includes('PRIVATE'));
  const summary=formatBillingSummary({success:true,exitCode:0,result});assert.match(summary,/Poslati Deregister zahtjevi: 1/);assert.match(summary,/Potvrđena brisanja kartica: 1/);
  const check=readBillingReport(report({...ready,cardCleanup:{enabled:true,due:2,pending:1,failed:0,secret:'PRIVATE'}}),true);
  assert.deepEqual(check.cardCleanup,{enabled:true,due:2,pending:1,failed:0});
  assert.match(formatBillingSummary({checkOnly:true,success:true,exitCode:0,result:check}),/Kartice za uklanjanje nakon isteka otkazanog Premiuma: 2/);
  for(const invalid of [{...cardCleanup,requested:-1},{...cardCleanup,pending:'PRIVATE'},null])assert.equal(readBillingReport(report({mode:'run',processed:0,reconciled:0,cardCleanup:invalid}),false),null);
});
