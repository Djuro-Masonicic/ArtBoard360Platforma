// Optional host-side stress probe while linux-run.cjs is running in another terminal.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '../../../..'), dir = path.resolve(process.argv[2] || '.');
assert(dir.startsWith(path.join(root, '.tmp') + path.sep), 'Expected an isolated run directory under .tmp');
const keep = setInterval(() => {}, 1000);
(async () => {
  const before = await (await fetch('http://127.0.0.1:4297/resources')).json();
  assert.equal(before.cpuMax, '400000 100000'); assert.equal(before.memoryMax, '7516192768');
  const actors = JSON.parse(fs.readFileSync(path.join(dir, 'actors.json'))).slice(90, 94);
  assert.equal(actors.length, 4); assert(actors.every(a => a.slug.startsWith('capacity-')));
  const started = new Date().toISOString();
  const jobs = await Promise.all(actors.map(async a => {
    const begin = Date.now(), headers = { Authorization: `Bearer ${a.token}`, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() };
    const response = await fetch(`http://127.0.0.1:4197/portfolio-projects/public/${a.portfolioId}/generate-pdf`, { method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(120000) });
    const p = await response.json();
    assert.equal(response.status, 201, JSON.stringify(p).slice(0, 300)); assert(p.access.quota.used > 0); assert(p.versions.length > 0);
    const download = await fetch(`http://127.0.0.1:4197/portfolio-projects/me/${a.portfolioId}/download-pdf`, { headers, signal: AbortSignal.timeout(120000) });
    const b = Buffer.from(await download.arrayBuffer()); assert.equal(download.status, 200); assert.equal(b.subarray(0, 5).toString(), '%PDF-');
    return { status: response.status, downloadStatus: download.status, bytes: b.length, elapsedMs: Date.now() - begin, quotaUsed: p.access.quota.used, versions: p.versions.length };
  }));
  const after = await (await fetch('http://127.0.0.1:4297/resources')).json();
  const result = { started, finished: new Date().toISOString(), concurrentClients: 4, jobs, resourcesBefore: before, resourcesAfter: after };
  fs.writeFileSync(path.join(dir, 'parallel-pdfs.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => clearInterval(keep));
