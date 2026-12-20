import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

import { env } from "../config/env";
import { databasePoolConfig } from "../config/database-connection";
import { stopBackgroundWorkers } from "../common/managed-worker";
import { drainObservability } from "../observability/lifecycle";
import { drainAnalytics } from "../analytics/lifecycle";
import { emitExisting } from "../observability/telemetry";

/**
 * PrismaService owns the database connection lifecycle.
 * That keeps connection setup out of feature modules.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const adapter = new PrismaPg(databasePoolConfig(env.databaseUrl));

    super({
      adapter,
      // Query/connection exceptions are classified at the application boundary.
      // Prisma's raw console logger may contain SQL parameters or connection URLs.
      log: [],
    });
  }

  async onModuleInit() {
    try { await this.$connect(); }
    catch (error) { emitExisting('framework.error', { error }); throw error; }
  }

  async onModuleDestroy() {
    await stopBackgroundWorkers();
    await drainAnalytics();
    await drainObservability();
    await this.$disconnect();
  }
}
