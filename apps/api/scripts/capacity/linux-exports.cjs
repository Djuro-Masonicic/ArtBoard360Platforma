const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
exports.attach = actors => {
  let round = 0, running = 0;
  process.on('message', async message => {
    if (message.type !== 'exports') return;
    if (running >= 2) { process.send({ id: message.id, error: 'Two export tests are already running' }); return; }
    running++;
    try {
      const actor = actors[(round++ * 3) % actors.length], foreign = actors[(round * 3 + 1) % actors.length];
      const request = async (route, body, token = actor.token) => {
        const r = await fetch('http://127.0.0.1:4197' + route, { method: body ? 'POST' : 'GET', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': body.operationKey || randomUUID() } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(180000) });
        const b = Buffer.from(await r.arrayBuffer());
        return { status: r.status, bytes: b, json: () => JSON.parse(b.toString()) };
      };
      const expect = async (route, body) => { const r = await request(route, body); assert(r.status < 300, `${route}: ${r.status} ${r.bytes.toString().slice(0, 300)}`); return r; };
      const results = [];
      async function checkDownload(kind, route, signature) {
        const r = await expect(route); assert(r.bytes.subarray(0, signature.length).equals(signature), 'Invalid ' + kind);
        assert.equal((await request(route, null, null)).status, 401, 'Anonymous download must fail');
        assert.equal((await request(route, null, foreign.token)).status, 404, 'Foreign download must fail');
        if (signature.toString() === 'PK') {
          const dimensions = []; let offset = 0;
          while (offset + 30 <= r.bytes.length && r.bytes.readUInt32LE(offset) === 0x04034b50) {
            assert.equal(r.bytes.readUInt16LE(offset + 8), 0, 'Expected ZIP STORE entry');
            const size = r.bytes.readUInt32LE(offset + 18), nameLength = r.bytes.readUInt16LE(offset + 26), extraLength = r.bytes.readUInt16LE(offset + 28);
            const start = offset + 30 + nameLength + extraLength, end = start + size;
            assert(end <= r.bytes.length, 'Truncated ZIP');
            const meta = await sharp(r.bytes.subarray(start, end)).metadata();
            assert.equal(meta.height, 1440); dimensions.push(meta.width); offset = end;
          }
          const slides = dimensions.filter(width => width === 1080).length;
          assert(slides > 1); assert.equal(dimensions.length, slides + 1); assert(dimensions.includes(slides * 1080), 'Joined PNG must include all slides');
          return { bytes: r.bytes.length, privateAccess: true, slides, joinedWidth: slides * 1080 };
        }
        return { bytes: r.bytes.length, privateAccess: true };
      }
      // Real owner authorization, quota reservation, render, version, local S3, delivery.
      const pdfStart = Date.now();
      const p = (await expect(`/portfolio-projects/public/${actor.portfolioId}/generate-pdf`, {})).json();
      assert(p.versions.length > 0); assert(p.access.quota.used > 0);
      results.push({ kind: 'portfolio', ...await checkDownload('PDF', `/portfolio-projects/me/${actor.portfolioId}/versions/${p.versions[0].id}/pdf`, Buffer.from('%PDF-')), elapsedMs: Date.now() - pdfStart, versions: p.versions.length, quotaUsed: p.access.quota.used });
      const qrStart = Date.now(), initial = (await expect('/artist/qr-cards')).json();
      const q = (await expect('/artist/qr-cards/exports', { operationKey: randomUUID(), config: initial.draft.config })).json();
      assert.equal(q.status, 'READY');
      results.push({ kind: 'qr', ...await checkDownload('QR PDF', `/artist/qr-cards/exports/${q.id}/download/pdf`, Buffer.from('%PDF-')), elapsedMs: Date.now() - qrStart });
      const state = (await expect('/artist/promotions')).json();
      for (const template of [6, 9]) {
        const start = Date.now();
        const config = { ...state.draft.config, template, version: 0, artworkIds: state.source.works.slice(0, template === 9 ? 1 : 9).map(w => w.id), collectionTitle: 'Capacity collection', publicationTitle: 'Capacity collection' };
        const generated = (await expect('/artist/promotions/generations', { operationKey: randomUUID(), config })).json();
        let g = generated;
        while (['QUEUED', 'PROCESSING'].includes(g.status) && Date.now() - start < 180000) { await delay(1500); g = (await expect(`/artist/promotions/generations/${g.id}`)).json(); }
        assert.equal(g.status, 'READY', `${g.status}: ${g.errorCode}`);
        const route = `/artist/promotions/generations/${g.id}/download/bundle`;
        const downloaded = await checkDownload('ZIP', route, Buffer.from('PK'));
        const individual = await expect(`/artist/promotions/generations/${g.id}/download/0`);
        const meta = await sharp(individual.bytes).metadata(); assert.equal(meta.width, 1080); assert.equal(meta.height, 1440);
        results.push({ kind: template === 6 ? 'slider' : 'panorama', ...downloaded, elapsedMs: Date.now() - start, design: g.design });
      }
      process.send({ id: message.id, exports: results });
    } catch (error) { process.send({ id: message.id, error: error.message }); }
    finally { running--; }
  });
};
