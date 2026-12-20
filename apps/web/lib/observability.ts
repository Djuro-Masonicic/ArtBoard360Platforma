/** Shared helpers are browser-safe; only the server emits these fixed messages. */
export function upstreamRequestId(response: Response) {
  const value = response.headers.get('x-request-id');
  return value && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value) ? value : undefined;
}
export function webObservation(eventName: 'web.upstream.failed' | 'auth.logout.cookie_cleared', module: 'api' | 'generator' | 'qr' | 'admin' | 'artist', requestId?: string, status?: number) {
  if (typeof window !== 'undefined' || process.env.OBSERVABILITY_ENABLED !== 'true') return;
  try {
    // No request, path, response body, error message, cookie or actor-supplied fields.
    if (!['web.upstream.failed', 'auth.logout.cookie_cleared'].includes(eventName) || !['api', 'generator', 'qr', 'admin', 'artist'].includes(module)) return;
    const linkedId = requestId && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId) ? requestId : undefined;
    const line = JSON.stringify({ id: crypto.randomUUID(), occurredAt: new Date().toISOString(), service: 'web', eventName, module, requestId: linkedId, status: Number.isInteger(status) && status! >= 100 && status! <= 599 ? status : undefined }) + '\n';
    if (!process.stdout.destroyed && !process.stdout.writableNeedDrain && process.stdout.writableLength < 64 * 1024) process.stdout.write(line, () => {});
  } catch { /* Server diagnostics must never change a fetch or logout result. */ }
}
