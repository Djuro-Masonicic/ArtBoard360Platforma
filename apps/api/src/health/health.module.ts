import { Controller, Get, Module, OnModuleDestroy, Res } from "@nestjs/common";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { stopAcceptingBackgroundWork } from "../common/managed-worker";

let stopping = false;
export function markStopping() { stopping = true; stopAcceptingBackgroundWork(); }
@Controller("health")
export class HealthController implements OnModuleDestroy {
  private pending?: Promise<boolean>;
  constructor(private readonly prisma: PrismaService) {}
  onModuleDestroy() { markStopping(); }
  @Get("live")
  live(@Res() response: Response) {
    response.set("Cache-Control", "no-store").status(stopping ? 503 : 200).json({ status: stopping ? "stopping" : "alive" });
  }
  @Get("ready")
  async ready(@Res() response: Response) {
    if (stopping) { response.set("Cache-Control", "no-store").status(503).json({ status: "not-ready" }); return; }
    // Deduplicate probes even if the bounded HTTP wait expires before the pool query.
    const query = this.pending ??= this.prisma.$queryRawUnsafe("SELECT 1").then(() => true, () => false).finally(() => { this.pending = undefined; });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ready = false;
    try { ready = await Promise.race([query, new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 2000); })]); }
    finally { clearTimeout(timer); }
    ready = ready && !stopping;
    response.set("Cache-Control", "no-store").status(ready ? 200 : 503).json({ status: ready ? "ready" : "not-ready" });
  }
}
@Module({ controllers: [HealthController] })
export class HealthModule {}
