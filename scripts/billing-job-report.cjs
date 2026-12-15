// Project only explicitly public counters from the worker's structured report.
// Never forward arbitrary CLI stdout, gateway data, credentials or stack traces.
const prefix = 'ARTBOARD_BILLING_REPORT ';
const count = value => Number.isSafeInteger(value) && value >= 0;
const cleanupFields = (value, checkOnly) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = checkOnly ? ['due', 'pending', 'failed'] : ['requested', 'confirmed', 'pending', 'failed', 'deferred'];
  if ((checkOnly && typeof value.enabled !== 'boolean') || keys.some(key => !count(value[key]))) return null;
  return { ...(checkOnly ? { enabled: value.enabled } : {}), ...Object.fromEntries(keys.map(key => [key, value[key]])) };
};

function readBillingReport(stdout, checkOnly) {
  const lines = String(stdout || '').split(/\r?\n/).filter(line => line.startsWith(prefix));
  for (const line of lines.reverse()) {
    let value; try { value = JSON.parse(line.slice(prefix.length)); } catch { continue; }
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const cleanup = value.cardCleanup === undefined ? undefined : cleanupFields(value.cardCleanup, checkOnly);
    if (cleanup === null) continue;
    if (checkOnly && value.mode === 'check' && count(value.due) && count(value.unresolved) &&
      value.zone === 'Europe/Podgorica' && value.time === '18:30' && typeof value.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.date)) {
      const first = value.sandboxFirstRenewal;
      if (first !== undefined && (!first || typeof first.enabled !== 'boolean' || ![0, 30].includes(first.delayMinutes) || !count(first.due))) continue;
      return { mode: 'check', date: value.date, zone: value.zone, time: value.time, due: value.due, unresolved: value.unresolved,
        ...(first === undefined ? {} : { sandboxFirstRenewal: { enabled: first.enabled, delayMinutes: first.delayMinutes, due: first.due } }),
        ...(cleanup === undefined ? {} : { cardCleanup: cleanup }) };
    }
    if (!checkOnly && value.mode === 'run' && count(value.processed)) {
      if (value.skipped === 'BEFORE_1830' && value.processed === 0) return { mode: 'run', processed: 0, skipped: 'BEFORE_1830',
        ...(cleanup === undefined ? {} : { cardCleanup: cleanup }) };
      if (value.firstRenewalsProcessed !== undefined && (!count(value.firstRenewalsProcessed) || value.firstRenewalsProcessed > value.processed)) continue;
      if (value.skipped === undefined && count(value.reconciled)) return { mode: 'run', processed: value.processed, reconciled: value.reconciled,
        ...(value.firstRenewalsProcessed === undefined ? {} : { firstRenewalsProcessed: value.firstRenewalsProcessed }),
        ...(cleanup === undefined ? {} : { cardCleanup: cleanup }) };
    }
  }
  return null;
}

function formatBillingSummary(summary) {
  const lines = [summary.checkOnly ? 'Provjera billing joba — bez naplate' : 'Rezultat billing joba'];
  if (!summary.success) {
    lines.push('Job nije uspješno završen. Pregledaj lokalni dnevnik i provjeri status već poslatih transakcija.');
  } else if (!summary.result) {
    lines.push('Komanda je završena, ali detalji nijesu dostupni. Prvo pokreni: npm run build --workspace @artboard/api');
  } else if (summary.result.mode === 'check') {
    const r = summary.result;
    lines.push(`Datum: ${r.date} · termin obrade: ${r.time} (${r.zone})`,
      `Dospjele pretplate: ${r.due}`, `Nerazriješene transakcije: ${r.unresolved}`,
      r.due === 0 ? 'Trenutno nema dospjelih pretplata.' : 'Postoje pretplate čije je dospijeće danas ili ranije.',
      'Provjera nije poslala novu naplatu.');
    if (r.sandboxFirstRenewal?.enabled) lines.push(`Prve sandbox obnove spremne ${r.sandboxFirstRenewal.delayMinutes === 0 ? 'odmah' : 'nakon 30 minuta'}: ${r.sandboxFirstRenewal.due}`);
  } else if (summary.result.skipped) {
    lines.push('Obrada naplate je preskočena: billing termin je od 18:30 po vremenu Europe/Podgorica.', 'Obrađeni pokušaji naplate: 0');
  } else {
    lines.push(`Obrađeni pokušaji naplate: ${summary.result.processed}`, `Provjereni prethodni pokušaji: ${summary.result.reconciled}`,
      summary.result.processed === 0 ? 'Nijedna nova naplata nije pokrenuta.' : 'Konačan uspjeh naplate provjeri u istoriji plaćanja i AllSecure evidenciji.');
    if (summary.result.firstRenewalsProcessed !== undefined) lines.push(`Od toga prve ubrzane sandbox obnove: ${summary.result.firstRenewalsProcessed}`);
  }
  if (summary.success && summary.result?.cardCleanup) {
    const c = summary.result.cardCleanup;
    if (summary.result.mode === 'check') lines.push(`Kartice za uklanjanje nakon isteka otkazanog Premiuma: ${c.due}`,
      `Brisanja kartica koja čekaju potvrdu: ${c.pending}`, `Neuspjela automatska brisanja kartica: ${c.failed}`);
    else lines.push(`Poslati Deregister zahtjevi: ${c.requested}`, `Potvrđena brisanja kartica: ${c.confirmed}`,
      `Brisanja koja čekaju potvrdu: ${c.pending}`, `Neuspjela brisanja: ${c.failed}`, `Odložena brisanja: ${c.deferred}`);
  }
  lines.push(`Exit code: ${summary.exitCode ?? 'nije dostupan'}`, 'Sačuvani rezultat: .data/billing-test-job/last-run.json');
  return lines.join('\n');
}
module.exports = { readBillingReport, formatBillingSummary };
