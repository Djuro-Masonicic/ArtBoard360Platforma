'use strict';
(async () => {
  const target = new URL(process.argv[2]);
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1') throw Error('Local health target required');
  const response = await fetch(target, { signal: AbortSignal.timeout(3000), redirect: 'error' });
  if (!response.ok || (await response.json()).status !== 'ready') throw Error('Not ready');
})().catch(() => { console.error('Healthcheck failed'); process.exitCode = 1; });
