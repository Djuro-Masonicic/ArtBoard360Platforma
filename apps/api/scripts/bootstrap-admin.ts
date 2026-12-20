import { constants, openSync, closeSync, fstatSync, readSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { bootstrapDatabaseConfig } from "../src/config/database-connection";
import { readDeploymentProfile } from "../src/config/deployment-profile";
import { hashPassword } from "../src/modules/auth/auth-crypto";

/** Narrow DB function is dependency-injectable for offline idempotency tests. */
export async function bootstrapAdmin(db: Pick<PrismaClient, "adminUser" | "artistAccount">, input: { email: string; name: string; password: string }) {
  const email = input.email.trim().toLowerCase(), name = input.name.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 100 ||
      input.password.length < 12 || input.password.length > 256) throw new Error("Invalid bootstrap input");
  if (await db.adminUser.findUnique({ where: { email } })) return "already-exists";
  if (await db.artistAccount.findUnique({ where: { email }, select: { id: true } })) throw new Error("Existing artist email cannot be promoted");
  try { await db.adminUser.create({ data: { email, name, passwordHash: await hashPassword(input.password) } }); }
  catch (error) {
    if ((error as { code?: string }).code === "P2002" && await db.adminUser.findUnique({ where: { email } })) return "already-exists";
    throw error;
  }
  return "created";
}
export async function passwordInput() {
  const file = process.env.ADMIN_BOOTSTRAP_PASSWORD_FILE;
  if (file) {
    if (process.argv.includes("--password-stdin")) throw new Error("Choose one password input");
    const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.size > 1024 || (process.platform !== "win32" && (stat.mode & 0o077) !== 0)) throw new Error("Unsafe password file permissions");
      const buffer = Buffer.alloc(1025); let bytes=0, read=0;
      while (bytes < buffer.length && (read=readSync(fd,buffer,bytes,buffer.length-bytes,null)) > 0) bytes+=read;
      if(bytes>1024)throw new Error("Password input too large");
      return buffer.subarray(0,bytes).toString("utf8").replace(/\r?\n$/, "");
    } finally { closeSync(fd); }
  }
  if (process.argv.slice(2).join(" ") !== "--password-stdin" || process.stdin.isTTY) throw new Error("Pipe a protected password file through stdin");
  const chunks: Buffer[] = []; let bytes = 0;
  const deadline=setTimeout(()=>process.stdin.destroy(new Error("Password stdin deadline exceeded")),15_000);
  try { for await (const value of process.stdin) { const chunk = Buffer.from(value); bytes += chunk.length; if (bytes > 1024) throw new Error("Password input too large"); chunks.push(chunk); } }
  finally { clearTimeout(deadline); }
  return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
}
async function main() {
  if (readDeploymentProfile() !== "vps" || process.env.APP_ENV !== "production" || process.env.NODE_ENV !== "production" || process.env.VPS_RESOURCE_ACKNOWLEDGEMENT !== "dedicated-production-resources" || process.env.ADMIN_BOOTSTRAP_CONFIRM !== "create-initial-admin")
    throw new Error("Explicit VPS bootstrap authorization required");
  if (process.argv.slice(2).some(arg => arg !== "--password-stdin")) throw new Error("Unknown argument");
  const password = await passwordInput(), email = process.env.ADMIN_BOOTSTRAP_EMAIL ?? "", name = process.env.ADMIN_BOOTSTRAP_NAME ?? "";
  const db = new PrismaClient({ adapter: new PrismaPg(bootstrapDatabaseConfig(process.env.BOOTSTRAP_DATABASE_URL ?? "")), log: [] });
  try { const result = await bootstrapAdmin(db, { email, name, password }); console.info("Admin bootstrap: " + result); }
  finally { await db.$disconnect(); }
}
if (require.main === module) void main().catch(() => { console.error("Admin bootstrap failed; check input, permissions and database TLS (no details logged)."); process.exitCode = 1; });
