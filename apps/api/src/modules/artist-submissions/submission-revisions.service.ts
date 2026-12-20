import { UploadLifecycleService } from "../../storage/upload-lifecycle.service";
import { BadRequestException, ConflictException, GoneException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { audit } from '../../observability/database';
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { R2StorageService } from "../../storage/r2-storage.service";
import { ResendMailService } from "../../mail/resend-mail.service";
import { env } from "../../config/env";
import { ArtistSubmissionsService } from "./artist-submissions.service";
import { RequestSubmissionRevisionDto, ResubmitArtistSubmissionDto } from "./artist-submissions.dto";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const invalidLink = () => new GoneException("Link za ispravku je istekao ili je već iskorišćen. Obrati se ArtBoard timu za novi link.");

@Injectable()
export class SubmissionRevisionsService {
  constructor(private readonly prisma: PrismaService, private readonly submissions: ArtistSubmissionsService, private readonly uploads: UploadLifecycleService,
    private readonly storage: R2StorageService, private readonly mail: ResendMailService) {}

  async request(id: string, dto: RequestSubmissionRevisionDto) {
    const message = dto.message.trim(), artworkIds = [...new Set(dto.artworkIds)];
    if (message.length < 10 || message.length > 3000) throw new BadRequestException("Napiši jasno obrazloženje izmjena (10–3000 znakova).");
    const token = randomBytes(32).toString("hex"), now = new Date();
    const state = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`submission-review:${id}`},0))`;
      const submission = await tx.artistSubmission.findUnique({ where: { id }, include: { artworks: true } });
      if (!submission) throw new NotFoundException("Prijava nije pronađena.");
      if (submission.approvedArtistId || submission.status === "APPROVED") throw new ConflictException("Objavljen profil se uređuje kroz nalog umjetnika.");
      if (artworkIds.some(artworkId => !submission.artworks.some(work => work.id === artworkId))) throw new BadRequestException("Izabrani rad ne pripada ovoj prijavi.");
      const previous = await tx.artistSubmissionRevisionRequest.findFirst({ where: { submissionId: id, supersededAt: null, completedAt: null }, orderBy: { createdAt: "desc" } });
      if (previous?.notifiedAt && previous.expiresAt > now && previous.recipientEmail === submission.email && now.getTime() - previous.createdAt.getTime() < 60000 && previous.message === message && [...previous.artworkIds].sort().join() === [...artworkIds].sort().join()) {
        return { submission, request: previous, duplicate: true };
      }
      await tx.artistSubmissionRevisionRequest.updateMany({ where: { submissionId: id, supersededAt: null, completedAt: null }, data: { supersededAt: now } });
      const request = await tx.artistSubmissionRevisionRequest.create({ data: { submissionId: id, tokenHash: hash(token), recipientEmail: submission.email, message, artworkIds, expiresAt: new Date(now.getTime() + 7 * 86400000) } });
      await tx.artistSubmission.update({ where: { id }, data: { status: "PENDING" } });
      await audit(tx, 'submission.revision_requested', id, submission.status, 'PENDING');
      return { submission, request, duplicate: false };
    });
    let emailSent = state.duplicate;
    if (!state.duplicate) {
      const url = new URL("/prijava/ispravka", env.siteBaseUrl);
      // Fragments are not sent in HTTP requests, server access logs or Referer.
      url.hash = token;
      try {
        await this.mail.sendArtistSubmissionRevision({ email: state.submission.email, name: state.submission.fullName, message, url: url.toString(),
          requestId: state.request.id, expiresAt: state.request.expiresAt,
          works: state.submission.artworks.filter(work => artworkIds.includes(work.id)).map(work => ({ name: work.originalFileName, number: work.orderIndex + 1 })) });
        await this.prisma.artistSubmissionRevisionRequest.update({ where: { id: state.request.id }, data: { notifiedAt: new Date() } });
        emailSent = true;
      } catch {
        // Preserve the request and report delivery failure. A deliberate retry
        // creates a fresh link and revokes the old one; never expose the token.
      }
    }
    return { submission: await this.submissions.getSubmissionById(id), emailSent,
      message: emailSent ? "Zahtjev za izmjene je poslat umjetniku." : "Zahtjev je sačuvan, ali mail nije poslat. Pokušaj ponovo." };
  }

  private async resolve(token: string, client: Prisma.TransactionClient | PrismaService = this.prisma) {
    if (!/^[a-f0-9]{64}$/.test(token)) throw invalidLink();
    const request = await client.artistSubmissionRevisionRequest.findUnique({ where: { tokenHash: hash(token) }, include: { submission: { include: { artworks: { orderBy: { orderIndex: "asc" } } } } } });
    if (!request || request.completedAt || request.supersededAt || request.expiresAt <= new Date() || request.recipientEmail !== request.submission.email || request.submission.status !== "PENDING" || request.submission.approvedArtistId) throw invalidLink();
    return request;
  }

  async context(token: string) {
    const request = await this.resolve(token);
    return { name: request.submission.fullName, message: request.message, expiresAt: request.expiresAt,
      artworks: request.submission.artworks.map(work => ({ id: work.id, imageUrl: work.imageUrl, originalFileName: work.originalFileName, orderIndex: work.orderIndex, flagged: request.artworkIds.includes(work.id) })) };
  }

  async readFile(token: string, artworkId: string, signal?: AbortSignal) {
    const request = await this.resolve(token);
    const work = request.submission.artworks.find(a => a.id === artworkId);
    if (!work?.storagePath?.startsWith("upload-quarantine/v3/")) throw new NotFoundException();
    const objectId = work.storagePath.split("/")[3];
    return this.uploads.privateFile(request.submissionId, objectId!, signal);
  }

  async assertLink(token: string) { await this.resolve(token); }

  async resubmit(dto: ResubmitArtistSubmissionDto, files: Express.Multer.File[] = []) {
    const request = await this.resolve(dto.token), removeIds = [...new Set(dto.removeArtworkIds)];
    const check = (current: typeof request) => {
      if (removeIds.some(id => !current.submission.artworks.some(work => work.id === id))) throw new BadRequestException("Izabrani rad ne pripada ovoj prijavi.");
      if (current.artworkIds.some(id => current.submission.artworks.some(work => work.id === id) && !removeIds.includes(id))) throw new BadRequestException("Ukloni označene radove ili ih zamijeni novim fajlovima.");
      const count = current.submission.artworks.length - removeIds.length + files.length;
      if (count < 6 || count > 25) throw new BadRequestException("Prijava treba da sadrži od 6 do 25 radova. Po potrebi dodaj zamjenu za uklonjeni rad.");
    };
    check(request);
    const uploaded: Array<{ path: string; publicUrl: string }> = [];
    let committed = false;
    const operation = files.length ? await this.uploads.begin("REVISION", request.submissionId) : undefined;
    try {
      const added = await this.submissions.uploadReplacementArtworks(request.submissionId, files, uploaded, operation?.id);
      await this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`submission-review:${request.submissionId}`},0))`;
        const current = await this.resolve(dto.token, tx); check(current);
        await tx.artistSubmissionArtwork.deleteMany({ where: { submissionId: request.submissionId, id: { in: removeIds } } });
        const remaining = current.submission.artworks.filter(work => !removeIds.includes(work.id));
        for (const [orderIndex, work] of remaining.entries()) await tx.artistSubmissionArtwork.update({ where: { id: work.id }, data: { orderIndex } });
        if (added.length) await tx.artistSubmissionArtwork.createMany({ data: added.map((file, index) => ({ submissionId: request.submissionId, imageUrl: file.publicUrl, storagePath: file.path,
          originalFileName: file.originalFileName, mimeType: file.mimeType, fileSizeBytes: file.fileSizeBytes, orderIndex: remaining.length + index })) });
        await tx.artistSubmissionRevisionRequest.update({ where: { id: current.id }, data: { completedAt: new Date(), reply: dto.reply?.trim() || null } });
        await tx.artistSubmission.update({ where: { id: request.submissionId }, data: { status: "PENDING" } });
        await this.uploads.commit(tx, operation?.id);
      });
      committed = true;
      const removed = request.submission.artworks.filter(work => removeIds.includes(work.id));
      await Promise.allSettled(removed.map(work => this.storage.deleteFile(work.storagePath)));
      try {
        await this.mail.sendArtistSubmissionNotification({ submissionId: request.submissionId, fullName: request.submission.fullName, email: request.submission.email,
          biography: request.submission.biography, disciplines: [], portfolioLinks: [], socialLinks: [], artworkUrls: [], submittedAt: new Date() });
      } catch { /* A mail failure must not undo a completed correction. */ }
      return { success: true, message: "Izmjene su poslate. ArtBoard tim će ponovo pregledati tvoju prijavu." };
    } finally {
      if (!committed) await this.uploads.abandon(operation?.id).catch(() => {});
      if (!committed) await Promise.allSettled(uploaded.map(file => this.storage.deleteFile(file.path)));
    }
  }
}
