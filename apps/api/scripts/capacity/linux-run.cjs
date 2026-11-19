// Windows/Linux host driver. Load generation is outside the appliance's cgroup.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../../..');
const dir = path.join(root, '.tmp', 'capacity-linux-' + new Date().toISOString().replace(/[:.]/g, '-'));
const container = 'artboard-capacity-linux-' + randomUUID().slice(0, 8);
const seconds = Number(process.argv.find(a => a.startsWith('--seconds='))?.split('=')[1] || 1800);
assert(Number.isInteger(seconds) && seconds >= 20 && seconds <= 7200, 'Duration must be 20–7200 seconds');
const smoke = process.argv.includes('--smoke');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const docker = args => execFileSync('docker', args, { encoding: 'utf8', timeout: 120000 });
const result = { started: new Date().toISOString(), commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), host: { platform: os.platform(), cpu: os.cpus()[0]?.model }, container, limits: { cpu: 4, memoryGiB: 7, swapGiB: 0, includes: 'PostgreSQL 16 + production API + production Next + Chromium + local artifact transport in ONE cgroup; 1 GiB budget reserved for VPS OS', storage: 'Production S3 path/size validation; local filesystem transport, no R2 or WAN latency', loadGenerator: 'outside application cgroup, on same physical machine' }, phases: [], samples: 0 };
fs.mkdirSync(dir, { recursive: true });
let created = false, sampler, sampling = false, phaseName = 'startup';
// Some Node/Windows fetch failures leave only unreferenced Docker-proxy sockets.
// Keep the driver alive until its explicit cleanup has completed.
const keepAlive = setInterval(() => {}, 1000);
const control = async (route, method = 'GET') => {
  const r = await fetch('http://127.0.0.1:4297/' + route, { method, signal: AbortSignal.timeout(route === 'exports' ? 240000 : 15000) });
  const body = await r.json(); if (!r.ok) throw Error(JSON.stringify(body)); return body;
};
const quantile = (a, q) => a.length ? Math.round([...a].sort((a, b) => a - b)[Math.min(a.length - 1, Math.floor(a.length * q))]) : null;
function stat(text) { return Object.fromEntries(text.split('\n').map(line => { const [key, value] = line.split(' '); return [key, Number(value)]; })); }
async function traffic(users, duration, actors, burst = false) {
  const until = Date.now() + duration * 1000, times = [], errors = {}, routes = {};
  let requests = 0, bytes = 0;
  await Promise.all(Array.from({ length: users }, async (_, i) => {
    const actor = actors[i % actors.length]; await delay(Math.random() * (burst ? 1000 : 10000)); let n = burst ? 0 : i % 10;
    while (Date.now() < until) {
      const k = n++ % 10;
      const [port, route, auth] = k < 3 ? [3197, '/artboard', false] : k < 5 ? [3197, `/umjetnik/${actor.slug}`, false] : k < 7 ? [4197, '/artists?pageSize=12', false] : k === 7 ? [4197, '/artist/dashboard', true] : k === 8 ? [4197, `/portfolio-projects/me/${actor.portfolioId}`, true] : [4197, '/artist/dashboard/preferences', true];
      const start = performance.now(); let status;
      try {
        const r = await fetch(`http://127.0.0.1:${port}${route}`, { method: k === 9 ? 'PATCH' : 'GET', headers: auth ? { Authorization: `Bearer ${actor.token}`, ...(k === 9 ? { 'Content-Type': 'application/json' } : {}) } : {}, body: k === 9 ? JSON.stringify({ theme: n % 2 ? 'dark' : 'light' }) : undefined, signal: AbortSignal.timeout(15000) });
        bytes += (await r.arrayBuffer()).byteLength; status = r.status;
      } catch { status = 'timeout/network'; }
      times.push(performance.now() - start); requests++;
      const key = route.split('?')[0].replace(actor.slug, ':slug').replace(actor.portfolioId, ':id'); routes[key] = (routes[key] || 0) + 1;
      if (status !== 200) errors[status] = (errors[status] || 0) + 1;
      await delay(1500 + Math.random() * 1000);
    }
  }));
  return { users, durationSeconds: duration, requests, bytes, arrival: burst ? 'one second, same starting route' : 'ten seconds, balanced starting routes', p50Ms: quantile(times, .5), p95Ms: quantile(times, .95), p99Ms: quantile(times, .99), errors, routes };
}
function save() { fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(result, null, 2)); }
async function measure(name, action) {
  phaseName = name; console.log('Starting', name);
  const before = await control('stats'), resourcesBefore = await control('resources'), start = Date.now();
  let data, failure;
  try { data = await action(); } catch (e) { failure = e.message; data = {}; }
  const after = await control('stats'), resourcesAfter = await control('resources'), elapsedMs = Date.now() - start;
  const errors5xx = after.apiMetrics.errors5xx - before.apiMetrics.errors5xx;
  const cpuBefore = stat(resourcesBefore.cpu), cpuAfter = stat(resourcesAfter.cpu);
  const p = { name, elapsedMs, ...data, ...(failure ? { failure } : {}), healthy: !failure && errors5xx === 0 && Object.keys(data.errors || {}).length === 0 && !(data.exportErrors?.length), apiMetrics: { ...after.apiMetrics, requests: after.apiMetrics.requests - before.apiMetrics.requests, errors5xx }, resources: { before: resourcesBefore, after: resourcesAfter, averageCpuCores: (cpuAfter.usage_usec - cpuBefore.usage_usec) / (elapsedMs * 1000), throttledPeriods: cpuAfter.nr_throttled - cpuBefore.nr_throttled } };
  result.phases.push(p); save(); console.log(JSON.stringify(p));
  if (failure) throw Error(failure);
}
(async () => {
  console.log('Output:', path.relative(root, dir));
  docker(['run', '-d', '--name', container, '--label', 'artboard.capacity=true', '--stop-signal', 'SIGTERM', '--cpus', '4', '--memory', '7g', '--memory-swap', '7g', '--pids-limit', '1024', '--shm-size', '256m', '-p', '127.0.0.1:3197:3197', '-p', '127.0.0.1:4197:4197', '-p', '127.0.0.1:4297:4297', '--mount', `type=bind,source=${dir},target=/capacity`, '--mount', `type=bind,source=${__dirname},target=/app/apps/api/scripts/capacity,readonly`, 'artboard-capacity-linux:local']); created = true;
  // The container has no production secrets and its DB has no published port.
  for (let i = 0; ; i++) { try { if ((await control('ready')).ready) break; } catch {} if (i > 240) throw Error('Linux appliance readiness timeout; inspect container logs'); await delay(1000); }
  const actors = await control('actors'); assert.equal(actors.length, 100);
  const page = await fetch(`http://127.0.0.1:3197/umjetnik/${actors[0].slug}`); assert((await page.text()).includes('Capacity Artist 0'), 'Next must display isolated source data');
  sampler = setInterval(async () => {
    if (sampling) return; sampling = true;
    try { const sample = { phase: phaseName, ...await control('resources') }; fs.appendFileSync(path.join(dir, 'resources.jsonl'), JSON.stringify(sample) + '\n'); result.samples++; }
    catch (e) { result.samplingError = e.message; } finally { sampling = false; }
  }, 1000);
  await measure('warm-up', () => traffic(1, 20, actors));
  await measure('full-export-and-private-delivery', () => control('exports', 'POST'));
  if (!smoke) {
    await measure('two-concurrent-export-clients', async () => ({ clients: await Promise.all([control('exports', 'POST'), control('exports', 'POST')]) }));
    for (const users of [10, 25, 50, 100]) await measure('burst-' + users, () => traffic(users, 30, actors, true));
  }
  await measure('steady-100-with-periodic-exports', async () => {
    const exports = [], exportErrors = [];
    const until = Date.now() + seconds * 1000;
    const jobs = (async () => {
      let next = Date.now() + Math.min(10000, seconds * 100);
      while (Date.now() < until) {
        await delay(Math.min(1000, Math.max(0, next - Date.now())));
        if (Date.now() < next || Date.now() >= until) continue;
        try { exports.push({ at: new Date().toISOString(), ...await control('exports', 'POST') }); }
        catch (e) { exportErrors.push(e.message); }
        next = Date.now() + 120000;
      }
    })();
    const browsing = await traffic(100, seconds, actors); await jobs;
    return { ...browsing, exports, exportErrors };
  });
})().catch(e => { result.failure = e.message; process.exitCode = 1; console.error(e.message); }).finally(async () => {
  if (sampler) clearInterval(sampler);
  if (created) {
    try { result.finalResources = await control('resources'); } catch {}
    try { fs.writeFileSync(path.join(dir, 'container.log'), docker(['logs', container])); } catch {}
    docker(['stop', '-t', '15', container]);
    result.containerState = JSON.parse(docker(['inspect', '--format', '{{json .State}}', container]));
    result.containerRetained = true;
  }
  if (fs.existsSync(path.join(dir, 'resources.jsonl'))) {
    const samples = fs.readFileSync(path.join(dir, 'resources.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(s => JSON.parse(s));
    for (const p of result.phases) { const s = samples.filter(x => x.phase === p.name); p.sampledPeakMiB = s.length ? Math.round(Math.max(...s.map(x => x.memoryBytes)) / 2 ** 20) : null; }
  }
  result.finished = new Date().toISOString(); save(); clearInterval(keepAlive);
  if (result.failure || result.samplingError || result.phases.some(p => !p.healthy)) process.exitCode = 1;
  console.log('Report:', path.relative(root, path.join(dir, 'results.json')));
});
