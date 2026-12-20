import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from ".prisma/collections-client";
import { env } from "../../config/env";
import { databasePoolConfig } from "../../config/database-connection";
import { verifyRuntimeDatabaseRole } from "../../config/database-role";
import { stopBackgroundWorkers } from "../../common/managed-worker";

/** New model client; legacy services retain the pre-migration write schema. */
@Injectable()
export class CollectionsPrismaService extends PrismaClient implements OnModuleDestroy, OnModuleInit {
  constructor() {
    super({ adapter: new PrismaPg(databasePoolConfig(env.databaseUrl)), log: [] });
  }
  async onModuleInit(){if(env.runtimePolicy.vps){await this.$connect();await verifyRuntimeDatabaseRole(this)}}
  async onModuleDestroy() { await stopBackgroundWorkers(); await this.$disconnect(); }
}
