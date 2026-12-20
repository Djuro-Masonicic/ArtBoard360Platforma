-- Independent optional analytics. No business tables, snapshots or quotas change.
CREATE TABLE public."AnalyticsEvent" (
 id UUID PRIMARY KEY,
 "occurredAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
 kind VARCHAR(8) NOT NULL CHECK (kind IN ('activity','page','guest')),
 "actorId" UUID,
 "visitorId" UUID,
 "sessionId" UUID,
 page VARCHAR(24),
 "operationId" UUID,
 outcome VARCHAR(12),
 UNIQUE(kind,"operationId",outcome),
 CHECK ((kind='activity' AND "actorId" IS NOT NULL AND "visitorId" IS NULL AND "sessionId" IS NULL AND page IS NULL)
 OR (kind='page' AND "actorId" IS NULL AND "visitorId" IS NOT NULL AND "sessionId" IS NOT NULL
 AND page IS NOT NULL AND page IN ('home','artists','artist','gallery','artwork','portfolio','generator','qr','pricing','contact','other-public'))
 OR (kind='guest' AND "operationId" IS NOT NULL AND outcome IS NOT NULL AND outcome IN ('attempted','completed','failed','cancelled') AND "actorId" IS NULL AND "visitorId" IS NULL AND "sessionId" IS NULL AND page IS NULL)),
 CHECK(kind='guest' OR ("operationId" IS NULL AND outcome IS NULL))
);
CREATE INDEX "AnalyticsEvent_kind_time_actor" ON public."AnalyticsEvent" (kind,"occurredAt","actorId");
CREATE INDEX "AnalyticsEvent_actor_time" ON public."AnalyticsEvent" ("actorId","occurredAt") WHERE "actorId" IS NOT NULL;
CREATE TABLE public."AnalyticsDaily" (
 day DATE NOT NULL,
 kind VARCHAR(8) NOT NULL CHECK (kind IN ('activity','page','guest')),
 page VARCHAR(24) NOT NULL,
 total BIGINT NOT NULL CHECK(total>=0),
 PRIMARY KEY(day,kind,page)
);
-- Roll up only the exact deleted batch, transactionally; repeated runs cannot
-- double count. These are event counts, NOT sums of DAU or unique visitors.
CREATE FUNCTION public.artboard_retain_analytics() RETURNS bigint LANGUAGE sql
 SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH locked AS (SELECT pg_try_advisory_xact_lock(721604321) AS ok), removed AS (
  DELETE FROM public."AnalyticsEvent" WHERE id IN (
   SELECT id FROM public."AnalyticsEvent",locked WHERE locked.ok
   AND "occurredAt"<now()-interval '90 days' ORDER BY "occurredAt",id LIMIT 1000
  ) RETURNING *
 ), grouped AS (
  SELECT ("occurredAt" AT TIME ZONE 'Europe/Podgorica')::date AS day,kind,coalesce(page,outcome,'authenticated') AS page,count(*) AS total
  FROM removed GROUP BY 1,2,3
 ), stored AS (
  INSERT INTO public."AnalyticsDaily" SELECT * FROM grouped WHERE day >= (now() AT TIME ZONE 'Europe/Podgorica')::date-400
  ON CONFLICT(day,kind,page) DO UPDATE SET total="AnalyticsDaily".total+EXCLUDED.total RETURNING 1
 ), expired AS (
  DELETE FROM public."AnalyticsDaily" WHERE (day,kind,page) IN (
   SELECT day,kind,page FROM public."AnalyticsDaily" WHERE day<(now() AT TIME ZONE 'Europe/Podgorica')::date-400
   ORDER BY day,kind,page LIMIT 1000
  ) RETURNING 1
 ) SELECT count(*) FROM removed;
$$;
REVOKE ALL ON FUNCTION public.artboard_retain_analytics() FROM PUBLIC;
REVOKE ALL ON public."AnalyticsEvent",public."AnalyticsDaily" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='artboard_app') THEN
  REVOKE ALL ON public."AnalyticsEvent",public."AnalyticsDaily" FROM artboard_app;
  GRANT SELECT,INSERT ON public."AnalyticsEvent" TO artboard_app;
  GRANT SELECT ON public."AnalyticsDaily" TO artboard_app;
  GRANT EXECUTE ON FUNCTION public.artboard_retain_analytics() TO artboard_app;
 END IF;
END $$;
ALTER TABLE public."AuditLog" DROP CONSTRAINT "AuditLog_action_check";
ALTER TABLE public."AuditLog" ADD CONSTRAINT "AuditLog_action_check" CHECK(action IN
 ('logs.list','logs.summary','logs.detail','submission.review','submission.revision_requested','opportunity.update','analytics.users','analytics.features','analytics.visitors'));
