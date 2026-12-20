import { readDeploymentProfile } from "../../config/deployment-profile";
import { PrismaService } from "../../prisma/prisma.service";
import { CanActivate, ExecutionContext, Injectable, NotFoundException } from "@nestjs/common";

import { ArtistAuthGuard, type ArtistRequest } from "../auth/artist-auth.guard";

// Legacy aliases pass verified identity to the ownership checks in the service.
// Anonymous Guest documents use the separate transient commerce endpoints;
// stored Guest/orphan records never gain editor access through these aliases.
@Injectable()
export class PortfolioAccessGuard implements CanActivate {
  constructor(private readonly artistAuthGuard: ArtistAuthGuard) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<ArtistRequest>();
    if (!request.headers.authorization) return true;
    return this.artistAuthGuard.canActivate(context);
  }
}

// Multipart aliases must authorize before their interceptor buffers file bytes.
// Existing service ownership/revision checks remain authoritative at mutation.
@Injectable()
export class PortfolioUploadGuard implements CanActivate {
  constructor(private readonly artistAuthGuard: ArtistAuthGuard, private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    if (readDeploymentProfile() !== "vps") return true;
    await this.artistAuthGuard.canActivate(context);
    const request = context.switchToHttp().getRequest<ArtistRequest>();
    const id = request.params.id;
    if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) throw new NotFoundException();
    const owned = await this.prisma.portfolioProject.findFirst({ where: { id, artistAccountId: request.artistUser!.id }, select: { id: true } });
    if (!owned) throw new NotFoundException();
    return true;
  }
}
