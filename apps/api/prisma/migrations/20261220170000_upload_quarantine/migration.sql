CREATE TABLE "UploadOperation" (
 "id" uuid PRIMARY KEY, "purpose" text NOT NULL CHECK ("purpose" IN ('SUBMISSION','REVISION','SIGNED')),
 "referenceId" uuid NOT NULL, "ownerId" uuid, "state" text NOT NULL DEFAULT 'OPEN' CHECK ("state" IN ('OPEN','COMMITTED','CLEANING','CLEANED')),
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expiresAt" timestamp(3) NOT NULL, "committedAt" timestamp(3)
);
CREATE INDEX "UploadOperation_state_expiresAt_idx" ON "UploadOperation"("state","expiresAt");
CREATE TABLE "UploadObject" (
 "id" uuid PRIMARY KEY, "operationId" uuid NOT NULL REFERENCES "UploadOperation"("id") ON DELETE RESTRICT,
 "entityType" text NOT NULL, "mimeType" text NOT NULL, "fileSizeBytes" integer NOT NULL CHECK ("fileSizeBytes">0), "originalFileName" text NOT NULL,
 "incomingKey" text NOT NULL UNIQUE, "sealedKey" text NOT NULL UNIQUE, "publicKey" text NOT NULL UNIQUE,
 "sha256" text CHECK ("sha256" IS NULL OR "sha256" ~ '^[0-9a-f]{64}$'), "validatedAt" timestamp(3),
 "publicationRequested" boolean NOT NULL DEFAULT false, "publishedAt" timestamp(3), "cleanedAt" timestamp(3)
);
CREATE INDEX "UploadObject_operationId_idx" ON "UploadObject"("operationId");
CREATE INDEX "UploadObject_publicationRequested_publishedAt_idx" ON "UploadObject"("publicationRequested","publishedAt");

ALTER TABLE "UploadObject" ADD CONSTRAINT "UploadObject_bound_keys" CHECK (
 "incomingKey"='upload-quarantine/v3/'||"operationId"::text||'/'||id::text||'/incoming'
 AND "sealedKey"='upload-quarantine/v3/'||"operationId"::text||'/'||id::text||'/sealed'
 AND (("sha256" IS NULL)=("validatedAt" IS NULL))
);
CREATE FUNCTION artboard_upload_integrity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE opstate text;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Upload journal tombstones must be retained'; END IF;
 IF TG_TABLE_NAME='UploadOperation' THEN
  IF TG_OP='UPDATE' THEN
   IF (NEW.id,NEW.purpose,NEW."referenceId",NEW."ownerId",NEW."createdAt") IS DISTINCT FROM (OLD.id,OLD.purpose,OLD."referenceId",OLD."ownerId",OLD."createdAt") THEN RAISE EXCEPTION 'Immutable upload identity'; END IF;
   IF OLD.state='COMMITTED' AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Committed upload operation is immutable'; END IF;
   IF OLD.state='CLEANED' AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Cleaned upload operation is immutable'; END IF;
   IF NOT (NEW.state=OLD.state OR (OLD.state='OPEN' AND NEW.state IN ('COMMITTED','CLEANING')) OR (OLD.state='CLEANING' AND NEW.state='CLEANED')) THEN RAISE EXCEPTION 'Invalid upload transition'; END IF;
   IF NEW.state='COMMITTED' AND OLD.state<>'COMMITTED' AND (NEW."expiresAt"<=CURRENT_TIMESTAMP OR NOT EXISTS(SELECT 1 FROM "UploadObject" WHERE "operationId"=NEW.id) OR EXISTS(SELECT 1 FROM "UploadObject" WHERE "operationId"=NEW.id AND "validatedAt" IS NULL)) THEN RAISE EXCEPTION 'Incomplete or expired upload'; END IF;
   IF NEW.state='CLEANING' AND OLD.state='OPEN' AND NEW."expiresAt">CURRENT_TIMESTAMP THEN RAISE EXCEPTION 'Active upload cannot be collected'; END IF;
  END IF;
 ELSE
  SELECT state INTO opstate FROM "UploadOperation" WHERE id=NEW."operationId";
  IF TG_OP='UPDATE' THEN
   IF (NEW.id,NEW."operationId",NEW."entityType",NEW."mimeType",NEW."fileSizeBytes",NEW."originalFileName",NEW."incomingKey",NEW."sealedKey",NEW."publicKey") IS DISTINCT FROM (OLD.id,OLD."operationId",OLD."entityType",OLD."mimeType",OLD."fileSizeBytes",OLD."originalFileName",OLD."incomingKey",OLD."sealedKey",OLD."publicKey") THEN RAISE EXCEPTION 'Immutable upload object identity'; END IF;
   IF OLD."sha256" IS NOT NULL AND (NEW."sha256",NEW."validatedAt") IS DISTINCT FROM (OLD."sha256",OLD."validatedAt") THEN RAISE EXCEPTION 'Immutable validated upload'; END IF;
   IF OLD."publishedAt" IS NOT NULL AND NEW."publishedAt" IS DISTINCT FROM OLD."publishedAt" THEN RAISE EXCEPTION 'Immutable publication acknowledgement'; END IF;
   IF OLD."publicationRequested" AND NOT NEW."publicationRequested" THEN RAISE EXCEPTION 'Publication intent cannot be revoked'; END IF;
  END IF;
  IF (TG_OP='INSERT' OR (TG_OP='UPDATE' AND OLD."sha256" IS NULL AND NEW."sha256" IS NOT NULL)) AND opstate<>'OPEN' THEN RAISE EXCEPTION 'Upload is not open'; END IF;
  IF NEW."publicationRequested" AND (opstate<>'COMMITTED' OR NEW."validatedAt" IS NULL OR NEW."mimeType"='application/pdf') THEN RAISE EXCEPTION 'File is not eligible for public delivery'; END IF;
  IF NEW."publishedAt" IS NOT NULL AND NOT NEW."publicationRequested" THEN RAISE EXCEPTION 'No publication intent'; END IF;
  IF NEW."cleanedAt" IS NOT NULL AND opstate NOT IN ('CLEANING','CLEANED') THEN RAISE EXCEPTION 'Active object cannot be collected'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER "UploadOperation_integrity" BEFORE UPDATE OR DELETE ON "UploadOperation" FOR EACH ROW EXECUTE FUNCTION artboard_upload_integrity();
CREATE TRIGGER "UploadObject_integrity" BEFORE INSERT OR UPDATE OR DELETE ON "UploadObject" FOR EACH ROW EXECUTE FUNCTION artboard_upload_integrity();
