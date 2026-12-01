// Local webhook-only proxy. No credentials are loaded or logged.
const http = require('node:http');
const webhookPath = '/payments/allsecure/webhook';
let active = 0;
const server = http.createServer({ maxHeaderSize: 16384 }, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' || req.url !== webhookPath) {
    res.writeHead(404); res.end(); req.resume(); return;
  }
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') {
    res.writeHead(415); res.end(); req.resume(); return;
  }
  if (active >= 4) {
    res.writeHead(429); res.end(); req.resume(); return;
  }
  active++;
  let released = false;
  const release = () => { if (!released) { released = true; active--; } };
  res.once('close', release);
  res.once('finish', release);
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 100 * 1024) {
        res.writeHead(413); res.end(); req.destroy(); return;
      }
      chunks.push(chunk);
    }
    const body = Buffer.concat(chunks);
    const headers = { 'Content-Length': String(body.length) };
    for (const name of ['content-type', 'x-signature', 'x-date', 'date']) {
      if (typeof req.headers[name] === 'string') headers[name] = req.headers[name];
    }
    const upstream = http.request({
      hostname: '127.0.0.1', port: 4000, path: webhookPath,
      method: 'POST', headers, timeout: 30000,
    }, incoming => {
      res.writeHead(incoming.statusCode || 502, {
        'Content-Type': incoming.headers['content-type'] || 'text/plain',
        'Cache-Control': 'no-store',
      });
      incoming.on('error', () => res.destroy());
      incoming.pipe(res);
    });
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => {
      if (!res.headersSent) { res.writeHead(502); res.end(); }
      else res.destroy();
    });
    res.once('close', () => upstream.destroy());
    upstream.end(body);
  } catch {
    if (!res.headersSent) { res.writeHead(400); res.end(); }
    else res.destroy();
    release();
  }
});
server.headersTimeout = 10000;
server.requestTimeout = 15000;
server.maxConnections = 32;
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port 4010 je zauzet. Zaustavi prethodni webhook proxy prije novog pokretanja.'
    : 'Webhook proxy nije mogao da se pokrene. Kod: ' + error.code);
  process.exitCode = 1;
});
server.listen(4010, '127.0.0.1', () => {
  console.log('Webhook proxy je pokrenut: http://127.0.0.1:4010');
  console.log('Prosljedjuje samo POST /payments/allsecure/webhook na lokalni backend :4000.');
  console.log('Ostavi terminal otvoren. Za gasenje pritisni Ctrl+C.');
});
