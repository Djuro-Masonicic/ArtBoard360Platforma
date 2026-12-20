import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isUuid } from './config';
import { modules } from './event-catalog';

export function parseLogQuery(query: Record<string, unknown>, now = new Date()) {
  const allowed = ['from', 'to', 'module', 'level', 'service', 'requestId', 'actorId', 'entityId', 'fingerprint', 'release', 'cursor', 'limit'];
  if (Object.keys(query).some(key => !allowed.includes(key))) throw new BadRequestException('Unknown log filter');
  const string = (key: string) => {
    const value = query[key];
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string' || value.length > 160) throw new BadRequestException('Invalid log filter');
    return value;
  };
  const instant = (value: string | undefined, fallback: Date) => {
    if (!value) return fallback;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) throw new BadRequestException('Use an exact UTC timestamp');
    const date = new Date(value);
    if (!Number.isFinite(+date) || date.toISOString() !== value) throw new BadRequestException('Invalid timestamp');
    return date;
  };
  const to = instant(string('to'), now), from = instant(string('from'), new Date(+to - 86_400_000));
  if (+from >= +to || +to - +from > 31 * 86_400_000 || +to > +now + 60_000) throw new BadRequestException('Log range must be between zero and 31 days');
  const enumValue = (key: string, values: readonly string[]) => {
    const value = string(key); if (value && !values.includes(value)) throw new BadRequestException('Invalid log filter'); return value;
  };
  const module = enumValue('module', modules), level = enumValue('level', ['WARN', 'ERROR']), service = enumValue('service', ['api', 'worker']);
  const uuid = (key: string) => { const value = string(key); if (value && !isUuid(value)) throw new BadRequestException('Invalid identifier'); return value; };
  const requestId = uuid('requestId'), actorId = uuid('actorId'), entityId = uuid('entityId');
  const fingerprint = string('fingerprint'), release = string('release');
  if (fingerprint && !/^[a-f0-9]{64}$/.test(fingerprint)) throw new BadRequestException('Invalid fingerprint');
  if (release && release !== 'unknown' && !/^[a-f0-9]{40}$/.test(release)) throw new BadRequestException('Invalid release');
  const rawLimit = string('limit');
  if (rawLimit && !/^(?:[1-9]\d?|100)$/.test(rawLimit)) throw new BadRequestException('Limit must be 1–100');
  const limit = Number(rawLimit ?? '50');
  const rawCursor = string('cursor'); let cursor: { at: string; id: string } | undefined;
  if (rawCursor) {
    const parts = rawCursor.split('~');
    if (parts.length !== 2 || !isUuid(parts[1])) throw new BadRequestException('Invalid cursor');
    const at = parts[0]!, date = new Date(at);
    // Preserve PostgreSQL microseconds in the cursor instead of round-tripping
    // through JS Date's millisecond precision (which can skip equal-time rows).
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.(?:\d{3}|\d{6})Z$/.test(at) || !Number.isFinite(+date) || date.toISOString() !== at.replace(/(\.\d{3})\d{3}Z$/, '$1Z')) throw new BadRequestException('Invalid cursor time');
    if (+date < +from || +date >= +to) throw new BadRequestException('Cursor is outside the selected range');
    cursor = { at, id: parts[1]! };
  }
  const clauses = [Prisma.sql`"occurredAt" >= ${from}`, Prisma.sql`"occurredAt" < ${to}`];
  if (module) clauses.push(Prisma.sql`"module" = ${module}`);
  if (level) clauses.push(Prisma.sql`"level" = ${level}`);
  if (service) clauses.push(Prisma.sql`"service" = ${service}`);
  if (requestId) clauses.push(Prisma.sql`"requestId" = ${requestId}::uuid`);
  if (actorId) clauses.push(Prisma.sql`"actorId" = ${actorId}::uuid`);
  if (entityId) clauses.push(Prisma.sql`"entityId" = ${entityId}::uuid`);
  if (fingerprint) clauses.push(Prisma.sql`"fingerprint" = ${fingerprint}`);
  if (release) clauses.push(Prisma.sql`"release" = ${release}`);
  const where = Prisma.join(clauses, ' AND ');
  const pageWhere = cursor ? Prisma.sql`${where} AND ("occurredAt", "id") < (${cursor.at}::timestamptz, ${cursor.id}::uuid)` : where;
  return { from, to, limit, where, pageWhere };
}
