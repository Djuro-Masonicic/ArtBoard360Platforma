import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from ".prisma/collections-client";
import { env } from "../../config/env";
import { databasePoolConfig } from "../../config/database-connection";
import { stopBackgroundWorkers } from "../../common/managed-worker";

/** New model client; legacy services retain the pre-migration write schema. */
@Injectable()
export class CollectionsPrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg(databasePoolConfig(env.databaseUrl)), log: [] });
  }
  async onModuleDestroy() { await stopBackgroundWorkers(); await this.$disconnect(); }
}
