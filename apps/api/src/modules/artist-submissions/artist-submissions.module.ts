import { Module } from "@nestjs/common";

import { MailModule } from "../../mail/mail.module";
import { AuthModule } from "../auth/auth.module";
import { ArtistSubmissionsController } from "./artist-submissions.controller";
import { ArtistSubmissionsService } from "./artist-submissions.service";
import { SubmissionRevisionsService } from "./submission-revisions.service";
import { SubmissionRevisionGuard } from "./submission-revision.guard";

@Module({
  imports: [MailModule, AuthModule],
  controllers: [ArtistSubmissionsController],
  providers: [ArtistSubmissionsService, SubmissionRevisionsService, SubmissionRevisionGuard],
})
export class ArtistSubmissionsModule {}
