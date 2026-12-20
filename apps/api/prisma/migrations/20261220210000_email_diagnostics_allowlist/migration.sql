-- Add only a fixed operation enum to bounded operational diagnostics. No mail
-- payload/recipient/provider body storage; old metadata remains valid.
ALTER TABLE public."ApplicationError" DROP CONSTRAINT "ApplicationError_metadata_bounded";
ALTER TABLE public."ApplicationError" ADD CONSTRAINT "ApplicationError_metadata_bounded" CHECK (
 jsonb_typeof("metadata")='object' AND octet_length("metadata"::text)<=2048 AND
 "metadata" - ARRAY['routeId','method','statusCode','state','droppedErrors','queueSize','mailOperation']::text[] = '{}'::jsonb
 AND (NOT ("metadata" ? 'mailOperation') OR (
   jsonb_typeof("metadata"->'mailOperation')='string' AND "metadata"->>'mailOperation' IN (
    'admin_notification','premium_billing','payment_failure','generator_confirmation','portfolio_confirmation',
    'deletion_ack','deletion_admin','contact','submission_revision','submission_admin','opportunity_admin',
    'opportunity_confirmation','opportunity_review','account_setup','password_reset','opportunity_application','other'
   )
 ))
);
