import { CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Header, HttpException, Injectable, NotFoundException, Param, Query, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AdminAuthGuard, type AdminRequest } from '../modules/auth/admin-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { isUuid } from './config';
import { audit, boundedTransaction, ObservationDatabase, type AuditAction } from './database';
import { parseLogQuery } from './log-query';
import { requestContext } from './request-context';
import { emit, observationConfig } from './telemetry';

export class LogReadLimiter {
  private readonly windows = new Map<string, { until: number; count: number }>();
  allow(id: string, now = Date.now()) {
    for (const [key, window] of this.windows) if (window.until <= now) this.windows.delete(key);
    const value = this.windows.get(id);
    if (!value) { if (this.windows.size >= 1024) return false; this.windows.set(id, { until: now + 60_000, count: 1 }); return true; }
    return ++value.count <= 30;
  }
}
@Injectable()
export class ObservationReadGuard implements CanActivate {
  private readonly limiter = new LogReadLimiter();
  canActivate(context: ExecutionContext) {
    const actor = context.switchToHttp().getRequest<AdminRequest>().adminUser;
    if (!observationConfig.admin || !actor || !observationConfig.readers.has(actor.id.toLowerCase())) {
      emit('admin.logs.denied'); throw new ForbiddenException('Application log access is disabled or not granted');
    }
    if (!this.limiter.allow(actor.id)) throw new HttpException('Too many log reads; retry in one minute', 429);
    return true;
  }
}

type LogRow = { id: string; occurredAt: Date; cursorAt?: string; module: string; eventName: string; level: string; message: string; errorCode: string; requestId: string | null; fingerprint: string; [key: string]: unknown };
@Controller('admin/application-logs')
@UseGuards(AdminAuthGuard, ObservationReadGuard)
export class ApplicationLogsController {
  constructor(private readonly prisma: PrismaService, private readonly database: ObservationDatabase) {}

  private async read<T>(action: AuditAction, work: (tx: Prisma.TransactionClient) => Promise<T>, id?: string, range?: { from: Date; to: Date }) {
    // Never label an unavailable database as an empty error list. No raw DB error escapes.
    try {
      return await boundedTransaction(this.prisma, async tx => {
        const value = await work(tx);
        await audit(tx, action, id, undefined, undefined, range);
        return value;
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new ServiceUnavailableException('Application logs are unavailable; check migration and database readiness');
    }
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query() raw: Record<string, unknown>) {
    const query = parseLogQuery(raw);
    return this.read('logs.list', async tx => {
      const rows = await tx.$queryRaw<LogRow[]>`SELECT "id", "occurredAt", to_char("occurredAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorAt", "service", "module", "eventName", "level", "message", "errorCode", "requestId", "correlationId", "actorType", "actorId", "entityId", "durationMs", "attempt", "release", "fingerprint" FROM "ApplicationError" WHERE ${query.pageWhere} ORDER BY "occurredAt" DESC, "id" DESC LIMIT ${query.limit + 1}`;
      const items = rows.slice(0, query.limit), last = items.at(-1);
      return { items, from: query.from, to: query.to, nextCursor: rows.length > query.limit && last ? `${last.cursorAt ?? last.occurredAt.toISOString()}~${last.id}` : null, capture: this.database.status(), requestId: requestContext.getStore()?.requestId };
    }, undefined, query);
  }

  @Get('summary')
  @Header('Cache-Control', 'private, no-store')
  async summary(@Query() raw: Record<string, unknown>) {
    const query = parseLogQuery(raw);
    return this.read('logs.summary', async tx => {
      const groups = await tx.$queryRaw<Array<{ module: string; level: string; total: string }>>`SELECT "module", "level", COUNT(*)::text AS total FROM "ApplicationError" WHERE ${query.where} GROUP BY "module", "level" ORDER BY "module", "level"`;
      const fingerprints = await tx.$queryRaw`SELECT "fingerprint", "module", "errorCode", COUNT(*)::text AS total, MIN("occurredAt") AS "firstSeen", MAX("occurredAt") AS "lastSeen" FROM "ApplicationError" WHERE ${query.where} GROUP BY "fingerprint", "module", "errorCode" ORDER BY COUNT(*) DESC, "fingerprint" LIMIT 25`;
      return { groups, fingerprints, from: query.from, to: query.to, capture: this.database.status() };
    }, undefined, query);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async detail(@Param('id') id: string) {
    if (!isUuid(id)) throw new NotFoundException('Log not found');
    return this.read('logs.detail', async tx => {
      const rows = await tx.$queryRaw<LogRow[]>`SELECT "id", "occurredAt", "ingestedAt", "service", "environment", "module", "eventName", "level", "message", "errorCode", "requestId", "correlationId", "actorType", "actorId", "entityId", "durationMs", "attempt", "release", "fingerprint", "metadata" FROM "ApplicationError" WHERE "id" = ${id}::uuid`;
      if (!rows[0]) throw new NotFoundException('Log not found');
      return rows[0];
    }, id);
  }
}
