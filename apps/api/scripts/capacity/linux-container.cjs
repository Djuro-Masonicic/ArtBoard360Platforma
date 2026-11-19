// Test-only Linux appliance: PostgreSQL, API, Next and Chromium share one cgroup.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const sharp = require('sharp');
const dir = '/capacity';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
if (process.env.ARTBOARD_CAPACITY_LINUX !== '1' || !fs.existsSync('/.dockerenv')) throw Error('Capacity container only');
Object.assign(process.env, {
  HOME: '/tmp', ARTBOARD_CAPACITY_DIR: dir, ADMIN_AUTH_SECRET: 'local-capacity-not-a-production-key',
  ADMIN_SEED_EMAIL: 'capacity-admin@example.invalid', ADMIN_SEED_PASSWORD: 'LocalCapacityOnly12345',
  R2_ACCOUNT_ID: 'capacity-unused', R2_ACCESS_KEY_ID: 'unused', R2_SECRET_ACCESS_KEY: 'unused',
  R2_BUCKET_NAME: 'capacity-public', R2_PRIVATE_PDF_BUCKET_NAME: 'capacity-private',
  R2_PUBLIC_URL: 'https://storage.invalid', SITE_BASE_URL: 'https://capacity.example',
  RESEND_API_KEY: '', RESEND_FROM_EMAIL: '', MOCK_PAYMENTS_ENABLED: 'false', PORT: '4197', API_PORT: '4197',
});
const children = [];
function child(command, args, log, options = {}) {
  const fd = fs.openSync(path.join(dir, log), 'a');
  const p = spawn(command, args, { env: process.env, stdio: ['ignore', fd, fd, ...(options.ipc ? ['ipc'] : [])], ...options });
  children.push(p); p.on('exit', () => fs.closeSync(fd)); return p;
}
let api, ready = false, sequence = 0;
function message(body) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { api.off('message', receive); reject(Error('Probe timeout')); }, 240000);
    function receive(m) { if (m.id !== id) return; clearTimeout(timer); api.off('message', receive); m.error ? reject(Error(m.error)) : resolve(m); }
    api.on('message', receive); api.send({ ...body, id });
  });
}
function resources() {
  const read = name => fs.readFileSync('/sys/fs/cgroup/' + name, 'utf8').trim();
  return { time: Date.now(), memoryBytes: Number(read('memory.current')), peakBytes: Number(read('memory.peak')), memoryMax: read('memory.max'), cpuMax: read('cpu.max'), cpu: read('cpu.stat'), memoryEvents: read('memory.events') };
}
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  // Fresh process-owned cluster only: never mount or read another PostgreSQL data directory.
  execFileSync('install', ['-d', '-o', 'postgres', '-g', 'postgres', '/tmp/capacity-pg']);
  fs.writeFileSync('/tmp/capacity-password', 'capacity'); fs.chmodSync('/tmp/capacity-password', 0o644);
  execFileSync('runuser', ['-u', 'postgres', '--', '/usr/lib/postgresql/16/bin/initdb', '-D', '/tmp/capacity-pg', '-U', 'capacity', '--pwfile=/tmp/capacity-password', '--auth=scram-sha-256'], { stdio: 'ignore' });
  child('runuser', ['-u', 'postgres', '--', '/usr/lib/postgresql/16/bin/postgres', '-D', '/tmp/capacity-pg', '-p', '55439', '-h', '127.0.0.1', '-c', 'shared_buffers=256MB', '-c', 'max_connections=100'], 'postgres.log');
  for (let i = 0; ; i++) {
    try { execFileSync('pg_isready', ['-h', '127.0.0.1', '-p', '55439'], { stdio: 'ignore' }); break; }
    catch { if (i > 60) throw Error('PostgreSQL not ready'); await delay(500); }
  }
  execFileSync('createdb', ['-h', '127.0.0.1', '-p', '55439', '-U', 'capacity', 'artboard_capacity'], { env: { ...process.env, PGPASSWORD: 'capacity' } });
  const fd = fs.openSync(path.join(dir, 'migrate.log'), 'w');
  try { execFileSync('node', ['/app/node_modules/prisma/build/index.js', 'migrate', 'deploy'], { cwd: '/app/apps/api', env: process.env, stdio: ['ignore', fd, fd] }); } finally { fs.closeSync(fd); }
  const images = [];
  for (let i = 0; i < 30; i++) {
    const width = 1200, height = 1500, raw = Buffer.alloc(width * height * 3); let seed = i + 1234;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      raw[(y * width + x) * 3 + c] = Math.max(0, Math.min(255, 110 + 65 * Math.sin(x / (70 + i) + y / (90 + c * 10) + c + i) + (seed >>> 28) * 2));
    }
    const b = await sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 82 }).toBuffer();
    fs.writeFileSync(path.join(dir, `source-${i}.jpg`), b); images.push('data:image/jpeg;base64,' + b.toString('base64'));
  }
  fs.writeFileSync(path.join(dir, 'images.json'), JSON.stringify(images));
  // Application runs as an unprivileged user, including Chromium.
  execFileSync('chown', ['-R', 'postgres:postgres', dir]);
  api = child('node', ['apps/api/scripts/capacity/probe-api.cjs'], 'api.log', { uid: 999, gid: 999, ipc: true });
  await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error('API seed timeout')), 120000); api.on('message', m => { if (m.ready) { clearTimeout(timer); resolve(); } }); api.once('exit', code => { clearTimeout(timer); reject(Error('API exited ' + code)); }); });
  child('node', ['node_modules/next/dist/bin/next', 'start', 'apps/web', '--port', '3197', '--hostname', '0.0.0.0'], 'web.log', { uid: 999, gid: 999 });
  for (let i = 0; ; i++) { try { if ((await fetch('http://127.0.0.1:3197/artboard')).ok) break; } catch {} if (i > 120) throw Error('Next not ready'); await delay(500); }
  ready = true;
  console.log('Linux capacity appliance ready');
})().catch(error => { console.error(error); process.exitCode = 1; for (const p of children) p.kill(); setTimeout(() => process.exit(1), 1000); });
http.createServer(async (req, res) => {
  try {
    if (req.url === '/ready') { res.writeHead(ready ? 200 : 503); res.end(JSON.stringify({ ready })); return; }
    if (!ready) throw Error('Not ready');
    if (req.url === '/actors') { res.end(fs.readFileSync(path.join(dir, 'actors.json'))); return; }
    if (req.url === '/resources') { res.end(JSON.stringify(resources())); return; }
    if (req.url === '/stats') { res.end(JSON.stringify(await message({ type: 'stats' }))); return; }
    if (req.url === '/exports' && req.method === 'POST') { res.end(JSON.stringify(await message({ type: 'exports' }))); return; }
    res.writeHead(404); res.end();
  } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: error.message })); }
}).listen(4297, '0.0.0.0');
process.on('SIGTERM', () => { for (const p of children) p.kill('SIGTERM'); setTimeout(() => process.exit(0), 2000); });
