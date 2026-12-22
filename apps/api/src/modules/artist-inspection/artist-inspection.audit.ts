import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { boundedTransaction } from '../../observability/database';
import { observationConfig } from '../../observability/telemetry';
import { requestContext } from '../../observability/request-context';
import { isUuid } from '../../observability/config';

export type SupportAction = 'support.profile' | 'support.dashboard' | 'support.project';
/** Mandatory, append-only audit, independent of optional telemetry flags. Fail closed. */
export async function supportAudit(db: PrismaService, action: SupportAction, artistId: string,
  actorId: string | undefined, allowed: boolean) {
  try {
    const requestId = requestContext.getStore()?.requestId;
    await boundedTransaction(db, tx => tx.$executeRaw`INSERT INTO "AuditLog"
      ("actorId", "action", "entityId", "requestId", "release", "beforeSummary", "afterSummary")
      VALUES (${isUuid(actorId) ? actorId : null}::uuid, ${action}, ${isUuid(artistId) ? artistId : null}::uuid,
      ${isUuid(requestId) ? requestId : null}::uuid, ${observationConfig.release}, '{}'::jsonb,
      ${JSON.stringify({ status: allowed ? 'ALLOWED' : 'DENIED' })}::jsonb)`);
  } catch { throw new ServiceUnavailableException('Administratorski pregled trenutno nije dostupan.'); }
}
