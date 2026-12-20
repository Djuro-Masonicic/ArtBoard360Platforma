import { privateFileCodes } from "../common/private-file-errors";
import { createHash, randomUUID } from 'node:crypto';
import type { LoggerService } from '@nestjs/common';
import { catalog, mailOperations, type MailOperation, type EventName } from './event-catalog';
import { isUuid, readObservabilityConfig } from './config';
import { requestContext, type ObservationContext } from './request-context';
import { readAppEnvironment } from '../config/app-environment';

export const observationConfig = readObservabilityConfig();
const errorCodes = new Set([...privateFileCodes, 'ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EPIPE', 'P2002', 'P2010', 'P2024', 'P2028', 'P1001', '42P01', '57014', '55P03', '28P01', 'AbortError', 'TypeError', 'RangeError', 'EMAIL_CONFIGURATION', 'EMAIL_PROVIDER_AUTH', 'EMAIL_PROVIDER_VALIDATION', 'EMAIL_PROVIDER_RATE_LIMIT', 'EMAIL_PROVIDER_UNAVAILABLE', 'EMAIL_PROVIDER_UNKNOWN']);
export function classifyError(error: unknown): string {
  // Do not evaluate arbitrary getters, serialize Error/cause, or copy messages.
  try {
    if (!error || typeof error !== 'object') return 'UNKNOWN';
    for (const key of ['code', 'name']) {
      const value = Object.getOwnPropertyDescriptor(error, key)?.value;
      if (typeof value === 'string' && errorCodes.has(value)) return value;
    }
    if (error instanceof TypeError) return 'TypeError';
    if (error instanceof RangeError) return 'RangeError';
  } catch { /* A hostile proxy must not affect a business operation. */ }
  return 'UNKNOWN';
}
export function routeTemplate(value: unknown): string {
  return typeof value === 'string' && value.length <= 160 && /^\/[A-Za-z0-9/_:.-]*$/.test(value) ? value : 'unmatched';
}
export type EventInput = ObservationContext & {
  service?: 'api' | 'worker'; error?: unknown; durationMs?: number; attempt?: number;
  entityId?: string; statusCode?: number; method?: string;
  droppedErrors?: number; queueSize?: number;
  mailOperation?: MailOperation;
  state?: 'enabled' | 'disabled' | 'draining' | 'stopped';
};
export type SafeEvent = {
  id: string; occurredAt: string; service: string; environment: string;
  module: string; eventName: string; level: string; message: string; errorCode: string;
  requestId: string | null; correlationId: string | null; actorType: string;
  actorId: string | null; entityId: string | null; durationMs: number | null;
  attempt: number | null; release: string; fingerprint: string; metadata: Record<string, string | number>;
};
export function safeEvent(name: EventName, input: EventInput = {}, context = requestContext.getStore()): SafeEvent {
  // Only the statically owned catalog and enumerated primitive fields are emitted.
  const definition = Object.hasOwn(catalog, name) ? catalog[name] : catalog['framework.error'];
  const [module, level, message] = definition;
  const data = { ...context, ...input };
  const uuid = (value: unknown) => isUuid(value) ? value.toLowerCase() : null;
  const integer = (value: unknown, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(max, Math.round(value)) : null;
  const errorCode = input.error === undefined ? 'UNSPECIFIED' : classifyError(input.error);
  const metadata: SafeEvent['metadata'] = {};
  if (data.routeId) metadata.routeId = routeTemplate(data.routeId);
  if (['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(input.method ?? '')) metadata.method = input.method!;
  if (Number.isInteger(input.statusCode) && input.statusCode! >= 100 && input.statusCode! <= 599) metadata.statusCode = input.statusCode!;
  if (['enabled', 'disabled', 'draining', 'stopped'].includes(input.state ?? '')) metadata.state = input.state!;
  if (mailOperations.includes(input.mailOperation!)) metadata.mailOperation = input.mailOperation!;
  for (const field of ['droppedErrors', 'queueSize'] as const) { const value = integer(input[field], 2_147_483_647); if (value !== null) metadata[field] = value; }
  return {
    id: randomUUID(), occurredAt: new Date().toISOString(), service: input.service === 'worker' ? 'worker' : 'api',
    environment: readAppEnvironment(process.env.APP_ENV, process.env.NODE_ENV),
    module, eventName: Object.hasOwn(catalog, name) ? name : 'framework.error', level, message, errorCode,
    requestId: uuid(data.requestId), correlationId: uuid(data.correlationId),
    actorType: ['ADMIN', 'ARTIST'].includes(data.actorType ?? '') ? data.actorType! : 'SYSTEM',
    actorId: uuid(data.actorId), entityId: uuid(input.entityId), durationMs: integer(input.durationMs, 86_400_000),
    attempt: integer(input.attempt, 1000), release: observationConfig.release,
    fingerprint: createHash('sha256').update([module, name, errorCode, metadata.routeId ?? '', metadata.statusCode ?? ''].join('|')).digest('hex'), metadata,
  };
}
let sink: ((event: SafeEvent) => void) | undefined;
export function attachErrorSink(next: (event: SafeEvent) => void) { sink = next; return () => { if (sink === next) sink = undefined; }; }
let droppedStdout = 0;
// A closed logging pipe is an observability failure, not an application crash.
process.stdout.on('error', () => { droppedStdout++; });
process.stderr.on('error', () => { droppedStdout++; });
export function stdoutDrops() { return droppedStdout; }
export function emit(name: EventName, input: EventInput = {}) {
  writeEvent(name, input, false);
}
/** Converted existing log sites remain redacted and visible with capture OFF. */
export function emitExisting(name: EventName, input: EventInput = {}) {
  writeEvent(name, input, true);
}
function writeEvent(name: EventName, input: EventInput, existing: boolean) {
  if (!existing && !observationConfig.enabled) return;
  try {
    const event = safeEvent(name, input), line = JSON.stringify(event) + '\n';
    if (Buffer.byteLength(line) > 4096) return;
    const stream = event.level === 'ERROR' ? process.stderr : process.stdout;
    // Node's pipe queue is bounded by checking both backpressure and byte length.
    if (!stream.destroyed && !stream.writableNeedDrain && stream.writableLength < 64 * 1024) stream.write(line);
    else droppedStdout++;
    if (observationConfig.enabled && event.level !== 'INFO') { try { sink?.(event); } catch { /* best effort only */ } }
  } catch { /* Telemetry can never change a completed job or request result. */ }
}

export const safeNestLogger: LoggerService = {
  log: () => emitExisting('framework.info'), debug: () => {}, verbose: () => {},
  warn: () => emitExisting('framework.warn'), error: () => emitExisting('framework.error'), fatal: () => emitExisting('framework.error'),
};
