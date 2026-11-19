const fs = require('node:fs'), assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const path = require('node:path');
const dir = path.resolve(process.argv[2] || '.');
assert(dir.startsWith(path.join(path.resolve(__dirname, '../../../..'), '.tmp') + path.sep), 'Expected an isolated run directory under .tmp');
const actors = JSON.parse(fs.readFileSync(path.join(dir, 'actors.json')));
const owner = actors[0], foreign = actors[1], api = 'http://127.0.0.1:4197', web = 'http://127.0.0.1:3197';
const keep = setInterval(() => {}, 1000);
(async () => {
  assert(owner.slug.startsWith('capacity-')); assert.equal((await (await fetch('http://127.0.0.1:4297/ready')).json()).ready, true);
  const state = async route => { const r = await fetch(api + route, { headers: { Authorization: `Bearer ${owner.token}` } }); assert.equal(r.status, 200); return r.json(); };
  const qr = (await state('/artist/qr-cards')).history.items[0];
  const promotions = (await state('/artist/promotions')).history.items;
  const routes = [
    ['portfolio', `/portfolio-projects/me/${owner.portfolioId}/download-pdf`, `/api/portfolio-projects/${owner.portfolioId}/actions/download-pdf`, '%PDF-'],
    ['qr', `/artist/qr-cards/exports/${qr.id}/download/pdf`, `/api/artist/qr-cards/exports/${qr.id}/download/pdf`, '%PDF-'],
    ...promotions.map(g => [g.config.template === 6 ? 'slider' : 'panorama', `/artist/promotions/generations/${g.id}/download/bundle`, `/api/artist/promotions/generations/${g.id}/download/bundle`, 'PK']),
  ];
  const results = [];
  for (const [kind, backend, proxy, signature] of routes) {
    const before = Date.now(), direct = await fetch(api + backend, { headers: { Authorization: `Bearer ${owner.token}` } }); assert.equal(direct.status, 200);
    const directBytes = Buffer.from(await direct.arrayBuffer());
    const r = await fetch(web + proxy, { headers: { Cookie: `artboard_artist_session=${owner.token}` }, redirect: 'manual' });
    assert.equal(r.status, 200, proxy); const b = Buffer.from(await r.arrayBuffer()); assert.equal(b.subarray(0, signature.length).toString(), signature);
    assert(r.headers.get('cache-control').includes('no-store')); assert.equal(r.headers.get('content-disposition'), direct.headers.get('content-disposition'));
    const hash = bytes => createHash('sha256').update(bytes).digest('hex'); assert.equal(hash(b), hash(directBytes));
    const anonymous = await fetch(web + proxy, { redirect: 'manual' }); assert.equal(anonymous.status, 401); await anonymous.arrayBuffer();
    const other = await fetch(web + proxy, { headers: { Cookie: `artboard_artist_session=${foreign.token}` }, redirect: 'manual' }); assert.equal(other.status, 404); await other.arrayBuffer();
    results.push({ kind, status: r.status, bytes: b.length, sha256: hash(b), identicalToApi: true, anonymous: 401, foreign: 404, elapsedMs: Date.now() - before });
  }
  fs.writeFileSync(dir + '/web-proxy-check.json', JSON.stringify({ time: new Date().toISOString(), results }, null, 2)); console.log(JSON.stringify(results, null, 2));
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => clearInterval(keep));
