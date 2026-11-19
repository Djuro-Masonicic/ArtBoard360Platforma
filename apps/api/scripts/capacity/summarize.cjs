// Summarize local Linux evidence without reading fixture identities or tokens.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../..');
const dir = path.resolve(process.argv[2] || '.');
if (!dir.startsWith(path.join(root, '.tmp') + path.sep)) throw Error('Expected a run directory under .tmp');
const result = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
const samples = fs.readFileSync(path.join(dir, 'resources.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
const phase = result.phases.find(p => p.name === 'steady-100-with-periodic-exports');
const stats = value => Object.fromEntries(value.split('\n').map(line => { const [key, n] = line.split(' '); return [key, Number(n)]; }));
const rounds = result.phases.flatMap(p => p.name === 'full-export-and-private-delivery' ? [p] : p.clients || p.exports || []).filter(p => Array.isArray(p.exports));
const artifacts = rounds.flatMap(p => p.exports);
const byKind = Object.fromEntries(['portfolio', 'qr', 'slider', 'panorama'].map(kind => {
  const matches = artifacts.filter(a => a.kind === kind);
  return [kind, { count: matches.length, minMs: Math.min(...matches.map(a => a.elapsedMs)), maxMs: Math.max(...matches.map(a => a.elapsedMs)), maxBytes: Math.max(...matches.map(a => a.bytes)), privateAccessChecked: matches.every(a => a.privateAccess), slides: matches[0]?.slides, joinedWidth: matches[0]?.joinedWidth }];
}));
const memoryEvents = result.finalResources ? stats(result.finalResources.memoryEvents) : null;
const summary = {
  finished: result.finished || null, failure: result.failure || null,
  stabilityPassed: Boolean(result.finished && !result.failure && !result.samplingError && result.phases.every(p => p.healthy) && memoryEvents?.oom_kill === 0 && memoryEvents?.oom === 0),
  commit: result.commit, limits: result.limits,
  peakMiB: Math.round(Math.max(...samples.map(s => s.peakBytes)) / 2 ** 20),
  memoryEvents, containerState: result.containerState,
  browsingRequests: result.phases.reduce((n, p) => n + (p.requests || 0), 0),
  apiRequests: result.phases.reduce((n, p) => n + p.apiMetrics.requests, 0),
  apiErrors5xx: result.phases.reduce((n, p) => n + p.apiMetrics.errors5xx, 0),
  steady: phase ? { users: phase.users, seconds: phase.durationSeconds, elapsedMs: phase.elapsedMs, requests: phase.requests, p50Ms: phase.p50Ms, p95Ms: phase.p95Ms, p99Ms: phase.p99Ms, errors: phase.errors, exportErrors: phase.exportErrors, averageCpuCores: +phase.resources.averageCpuCores.toFixed(2), sampledPeakMiB: phase.sampledPeakMiB, eventLoopP99Ms: phase.apiMetrics.eventLoopP99Ms, eventLoopMaxMs: phase.apiMetrics.eventLoopMaxMs } : null,
  bursts: result.phases.filter(p => p.name.startsWith('burst-')).map(p => ({ users: p.users, requests: p.requests, p95Ms: p.p95Ms, p99Ms: p.p99Ms, healthy: p.healthy, apiErrors5xx: p.apiMetrics.errors5xx })),
  exports: byKind,
  additionalPdfBurst: fs.existsSync(path.join(dir, 'parallel-pdfs.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'parallel-pdfs.json'), 'utf8')) : null,
  nextProxyDelivery: fs.existsSync(path.join(dir, 'web-proxy-check.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'web-proxy-check.json'), 'utf8')) : null,
};
fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
