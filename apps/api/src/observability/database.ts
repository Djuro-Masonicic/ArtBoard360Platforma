import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorBuffer } from './error-buffer';
import { attachErrorSink, emit, observationConfig, stdoutDrops, type SafeEvent } from './telemetry';
import { requestContext } from './request-context';
import { isUuid } from './config';
import { registerObservationDrain } from './lifecycle';
export async function boundedTransaction<T>(prisma: PrismaService, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET LOCAL statement_timeout = '1000ms'`;
    await tx.$executeRaw`SET LOCAL lock_timeout = '250ms'`;
    return operation(tx);
  }, { maxWait: 250, timeout: 1500 });
}

export type AuditAction = 'logs.list' | 'logs.summary' | 'logs.detail' | 'submission.review' | 'submission.revision_requested' | 'opportunity.update' | 'analytics.users' | 'analytics.features' | 'analytics.visitors';
export async function audit(tx: Prisma.TransactionClient, action: AuditAction, entityId?: string, beforeStatus?: string, afterStatus?: string, range?: { from: Date; to: Date }) {
  if (!observationConfig.audit) return;
  const context = requestContext.getStore();
  if (context?.actorType !== 'ADMIN' || !isUuid(context.actorId)) throw Error('Verified administrator context required for audit');
  const status = (value?: string) => value && ['PENDING', 'APPROVED', 'REJECTED', 'DELETED'].includes(value) ? value : null;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("actorId", "action", "entityId", "requestId", "release", "beforeSummary", "afterSummary")
    VALUES (${context.actorId}::uuid, ${action}, ${isUuid(entityId) ? entityId : null}::uuid,
      ${context.requestId ?? null}::uuid, ${observationConfig.release},
      ${JSON.stringify({ status: status(beforeStatus) })}::jsonb, ${JSON.stringify({ status: status(afterStatus), ...(range ? { rangeFrom: range.from.toISOString(), rangeTo: range.to.toISOString() } : {}) })}::jsonb)`;
}

@Injectable()
export class ObservationDatabase implements OnModuleInit {
  readonly buffer: ErrorBuffer;
  private timer?: ReturnType<typeof setInterval>;
  private retentionTimer?: ReturnType<typeof setInterval>;
  private retentionActive?: Promise<void>;
  private retentionFailed = false;
  private tickActive?: Promise<void>;
  constructor(private readonly prisma: PrismaService) {
    this.buffer = new ErrorBuffer(events => this.write(events));
  }
  async onModuleInit() {
    if (observationConfig.audit) await boundedTransaction(this.prisma, verifyAuditRole);
    if (!observationConfig.database) return;
    const detach = attachErrorSink(event => this.buffer.add(event));
    let lastDiagnostic = 0, lastDropped = 0;
    this.timer = setInterval(() => {
      if (this.tickActive) return;
      this.tickActive = this.buffer.flush().then(() => {
        if (this.buffer.dropped !== lastDropped && Date.now() - lastDiagnostic >= 30_000) {
          lastDiagnostic = Date.now(); lastDropped = this.buffer.dropped;
          // INFO bypasses the error sink; outages cannot recursively enqueue diagnostics.
          emit('observation.buffer.status', { droppedErrors: lastDropped, queueSize: this.buffer.status().queued });
        }
      }).finally(() => { this.tickActive = undefined; });
    }, 1000); this.timer.unref();
    if (observationConfig.retention) {
      this.retentionTimer = setInterval(() => {
        if (this.retentionActive) return;
        this.retentionActive = this.retain().finally(() => { this.retentionActive = undefined; });
      }, 3_600_000); this.retentionTimer.unref();
    }
    registerObservationDrain(async () => {
      clearInterval(this.timer); clearInterval(this.retentionTimer); detach();
      await this.buffer.close(); await this.tickActive; await this.retentionActive;
    });
  }
  status() { return { enabled: observationConfig.enabled, databaseEnabled: observationConfig.database, ...this.buffer.status(), stdoutDropped: stdoutDrops(), retentionEnabled: observationConfig.retention, retentionFailed: this.retentionFailed }; }
  private async write(events: SafeEvent[]) {
    await boundedTransaction(this.prisma, async tx => {
      await tx.$executeRaw`INSERT INTO "ApplicationError" ("id", "occurredAt", "service", "environment", "module", "eventName", "level", "message", "errorCode", "requestId", "correlationId", "actorType", "actorId", "entityId", "durationMs", "attempt", "release", "fingerprint", "metadata")
        SELECT x.id::uuid, x."occurredAt"::timestamptz, x.service, x.environment, x.module, x."eventName", x.level, x.message, x."errorCode", x."requestId"::uuid, x."correlationId"::uuid, x."actorType", x."actorId"::uuid, x."entityId"::uuid, x."durationMs", x.attempt, x.release, x.fingerprint, x.metadata
        FROM jsonb_to_recordset(${JSON.stringify(events)}::jsonb) AS x(id text, "occurredAt" text, service text, environment text, module text, "eventName" text, level text, message text, "errorCode" text, "requestId" text, "correlationId" text, "actorType" text, "actorId" text, "entityId" text, "durationMs" integer, attempt integer, release text, fingerprint text, metadata jsonb)
        ON CONFLICT ("id") DO NOTHING`;
    });
  }
  private async retain() {
    try {
      await boundedTransaction(this.prisma, tx => tx.$queryRaw`SELECT public.artboard_purge_application_errors()`);
      this.retentionFailed = false;
    } catch { this.retentionFailed = true; }
  }
}

/** Startup gate: REVOKE alone cannot constrain a database/table owner or member. */
export async function verifyAuditRole(tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<Array<{ safe: boolean }>>`SELECT
    NOT r.rolsuper AND NOT r.rolcreatedb AND NOT r.rolcreaterole AND NOT r.rolreplication AND NOT r.rolbypassrls
    AND NOT pg_has_role(current_user, d.datdba, 'MEMBER')
    AND NOT pg_has_role(current_user, c.relowner, 'MEMBER')
    AND NOT has_schema_privilege(current_user, 'public', 'CREATE')
    AND NOT has_table_privilege(current_user, c.oid, 'UPDATE,DELETE,TRUNCATE,TRIGGER')
    AND NOT has_any_column_privilege(current_user, c.oid, 'UPDATE') AS safe
    FROM pg_roles r JOIN pg_database d ON d.datname=current_database()
    JOIN pg_class c ON c.oid=to_regclass('public."AuditLog"') WHERE r.rolname=current_user`;
  if (rows.length !== 1 || rows[0]?.safe !== true) throw Error('Audit requires migrated tables and a restricted non-owner runtime role');
}
