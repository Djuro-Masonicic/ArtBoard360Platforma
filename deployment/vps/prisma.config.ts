import { defineConfig } from "prisma/config";
import { resolve } from "node:path";
import { migrationUrl } from "./migration-url.cjs";
export default defineConfig({
  schema: resolve(__dirname, "../../apps/api/prisma/schema.prisma"),
  migrations: { path: resolve(__dirname, "../../apps/api/prisma/migrations") },
  datasource: { url: migrationUrl(process.env) },
});
