import { PrivateFileError } from "../common/private-file-errors";
import { Injectable, BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { env } from "../config/env";
import { readDeploymentProfile } from "../config/deployment-profile";
import { ManagedWorker } from "../common/managed-worker";
import { validateSourceContent } from "../common/uploads/content";
import { PrismaService } from "../prisma/prisma.service";
import { R2StorageService } from "./r2-storage.service";
import type { UploadEntityType } from "./storage.types";
import { emitExisting as emit } from "../observability/telemetry";

type Tx = Prisma.TransactionClient;
type Operation = { id: string; referenceId: string; ownerId: string | null; state: string; purpose: string; expiresAt: Date };
type ObjectRow = { id: string; operationId: string; entityType: UploadEntityType; mimeType: string; fileSizeBytes: number; originalFileName: string;
 incomingKey: string; sealedKey: string; publicKey: string; sha256: string | null; validatedAt: Date | null; publishedAt: Date | null; publicationRequested: boolean };
const digest = (body: Buffer) => createHash("sha256").update(body).digest("hex");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const extension: Record<string, string> = { "image/jpeg": "jpg", "image/jpg": "jpg", "image/pjpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "application/pdf": "pdf" };

@Injectable()
export class UploadLifecycleService implements OnModuleInit, OnModuleDestroy {
  readonly enabled = readDeploymentProfile() === "vps";
  private readonly worker?: ManagedWorker;
  private finalizing = false;
  constructor(private readonly prisma: PrismaService, private readonly storage: R2StorageService) {
    if (this.enabled) {
      const flag = process.env.UPLOAD_RECOVERY_WORKER_ENABLED;
      if (flag !== undefined && flag !== "true" && flag !== "false") throw Error("Invalid UPLOAD_RECOVERY_WORKER_ENABLED");
      this.worker = new ManagedWorker("upload-recovery", flag === "true", env.runtimePolicy.shutdownTimeoutMs);
    }
  }
  onModuleInit() { this.worker?.start(30_000, signal => this.recover(signal).then(() => {})); }
  onModuleDestroy() { return this.worker?.stop(); }
  async begin(purpose: "SUBMISSION" | "REVISION" | "SIGNED", referenceId: string, ownerId?: string) {
    if (!this.enabled) return undefined;
    if (!uuid.test(referenceId) || (ownerId && !uuid.test(ownerId))) throw new BadRequestException();
    const id = randomUUID();
    await this.prisma.$transaction(async tx => {
      if (purpose === "SIGNED") {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${"upload-sign:" + ownerId},0))`;
        const counts = await tx.$queryRaw<{ n: bigint }[]>`SELECT count(*) n FROM "UploadOperation" WHERE "ownerId"=${ownerId ?? null}::uuid AND purpose='SIGNED' AND state='OPEN' AND "createdAt">CURRENT_TIMESTAMP - interval '5 minutes'`;
        if (Number(counts[0]!.n) >= 32) throw new ServiceUnavailableException("Upload capacity is busy. Please retry.");
      }
      await tx.$executeRaw`INSERT INTO "UploadOperation" ("id","purpose","referenceId","ownerId","expiresAt") VALUES (${id}::uuid,${purpose},${referenceId}::uuid,${ownerId ?? null}::uuid,CURRENT_TIMESTAMP + interval '24 hours')`;
    });
    return { id };
  }
  private async locked(tx: Tx, id: string, open = true) {
    const rows = await tx.$queryRaw<Operation[]>`SELECT * FROM "UploadOperation" WHERE "id"=${id}::uuid FOR UPDATE`;
    const op = rows[0];
    if (!op || (open && op.state !== "OPEN") || ["CLEANING", "CLEANED"].includes(op.state)) throw new ConflictException("Upload operation is no longer available.");
    if (open) {
      const valid = await tx.$queryRaw<{ valid: boolean }[]>`SELECT "expiresAt">CURRENT_TIMESTAMP AS valid FROM "UploadOperation" WHERE "id"=${id}::uuid`;
      if (!valid[0]?.valid) throw new ConflictException("Upload operation has expired.");
    }
    return op;
  }
  private async allocate(operationId: string, entityType: UploadEntityType, fileName: string, mimeType: string, size: number) {
    this.storage.validateUpload(size, mimeType, entityType);
    const id = randomUUID();
    return this.prisma.$transaction(async tx => {
      const op = await this.locked(tx, operationId);
      const counts = await tx.$queryRaw<{ n: bigint }[]>`SELECT count(*) n FROM "UploadObject" WHERE "operationId"=${operationId}::uuid`;
      const n = counts[0]!.n;
      const limit = op.purpose === "SUBMISSION" ? 28 : op.purpose === "REVISION" ? 25 : 1;
      if (Number(n) >= limit || !extension[mimeType]) throw new BadRequestException("Upload file count or type is invalid.");
      const prefix = `upload-quarantine/v3/${operationId}/${id}`;
      const publicKey = `${op.purpose === "SIGNED" ? "artists" : "artist-submissions"}/${op.referenceId}/managed-v3/${id}.${extension[mimeType]}`;
      const rows = await tx.$queryRaw<ObjectRow[]>`INSERT INTO "UploadObject" ("id","operationId","entityType","mimeType","fileSizeBytes","originalFileName","incomingKey","sealedKey","publicKey") VALUES (${id}::uuid,${operationId}::uuid,${entityType},${mimeType},${size},${fileName.slice(0,255)},${prefix + "/incoming"},${prefix + "/sealed"},${publicKey}) RETURNING *`;
      return rows[0]!;
    });
  }
  async stage(operationId: string, file: Express.Multer.File, entityType: UploadEntityType) {
    const object = await this.allocate(operationId, entityType, file.originalname, file.mimetype, file.size);
    await validateSourceContent(file.buffer, file.mimetype, file.size);
    await this.seal(object, file.buffer);
    const [op] = await this.prisma.$queryRaw<Operation[]>`SELECT * FROM "UploadOperation" WHERE "id"=${operationId}::uuid`;
    return { path: object.sealedKey, publicUrl: this.privateUrl(op!.referenceId, object.id) };
  }
  private async seal(object: ObjectRow, body: Buffer) {
    const hash = digest(body);
    await this.prisma.$transaction(async tx => {
      await this.locked(tx, object.operationId);
      const [latest] = await tx.$queryRaw<ObjectRow[]>`SELECT * FROM "UploadObject" WHERE "id"=${object.id}::uuid FOR UPDATE`;
      if (!latest || (latest.sha256 && latest.sha256 !== hash)) throw new ConflictException("Upload has already been validated with different content.");
      if (latest.sha256 === hash && latest.validatedAt) return;
      await this.storage.sealManagedPrivate(object.sealedKey, body, object.mimeType, hash);
      await tx.$executeRaw`UPDATE "UploadObject" SET "sha256"=${hash},"validatedAt"=CURRENT_TIMESTAMP WHERE "id"=${object.id}::uuid`;
    }, { timeout: 30_000 });
  }
  async commit(tx: Tx, id?: string) {
    if (!id) return;
    const op = await this.locked(tx, id, false);
    if (op.state === "COMMITTED") return;
    const counts = await tx.$queryRaw<{ pending: bigint }[]>`SELECT count(*) pending FROM "UploadObject" WHERE "operationId"=${id}::uuid AND "validatedAt" IS NULL`;
    const pending = counts[0]!.pending;
    if (Number(pending)) throw new ConflictException("Upload validation is incomplete.");
    await tx.$executeRaw`UPDATE "UploadOperation" SET "state"='COMMITTED',"committedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}::uuid AND "state"='OPEN' AND "expiresAt">CURRENT_TIMESTAMP`;
    const [check] = await tx.$queryRaw<Operation[]>`SELECT * FROM "UploadOperation" WHERE "id"=${id}::uuid`;
    if (check?.state !== "COMMITTED") throw new ConflictException("Upload has expired.");
  }
  async abandon(id?: string) {
    if (!id) return;
    // Do not delete public objects. The durable collector alone owns expired
    // private keys, serialized against all sealing/commit writes on the op row.
    await this.prisma.$executeRaw`UPDATE "UploadOperation" SET "expiresAt"=CURRENT_TIMESTAMP WHERE "id"=${id}::uuid AND "state"='OPEN' AND "purpose"<>'SIGNED'`;
  }
  privateUrl(reference: string, objectId: string) { return new URL(`/api/admin/submissions/${reference}/files/${objectId}`, env.siteBaseUrl).toString(); }
  async privateFile(reference: string, objectId: string, signal?: AbortSignal) {
    if (!uuid.test(reference) || !uuid.test(objectId)) throw new NotFoundException();
    const rows = await this.prisma.$queryRaw<ObjectRow[]>`SELECT f.* FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE f.id=${objectId}::uuid AND o."referenceId"=${reference}::uuid AND o.state='COMMITTED' AND f."validatedAt" IS NOT NULL`;
    const object = rows[0]; if (!object?.sha256) throw new NotFoundException();
    const body = await this.storage.readManagedPrivate(object.sealedKey, object.fileSizeBytes, signal);
    if (digest(body) !== object.sha256) throw new PrivateFileError("PRIVATE_FILE_INTEGRITY_MISMATCH");
    return { body, mimeType: object.mimeType, storagePath: object.sealedKey };
  }
  async publication(tx: Tx, reference: string, sealedPath: string | null | undefined) {
    if (!this.enabled || !sealedPath?.startsWith("upload-quarantine/v3/")) return undefined;
    const rows = await tx.$queryRaw<ObjectRow[]>`SELECT f.* FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE f."sealedKey"=${sealedPath} AND o."referenceId"=${reference}::uuid AND o.state='COMMITTED' AND f."validatedAt" IS NOT NULL FOR UPDATE OF f`;
    const f = rows[0]; if (!f || f.mimeType === "application/pdf") throw new ConflictException("The private file cannot be published.");
    await tx.$executeRaw`UPDATE "UploadObject" SET "publicationRequested"=true WHERE id=${f.id}::uuid`;
    return { path: f.publicKey, publicUrl: this.storage.getPublicUrl(f.publicKey) };
  }
  async flushReference(reference: string, signal?: AbortSignal) {
    if (!this.enabled) return;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`SELECT f.id FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE o."referenceId"=${reference}::uuid AND o.state='COMMITTED' AND f."publicationRequested" AND f."publishedAt" IS NULL ORDER BY f.id LIMIT 28`;
    for (const row of rows) { if (signal?.aborted) throw new ServiceUnavailableException(); await this.publish(row.id, signal); }
  }
  private async publish(id: string, signal?: AbortSignal) {
    await this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<ObjectRow[]>`SELECT f.* FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE f.id=${id}::uuid AND o.state='COMMITTED' AND f."publicationRequested" AND f."publishedAt" IS NULL FOR UPDATE OF f SKIP LOCKED`;
      const f = rows[0]; if (!f) return;
      if (!f.sha256 || !f.validatedAt || f.mimeType === "application/pdf") throw new ServiceUnavailableException("Invalid publication state.");
      const body = await this.storage.readManagedPrivate(f.sealedKey, f.fileSizeBytes, signal);
      if (digest(body) !== f.sha256) throw new ServiceUnavailableException("Stored file integrity mismatch.");
      await this.storage.publishManagedImage(f.publicKey, body, f.mimeType, f.sha256, signal);
      await tx.$executeRaw`UPDATE "UploadObject" SET "publishedAt"=CURRENT_TIMESTAMP WHERE id=${id}::uuid`;
    }, { timeout: 60_000 });
  }
  async signedUpload(ownerId: string, type: UploadEntityType, fileName: string, mime: string, size: number) {
    if (!this.enabled || !["artwork","profile"].includes(type)) throw new BadRequestException();
    const operation = await this.begin("SIGNED", ownerId, ownerId);
    const f = await this.allocate(operation!.id, type, fileName, mime, size);
    const seconds = Math.min(300, env.maxSignedUploadExpirySeconds);
    const signedUrl = await this.storage.signManagedPut(f.incomingKey, mime, size, seconds);
    return { bucket: env.r2PrivatePdfBucketName, token: "", path: f.publicKey, signedUrl,
      publicUrl: this.storage.getPublicUrl(f.publicKey), expiresIn: seconds, completionRequired: true };
  }
  async prepareSigned(ownerId: string, publicPath: string | undefined) {
    if (!this.enabled || !publicPath?.includes("/managed-v3/")) return undefined;
    const rows = await this.prisma.$queryRaw<(ObjectRow & { ownerId: string; state: string })[]>`SELECT f.*,o."ownerId",o.state FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE f."publicKey"=${publicPath} AND o.purpose='SIGNED' AND o."ownerId"=${ownerId}::uuid AND (o.state='COMMITTED' OR (o.state='OPEN' AND o."expiresAt">CURRENT_TIMESTAMP))`;
    const f = rows[0]; if (!f) throw new NotFoundException();
    if (!f.validatedAt) {
      // Admission precedes the S3 body read, not just native decoding. Parallel
      // authenticated completions must not each buffer a full source object.
      if (this.finalizing) throw new ServiceUnavailableException("File validation is busy. Please retry.");
      this.finalizing = true;
      try {
        const body = await this.storage.readManagedPrivate(f.incomingKey, f.fileSizeBytes);
        if (body.length !== f.fileSizeBytes) throw new BadRequestException("Uploaded size does not match the declaration.");
        await validateSourceContent(body, f.mimeType, f.fileSizeBytes);
        await this.seal(f, body); // New sealed key never signed or writable by client.
      } finally { this.finalizing = false; }
    }
    return f;
  }
  async recover(signal?: AbortSignal) {
    if (!this.enabled) throw new BadRequestException("VPS upload recovery only.");
    const pending = await this.prisma.$queryRaw<{ id: string }[]>`SELECT f.id FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE o.state='COMMITTED' AND f."publicationRequested" AND f."publishedAt" IS NULL ORDER BY f.id LIMIT 4`;
    for (const row of pending) { if (signal?.aborted) return; try { await this.publish(row.id, signal); } catch { emit('storage.failed'); } }
    const candidates = await this.prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "UploadOperation" WHERE (state='OPEN' AND "expiresAt"<CURRENT_TIMESTAMP) OR state='CLEANING' ORDER BY "expiresAt" LIMIT 1`;
    for (const candidate of candidates) {
      if (signal?.aborted) return;
      await this.prisma.$transaction(async tx => {
        const rows = await tx.$queryRaw<Operation[]>`SELECT * FROM "UploadOperation" WHERE id=${candidate.id}::uuid AND ((state='OPEN' AND "expiresAt"<CURRENT_TIMESTAMP) OR state='CLEANING') FOR UPDATE SKIP LOCKED`;
        if (!rows.length) return;
        await tx.$executeRaw`UPDATE "UploadOperation" SET state='CLEANING' WHERE id=${candidate.id}::uuid`;
      });
      const objects = await this.prisma.$queryRaw<ObjectRow[]>`SELECT f.* FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE o.id=${candidate.id}::uuid AND o.state='CLEANING' AND f."cleanedAt" IS NULL ORDER BY f.id LIMIT 4`;
      for (const f of objects) {
        if (signal?.aborted) return;
        const prefix = `upload-quarantine/v3/${candidate.id}/${f.id}/`;
        if (f.operationId !== candidate.id || f.incomingKey !== prefix + "incoming" || f.sealedKey !== prefix + "sealed") throw new ServiceUnavailableException("Invalid cleanup ownership.");
        try {
          await this.storage.deleteManagedPrivate(f.incomingKey, signal);
          await this.storage.deleteManagedPrivate(f.sealedKey, signal);
          await this.prisma.$executeRaw`UPDATE "UploadObject" SET "cleanedAt"=CURRENT_TIMESTAMP WHERE id=${f.id}::uuid`;
        } catch { emit('storage.failed'); }
      }
      await this.prisma.$executeRaw`UPDATE "UploadOperation" o SET state='CLEANED' WHERE id=${candidate.id}::uuid AND state='CLEANING' AND NOT EXISTS(SELECT 1 FROM "UploadObject" f WHERE f."operationId"=o.id AND f."cleanedAt" IS NULL)`;
    }
    // Retained tombstones are reaped again after an hour. A PUT started before
    // URL/transaction expiry can finish late at the object provider. Repeated
    // private-key-only deletion closes that distributed-storage race without
    // ever deleting COMMITTED objects or relying on list-bucket consistency.
    const tombstones = await this.prisma.$queryRaw<ObjectRow[]>`SELECT f.* FROM "UploadObject" f JOIN "UploadOperation" o ON o.id=f."operationId" WHERE o.state='CLEANED' AND f."cleanedAt"<CURRENT_TIMESTAMP - interval '1 hour' ORDER BY f."cleanedAt" LIMIT 4`;
    for (const f of tombstones) {
      if (signal?.aborted) return;
      const prefix = `upload-quarantine/v3/${f.operationId}/${f.id}/`;
      if (f.incomingKey !== prefix + "incoming" || f.sealedKey !== prefix + "sealed") throw new ServiceUnavailableException("Invalid cleanup ownership.");
      try {
        await this.storage.deleteManagedPrivate(f.incomingKey, signal);
        await this.storage.deleteManagedPrivate(f.sealedKey, signal);
        await this.prisma.$executeRaw`UPDATE "UploadObject" SET "cleanedAt"=CURRENT_TIMESTAMP WHERE id=${f.id}::uuid`;
      } catch { emit('storage.failed'); }
    }
    return { publicationCandidates: pending.length, cleanupCandidates: candidates.length, tombstoneCandidates: tombstones.length };
  }
}
