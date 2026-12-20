'use strict';
const path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
function redact(value) {
  let text = String(value);
  for (const name of ['DIRECT_URL', 'DATABASE_URL', 'BOOTSTRAP_DATABASE_URL']) {
    const raw = process.env[name];
    if (!raw) continue;
    text = text.split(raw).join('[DATABASE_URL]');
    try { for (const secret of [new URL(raw).password, decodeURIComponent(new URL(raw).password)]) if (secret) text = text.split(secret).join('[REDACTED]'); } catch {}
  }
  return text.replace(/postgres(?:ql)?:\/\/[^\s]+/g, '[DATABASE_URL]');
}
try {
  require('./migration-url.cjs').migrationUrl(process.env);
  const child = spawn(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--config', 'deployment/vps/prisma.config.ts'], {
    cwd: root, env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1', CHECKPOINT_DISABLE: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (const stream of [child.stdout, child.stderr]) {
    let pending = '';
    stream.on('data', chunk => { pending += chunk.toString(); const lines = pending.split('\n'); pending = lines.pop(); for (const line of lines) console.log(redact(line)); });
    stream.on('end', () => { if (pending) console.log(redact(pending)); });
  }
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => child.kill(signal));
  child.once('error', () => { console.error('Migration process failed to start'); process.exitCode = 1; });
  child.once('exit', code => { process.exitCode = code === 0 ? 0 : 1; });
} catch { console.error('Migrator configuration rejected; no migration started'); process.exitCode = 2; }
