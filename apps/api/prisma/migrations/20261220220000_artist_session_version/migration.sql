-- Additive: existing sessions are version zero until a password change/reset.
ALTER TABLE "ArtistAccount" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ArtistAccount" ADD CONSTRAINT "ArtistAccount_sessionVersion_nonnegative" CHECK ("sessionVersion">=0);
