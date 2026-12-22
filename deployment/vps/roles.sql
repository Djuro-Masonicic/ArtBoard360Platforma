-- REVIEWED PROPOSAL ONLY. DBA in database artboard, maintenance active.
-- No passwords: provision SCRAM secrets through a protected DBA channel separately.
-- Strict allowlist; any drift requires a reviewed manifest, not an auto-bypass.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $roles$
DECLARE obj record; col record;
 tables text[] := ARRAY['UploadOperation','UploadObject','AnalyticsEvent','AnalyticsDaily','ApplicationError','AuditLog','AdminUser','Artist','ArtistAccount','PromotionDraft','PromotionGeneration','PromotionGeneratedFile','PromotionCreditLedger','QrCardDraft','QrCardExport','ArtistDeletionRequest','ArtistPasswordResetToken','ArtistSubscription','ArtistAccountSetupToken','Discipline','ArtistDiscipline','Artwork','SocialLink','Testimonial','FaqQuestion','Opportunity','PortfolioProject','PortfolioArtwork','PortfolioVersion','PortfolioPayment','PortfolioPurchase','AllSecureLog','PortfolioPaymentEvent','PortfolioDeliveryGrant','PortfolioQuotaPeriod','PortfolioExportUsage','ArtistSubmission','ArtistSubmissionRevisionRequest','ArtistSubmissionDiscipline','ArtistSubmissionPortfolioLink','ArtistSubmissionSocialLink','ArtistSubmissionArtwork','ArtistCollection','PortfolioCollection','SubscriptionInvoice','SubscriptionPaymentAttempt','SubscriptionCardRemoval','_prisma_migrations'];
 enums text[] := ARRAY['AdminRole','ArtistSubmissionStatus','SubscriptionPlan','SubscriptionStatus','PortfolioProjectSource','PortfolioProjectStatus','PortfolioTemplate','PortfolioLanguage','PortfolioPageFormat','PortfolioFontStyle','PortfolioArtworkAvailability','PortfolioPaymentStatus','OpportunityType','OpportunityApplicationMethod','OpportunityOrganizerType','OpportunitySubmissionStatus','SocialPlatform','TestimonialAccentColor','OpportunityWorkMode','OpportunityCompensationKind']::text[];
 functions text[] := ARRAY['artboard_upload_integrity','artboard_audit_append_only','artboard_purge_application_errors','artboard_retain_analytics','promotion_immutable','keepPortfolioPurchaseContentImmutable'];
BEGIN
 IF current_database()<>'artboard' THEN RAISE EXCEPTION 'Wrong database'; END IF;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname IN ('artboard_owner','artboard_migrator','artboard_bootstrap')) THEN RAISE EXCEPTION 'Review pre-existing tool roles'; END IF;
 IF EXISTS(SELECT FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member WHERE r.rolname='artboard_app') THEN RAISE EXCEPTION 'Runtime membership requires review'; END IF;
 IF EXISTS(SELECT FROM pg_namespace WHERE nspname NOT IN ('public','information_schema') AND nspname NOT LIKE 'pg_%') THEN RAISE EXCEPTION 'Unexpected schema'; END IF;
 FOR obj IN SELECT c.relname,c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','S','v','m','f') LOOP
   IF NOT (obj.relname=ANY(tables)) OR obj.relkind NOT IN ('r','p') THEN RAISE EXCEPTION 'Unexpected application object'; END IF;
 END LOOP;
 IF EXISTS(SELECT FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typtype IN ('e','d') AND NOT(t.typname=ANY(enums))) THEN RAISE EXCEPTION 'Unexpected enum/domain'; END IF;
 IF EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (NOT(p.proname=ANY(functions)) OR p.pronargs<>0) AND NOT EXISTS(SELECT FROM pg_depend dep WHERE dep.classid='pg_proc'::regclass AND dep.objid=p.oid AND dep.deptype='e')) THEN RAISE EXCEPTION 'Unexpected function'; END IF;
 IF EXISTS(SELECT FROM pg_extension e JOIN pg_roles r ON r.oid=e.extowner WHERE e.extname NOT IN ('pgcrypto','plpgsql') OR r.rolname='artboard_app') THEN RAISE EXCEPTION 'Extension inventory/ownership requires DBA remediation'; END IF;
 CREATE ROLE artboard_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
 CREATE ROLE artboard_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
 CREATE ROLE artboard_bootstrap LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 2;
 ALTER ROLE artboard_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
 ALTER DATABASE artboard OWNER TO artboard_owner;
 ALTER SCHEMA public OWNER TO artboard_owner;
 REVOKE ALL ON DATABASE artboard FROM PUBLIC;
 REVOKE CREATE,TEMPORARY ON DATABASE artboard FROM artboard_app,artboard_bootstrap,artboard_migrator;
 GRANT CONNECT ON DATABASE artboard TO artboard_app,artboard_migrator,artboard_bootstrap;
 REVOKE ALL ON SCHEMA public FROM PUBLIC,artboard_app,artboard_bootstrap;
 GRANT USAGE ON SCHEMA public TO artboard_app,artboard_bootstrap,artboard_migrator;
 GRANT CREATE ON SCHEMA public TO artboard_migrator;
 FOR obj IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') LOOP
   EXECUTE format('ALTER TABLE public.%I OWNER TO artboard_migrator',obj.relname);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,artboard_app,artboard_bootstrap',obj.relname);
   FOR col IN SELECT attname FROM pg_attribute WHERE attrelid=format('public.%I',obj.relname)::regclass AND attnum>0 AND NOT attisdropped LOOP
     EXECUTE format('REVOKE ALL (%I) ON public.%I FROM PUBLIC,artboard_app,artboard_bootstrap',col.attname,obj.relname);
   END LOOP;
   IF obj.relname NOT IN ('_prisma_migrations','AuditLog','ApplicationError','AnalyticsEvent','AnalyticsDaily') THEN
     EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO artboard_app',obj.relname);
   ELSIF obj.relname IN ('AuditLog','ApplicationError','AnalyticsEvent') THEN
     EXECUTE format('GRANT SELECT,INSERT ON public.%I TO artboard_app',obj.relname);
   ELSIF obj.relname='AnalyticsDaily' THEN EXECUTE format('GRANT SELECT ON public.%I TO artboard_app',obj.relname);
   END IF;
 END LOOP;
 FOR obj IN SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typtype='e' LOOP
   EXECUTE format('ALTER TYPE public.%I OWNER TO artboard_migrator',obj.typname);
 END LOOP;
 FOR obj IN SELECT p.oid::regprocedure AS signature,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND NOT EXISTS(SELECT FROM pg_depend dep WHERE dep.classid='pg_proc'::regclass AND dep.objid=p.oid AND dep.deptype='e') LOOP
   EXECUTE format('ALTER FUNCTION %s OWNER TO artboard_migrator',obj.signature);
   EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,artboard_app,artboard_bootstrap',obj.signature);
   IF obj.proname IN ('artboard_purge_application_errors','artboard_retain_analytics') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO artboard_app',obj.signature); END IF;
 END LOOP;
 GRANT SELECT,INSERT ON public."AdminUser" TO artboard_bootstrap;
 GRANT SELECT(id,email) ON public."ArtistAccount" TO artboard_bootstrap;
 -- No serial/identity sequences in the reviewed Prisma schema; abort above if found.
 -- Default privileges are deny-by-default; rerun grants.sql after migrations.
 ALTER DEFAULT PRIVILEGES FOR ROLE artboard_migrator IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC,artboard_app,artboard_bootstrap;
 ALTER DEFAULT PRIVILEGES FOR ROLE artboard_migrator IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC,artboard_app,artboard_bootstrap;
 ALTER DEFAULT PRIVILEGES FOR ROLE artboard_migrator IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
END $roles$;
COMMIT;
