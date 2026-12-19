import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

import { env } from "../config/env";
import { databasePoolConfig } from "../config/database-connection";
import { stopBackgroundWorkers } from "../common/managed-worker";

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
      log: env.nodeEnv === "development" ? ["warn", "error"] : ["error"],
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await stopBackgroundWorkers();
    await this.$disconnect();
  }
}
