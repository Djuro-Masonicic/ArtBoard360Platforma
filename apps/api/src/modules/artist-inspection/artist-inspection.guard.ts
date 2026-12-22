import { BadRequestException, CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { AdminRequest } from '../auth/admin-auth.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { verifiedActor } from '../../observability/request-context';
import { supportAudit, type SupportAction } from './artist-inspection.audit';

@Injectable()
export class ArtistInspectionGuard implements CanActivate {
  constructor(private readonly auth: AuthService, private readonly db: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AdminRequest>();
    const res = context.switchToHttp().getResponse();
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    const action: SupportAction = req.params.view === 'profile' ? 'support.profile'
      : req.params.projectId ? 'support.project' : 'support.dashboard';
    const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    let actor;
    try { if (token) actor = await this.auth.getAuthenticatedAdminUser(token); }
    catch (error) { if (!(error instanceof UnauthorizedException)) throw error; }
    if (!actor || actor.role !== 'SUPER_ADMIN') {
      await supportAudit(this.db, action, String(req.params.id), actor?.id, false);
      if (!actor) throw new UnauthorizedException('Administratorska prijava je potrebna.');
      throw new ForbiddenException('Pregled je dostupan samo SUPER_ADMIN korisniku.');
    }
    req.adminUser = actor;
    verifiedActor('ADMIN', actor.id);
    const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    if (!uuid.test(String(req.params.id)) ||
        (req.params.projectId ? !uuid.test(String(req.params.projectId)) : !['profile', 'dashboard'].includes(String(req.params.view))) ||
        (req.query.page !== undefined && !/^[1-9]\d{0,5}$/.test(String(req.query.page)))) {
      await supportAudit(this.db, action, String(req.params.id), actor.id, false);
      throw new BadRequestException('Neispravan zahtjev za pregled.');
    }
    return true;
  }
}
