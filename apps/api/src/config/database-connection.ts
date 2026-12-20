import { readFileSync } from "node:fs";
import { checkServerIdentity } from "node:tls";
import { X509Certificate } from "node:crypto";
import type { PoolConfig } from "pg";
import { readDeploymentProfile } from "./deployment-profile";
function postgresUrl(value: string) {
  try { return new URL(value); } catch { throw new Error("Invalid PostgreSQL URL"); }
}

/** Reject URL overrides: pg replaces an explicit ssl object when parsing them. */
export function verifiedDatabaseConfig(connectionString: string, caFile: string): PoolConfig {
  const url = postgresUrl(connectionString);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !url.username || !url.password) throw new Error("Explicit PostgreSQL target required");
  if (url.search || url.hash) throw new Error("Raw PostgreSQL URL required; query/fragment overrides forbidden");
  if (!caFile) throw new Error("PG_TLS_CA_FILE required");
  const ca = readFileSync(caFile, "utf8");
  const certificates = ca.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
  if (!certificates?.length || ca.replace(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g, "").trim()) throw new Error("Invalid PostgreSQL CA file");
  try { for (const certificate of certificates) new X509Certificate(certificate); }
  catch { throw new Error("Invalid PostgreSQL CA file"); }
  return { connectionString, ssl: { ca, rejectUnauthorized: true,
    checkServerIdentity: (_hostname, certificate) => checkServerIdentity(url.hostname, certificate) },
    connectionTimeoutMillis: 5000, query_timeout: 10_000 };
}
export function databasePoolConfig(connectionString: string, source: NodeJS.ProcessEnv = process.env): PoolConfig {
  if (readDeploymentProfile(source) !== "vps") return { connectionString };
  return roleDatabaseConfig(connectionString, source, "artboard_app");
}
/** Fixed tool contracts: callers cannot choose an expected role via ENV. */
export function migrationDatabaseConfig(connectionString: string, source: NodeJS.ProcessEnv = process.env): PoolConfig {
  if (readDeploymentProfile(source) !== "vps") throw new Error("Explicit VPS migration profile required");
  return roleDatabaseConfig(connectionString, source, "artboard_migrator");
}
export function bootstrapDatabaseConfig(connectionString: string, source: NodeJS.ProcessEnv = process.env): PoolConfig {
  if (readDeploymentProfile(source) !== "vps") throw new Error("Explicit VPS bootstrap profile required");
  return roleDatabaseConfig(connectionString, source, "artboard_bootstrap");
}
function roleDatabaseConfig(connectionString: string, source: NodeJS.ProcessEnv, role: string): PoolConfig {
  const url = postgresUrl(connectionString), expectedHost = source.VPS_DATABASE_HOST;
  if (!expectedHost || url.hostname !== expectedHost || (url.port || "5432") !== "5432" || url.pathname !== "/artboard" || decodeURIComponent(url.username) !== role || /railway|rlwy/i.test(url.hostname)) throw new Error("VPS database target mismatch");
  return verifiedDatabaseConfig(connectionString, source.PG_TLS_CA_FILE ?? "");
}
