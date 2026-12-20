-- DBA or artboard_migrator only, after every migration. Maintenance active.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $grant$
DECLARE item record; col record;
BEGIN
 IF current_database()<>'artboard' OR current_user NOT IN ('postgres','artboard_migrator') THEN RAISE EXCEPTION 'Wrong grant executor/target'; END IF;
 IF EXISTS(SELECT FROM pg_tables WHERE schemaname='public' AND NOT(tablename=ANY(ARRAY['UploadOperation','UploadObject','AnalyticsEvent','AnalyticsDaily','ApplicationError','AuditLog','AdminUser','Artist','ArtistAccount','PromotionDraft','PromotionGeneration','PromotionGeneratedFile','PromotionCreditLedger','QrCardDraft','QrCardExport','ArtistDeletionRequest','ArtistPasswordResetToken','ArtistSubscription','ArtistAccountSetupToken','Discipline','ArtistDiscipline','Artwork','SocialLink','Testimonial','FaqQuestion','Opportunity','PortfolioProject','PortfolioArtwork','PortfolioVersion','PortfolioPayment','PortfolioPurchase','AllSecureLog','PortfolioPaymentEvent','PortfolioDeliveryGrant','PortfolioQuotaPeriod','PortfolioExportUsage','ArtistSubmission','ArtistSubmissionRevisionRequest','ArtistSubmissionDiscipline','ArtistSubmissionPortfolioLink','ArtistSubmissionSocialLink','ArtistSubmissionArtwork','ArtistCollection','PortfolioCollection','SubscriptionInvoice','SubscriptionPaymentAttempt','SubscriptionCardRemoval','_prisma_migrations']))) THEN RAISE EXCEPTION 'Unexpected table in grants inventory'; END IF;
 IF EXISTS(SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('S','v','m','f')) THEN RAISE EXCEPTION 'Unexpected sequence/view inventory'; END IF;
 IF EXISTS(SELECT FROM pg_tables WHERE schemaname='public' AND tableowner<>'artboard_migrator') THEN RAISE EXCEPTION 'Unexpected application table owner'; END IF;
 IF EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND NOT EXISTS(SELECT FROM pg_depend dep WHERE dep.classid='pg_proc'::regclass AND dep.objid=p.oid AND dep.deptype='e') AND (p.pronargs<>0 OR p.proname NOT IN ('artboard_upload_integrity','artboard_audit_append_only','artboard_purge_application_errors','artboard_retain_analytics','promotion_immutable','keepPortfolioPurchaseContentImmutable'))) THEN RAISE EXCEPTION 'Unexpected function signature'; END IF;
 FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' LOOP
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,artboard_app,artboard_bootstrap',item.tablename);
   FOR col IN SELECT attname FROM pg_attribute WHERE attrelid=format('public.%I',item.tablename)::regclass AND attnum>0 AND NOT attisdropped LOOP
     EXECUTE format('REVOKE ALL (%I) ON public.%I FROM PUBLIC,artboard_app,artboard_bootstrap',col.attname,item.tablename);
   END LOOP;
  IF item.tablename IN ('AuditLog','ApplicationError','AnalyticsEvent') THEN EXECUTE format('GRANT SELECT,INSERT ON public.%I TO artboard_app',item.tablename);
  ELSIF item.tablename='AnalyticsDaily' THEN EXECUTE format('GRANT SELECT ON public.%I TO artboard_app',item.tablename);
  ELSIF item.tablename<>'_prisma_migrations' THEN EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO artboard_app',item.tablename);
  END IF;
 END LOOP;
 GRANT SELECT,INSERT ON public."AdminUser" TO artboard_bootstrap;
 GRANT SELECT(id,email) ON public."ArtistAccount" TO artboard_bootstrap;
 GRANT EXECUTE ON FUNCTION public.artboard_purge_application_errors(),public.artboard_retain_analytics() TO artboard_app;
END $grant$;
COMMIT;
