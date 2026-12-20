-- Additive, operator-applied migration. No application startup migration/seed.
CREATE TABLE "ApplicationError" (
  "id" UUID PRIMARY KEY,
  "occurredAt" TIMESTAMPTZ(6) NOT NULL,
  "ingestedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "service" VARCHAR(16) NOT NULL CHECK ("service" IN ('api','worker')),
  "environment" VARCHAR(24) NOT NULL,
  "module" VARCHAR(24) NOT NULL,
  "eventName" VARCHAR(80) NOT NULL,
  "level" VARCHAR(8) NOT NULL CHECK ("level" IN ('WARN','ERROR')),
  "message" VARCHAR(240) NOT NULL,
  "errorCode" VARCHAR(32) NOT NULL,
  "requestId" UUID,
  "correlationId" UUID,
  "actorType" VARCHAR(8) NOT NULL CHECK ("actorType" IN ('SYSTEM','ARTIST','ADMIN')),
  "actorId" UUID,
  "entityId" UUID,
  "durationMs" INTEGER CHECK ("durationMs" BETWEEN 0 AND 86400000),
  "attempt" INTEGER CHECK ("attempt" BETWEEN 0 AND 1000),
  "release" VARCHAR(40) NOT NULL,
  "fingerprint" VARCHAR(64) NOT NULL CHECK ("fingerprint" ~ '^[a-f0-9]{64}$'),
  "metadata" JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "ApplicationError_metadata_bounded" CHECK (
    jsonb_typeof("metadata") = 'object' AND octet_length("metadata"::text) <= 2048 AND
    "metadata" - ARRAY['routeId','method','statusCode','state','droppedErrors','queueSize']::text[] = '{}'::jsonb
  )
);
CREATE INDEX "ApplicationError_occurredAt_id_idx" ON "ApplicationError" ("occurredAt" DESC,"id" DESC);
CREATE INDEX "ApplicationError_module_occurredAt_id_idx" ON "ApplicationError" ("module","occurredAt" DESC,"id" DESC);
CREATE INDEX "ApplicationError_requestId_occurredAt_idx" ON "ApplicationError" ("requestId","occurredAt" DESC);
CREATE INDEX "ApplicationError_fingerprint_occurredAt_idx" ON "ApplicationError" ("fingerprint","occurredAt" DESC);
CREATE INDEX "ApplicationError_actorId_occurredAt_idx" ON "ApplicationError" ("actorId","occurredAt" DESC);

CREATE TABLE "AuditLog" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "occurredAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorId" UUID NOT NULL,
  "action" VARCHAR(40) NOT NULL CHECK ("action" IN ('logs.list','logs.summary','logs.detail','submission.review','submission.revision_requested','opportunity.update')),
  "entityId" UUID,
  "requestId" UUID,
  "release" VARCHAR(40) NOT NULL,
  "beforeSummary" JSONB NOT NULL DEFAULT '{}',
  "afterSummary" JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "AuditLog_summary_bounded" CHECK (
    jsonb_typeof("beforeSummary") = 'object' AND jsonb_typeof("afterSummary") = 'object' AND
    octet_length("beforeSummary"::text) <= 256 AND octet_length("afterSummary"::text) <= 256 AND
    "beforeSummary" - 'status' = '{}'::jsonb AND "afterSummary" - ARRAY['status','rangeFrom','rangeTo']::text[] = '{}'::jsonb
  )
);
CREATE INDEX "AuditLog_occurredAt_id_idx" ON "AuditLog" ("occurredAt" DESC,"id" DESC);
CREATE INDEX "AuditLog_entityId_action_occurredAt_idx" ON "AuditLog" ("entityId","action","occurredAt" DESC);

CREATE FUNCTION artboard_audit_append_only() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$;
CREATE TRIGGER "AuditLog_append_only" BEFORE UPDATE OR DELETE OR TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION artboard_audit_append_only();
REVOKE UPDATE, DELETE, TRUNCATE ON "AuditLog" FROM PUBLIC;
DO $$
BEGIN
  -- Default privileges may grant broad CRUD on newly created tables.
  -- Narrow only this new audit table for the canonical, already-existing role.
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'artboard_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON "AuditLog" FROM artboard_app;
  END IF;
END;
$$;
-- Table owner/migrator must remain separate from the application role. This
-- trigger also refuses accidental writes by owners; it is not a superuser boundary.

CREATE FUNCTION public.artboard_purge_application_errors() RETURNS bigint
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH removed AS (
    DELETE FROM public."ApplicationError" WHERE "id" IN (
      SELECT "id" FROM public."ApplicationError"
      WHERE "occurredAt" < now() - interval '30 days'
      ORDER BY "occurredAt", "id" LIMIT 1000
    ) RETURNING 1
  ) SELECT count(*) FROM removed;
$$;
REVOKE ALL ON FUNCTION public.artboard_purge_application_errors() FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='artboard_app') THEN
    GRANT EXECUTE ON FUNCTION public.artboard_purge_application_errors() TO artboard_app;
  END IF;
END $$;
