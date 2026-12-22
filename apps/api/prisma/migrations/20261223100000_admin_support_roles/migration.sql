-- Additive role; existing and new administrators retain ADMIN privileges only.
CREATE TYPE "AdminRole" AS ENUM ('ADMIN', 'SUPER_ADMIN');
ALTER TABLE "AdminUser" ADD COLUMN "role" "AdminRole" NOT NULL DEFAULT 'ADMIN';
-- Anonymous/invalid-session denials have no verified administrator ID.
ALTER TABLE "AuditLog" ALTER COLUMN "actorId" DROP NOT NULL;
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_action_check";
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_action_check" CHECK ("action" IN
 ('logs.list','logs.summary','logs.detail','submission.review','submission.revision_requested','opportunity.update',
 'analytics.users','analytics.features','analytics.visitors','support.profile','support.dashboard','support.project','admin.role'));
-- Preserve actor identity requirement for every existing audited operation.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_verified_actor" CHECK
 ("actorId" IS NOT NULL OR ("action" IN ('support.profile','support.dashboard','support.project') AND COALESCE("afterSummary"->>'status','')='DENIED'));
