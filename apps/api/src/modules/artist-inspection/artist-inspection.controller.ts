import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Query, Req, UseGuards } from '@nestjs/common';
import { AdminRequest } from '../auth/admin-auth.guard';
import { ArtistInspectionGuard } from './artist-inspection.guard';
import { ArtistInspectionService } from './artist-inspection.service';
import { supportAudit } from './artist-inspection.audit';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('admin/artists/:id/inspection')
@UseGuards(ArtistInspectionGuard)
export class ArtistInspectionController {
  constructor(private readonly service: ArtistInspectionService, private readonly db: PrismaService) {}
  @Get('portfolio/:projectId')
  async project(@Param('id', ParseUUIDPipe) id: string, @Param('projectId', ParseUUIDPipe) projectId: string, @Req() req: AdminRequest) {
    try {
      const data = await this.service.project(id, projectId);
      await supportAudit(this.db, 'support.project', id, req.adminUser!.id, true);
      return data;
    } catch (e) { await supportAudit(this.db, 'support.project', id, req.adminUser!.id, false); throw e; }
  }
  @Get(':view')
  async get(@Param('id', ParseUUIDPipe) id: string, @Param('view') view: string, @Query('page') page = '1', @Req() req: AdminRequest) {
    if (!['profile', 'dashboard'].includes(view) || !/^[1-9]\d{0,5}$/.test(page)) throw new BadRequestException('Neispravan pregled.');
    const action = view === 'profile' ? 'support.profile' : 'support.dashboard';
    try {
      const data = await this.service.get(id, view, Number(page));
      await supportAudit(this.db, action, id, req.adminUser!.id, true);
      return data;
    } catch (e) { await supportAudit(this.db, action, id, req.adminUser!.id, false); throw e; }
  }
}
