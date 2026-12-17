CREATE TABLE "ArtistSubmissionRevisionRequest" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "submissionId" UUID NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "recipientEmail" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "artworkIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "notifiedAt" TIMESTAMPTZ(3),
  "completedAt" TIMESTAMPTZ(3),
  "supersededAt" TIMESTAMPTZ(3),
  "reply" TEXT,
  CONSTRAINT "ArtistSubmissionRevisionRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ArtistSubmissionRevisionRequest_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "ArtistSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ArtistSubmissionRevisionRequest_tokenHash_key" ON "ArtistSubmissionRevisionRequest"("tokenHash");
CREATE INDEX "ArtistSubmissionRevisionRequest_submissionId_createdAt_idx" ON "ArtistSubmissionRevisionRequest"("submissionId", "createdAt");
