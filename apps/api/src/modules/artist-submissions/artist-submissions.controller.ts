import type { Response } from "express";
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  Header,
  Res,
  ServiceUnavailableException,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "../../common/uploads/multipart";
import { memoryStorage } from "multer";

import { env } from "../../config/env";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import {
  CreateArtistSubmissionDto,
  ListArtistSubmissionsQueryDto,
  UpdateArtistSubmissionDto,
  RequestSubmissionRevisionDto,
  SubmissionRevisionTokenDto,
  ResubmitArtistSubmissionDto,
} from "./artist-submissions.dto";
import { ArtistSubmissionsService } from "./artist-submissions.service";
import { SubmissionRevisionsService } from "./submission-revisions.service";
import { SubmissionRevisionGuard } from "./submission-revision.guard";

interface ArtistSubmissionFiles {
  portfolioPdf?: Express.Multer.File[];
  profilePhoto?: Express.Multer.File[];
  coverPhoto?: Express.Multer.File[];
  featuredWorks?: Express.Multer.File[];
}

@Controller("artist-submissions")
export class ArtistSubmissionsController {
  constructor(private readonly artistSubmissionsService: ArtistSubmissionsService, private readonly revisions: SubmissionRevisionsService) {}

  @Post("uploads/recover")
  @UseGuards(AdminAuthGuard)
  @Header("Cache-Control", "no-store")
  recoverUploads() { return this.artistSubmissionsService.recoverUploads(); }

  @UseGuards(AdminAuthGuard)
  @Post(":id/request-revision")
  requestRevision(@Param("id", new ParseUUIDPipe({ version: "4" })) id: string, @Body() dto: RequestSubmissionRevisionDto) {
    return this.revisions.request(id, dto);
  }

  @Post("revisions/context")
  @UseGuards(SubmissionRevisionGuard)
  @Header("Cache-Control", "no-store")
  revisionContext(@Body() dto: SubmissionRevisionTokenDto) {
    return this.revisions.context(dto.token);
  }

  @Post("revisions/files/:artworkId")
  @UseGuards(SubmissionRevisionGuard)
  async revisionFile(@Param("artworkId", new ParseUUIDPipe()) artworkId: string, @Body() dto: SubmissionRevisionTokenDto, @Res() response: Response) {
    return boundedPrivateFile(response, () => this.revisions.readFile(dto.token, artworkId));
  }

  @Get(":id/files/:fileId")
  @UseGuards(AdminAuthGuard)
  async submissionFile(@Param("id", new ParseUUIDPipe()) id: string, @Param("fileId") fileId: string, @Res() response: Response) {
    return boundedPrivateFile(response, () => this.artistSubmissionsService.readSubmissionFile(id, fileId));
  }

  @Post("revisions/resubmit")
  @UseGuards(SubmissionRevisionGuard)
  @Header("Cache-Control", "no-store")
  @UseInterceptors(FileFieldsInterceptor([{ name: "featuredWorks", maxCount: 25 }], { storage: memoryStorage(), limits: { fileSize: env.maxUploadFileSizeBytes, files: 25 } }))
  resubmitRevision(@Body() dto: ResubmitArtistSubmissionDto, @UploadedFiles() files: ArtistSubmissionFiles) {
    return this.revisions.resubmit(dto, files.featuredWorks ?? []);
  }

  @UseGuards(AdminAuthGuard)
  @Get()
  @Header("Cache-Control", "private, no-store")
  listSubmissions(@Query() query: ListArtistSubmissionsQueryDto) {
    return this.artistSubmissionsService.listSubmissions(query);
  }

  @UseGuards(AdminAuthGuard)
  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  getSubmissionById(@Param("id", new ParseUUIDPipe({ version: "4" })) id: string) {
    return this.artistSubmissionsService.getSubmissionById(id);
  }

  @Post()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: "portfolioPdf", maxCount: 1 },
        { name: "profilePhoto", maxCount: 1 },
        { name: "coverPhoto", maxCount: 1 },
        { name: "featuredWorks", maxCount: 25 },
      ],
      {
        storage: memoryStorage(),
        limits: {
          fileSize: env.maxUploadFileSizeBytes,
        },
      },
    ),
  )
  createSubmission(
    @UploadedFiles() files: ArtistSubmissionFiles,
    @Body() dto: CreateArtistSubmissionDto,
  ) {
    return this.artistSubmissionsService.createSubmission(dto, files);
  }

  @UseGuards(AdminAuthGuard)
  @Patch(":id")
  updateSubmission(
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Body() dto: UpdateArtistSubmissionDto,
  ) {
    return this.artistSubmissionsService.updateSubmission(id, dto);
  }
}

function sendPrivateFile(response: Response, file: { body: Buffer; mimeType: string }) {
  response.setHeader("Content-Type", file.mimeType);
  response.setHeader("Content-Length", String(file.body.length));
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
  response.setHeader("Referrer-Policy", "no-referrer");
  if (file.mimeType === "application/pdf") response.setHeader("Content-Disposition", 'attachment; filename="portfolio.pdf"');
  return response.send(file.body);
}

// Keep private downloads bounded through response completion. A disconnect while
// R2 is still reading does not immediately admit another expensive request.
let privateReads = 0;
async function boundedPrivateFile(response: Response, load: () => Promise<{ body: Buffer; mimeType: string }>) {
  if (privateReads >= 2) { response.setHeader("Retry-After", "2"); throw new ServiceUnavailableException("File delivery is busy. Please retry."); }
  privateReads++; let released = false, loaded = false, closed = false;
  const release = () => { if (!released) { released = true; privateReads--; } };
  response.once("finish", release);
  response.once("close", () => { closed = true; if (loaded) release(); });
  try { const file = await load(); loaded = true; if (closed) { release(); return response; } return sendPrivateFile(response, file); }
  catch (error) { release(); throw error; }
}
