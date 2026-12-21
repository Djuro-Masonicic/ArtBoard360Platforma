BEGIN;
-- Existing rows and regular pricing remain unchanged. Reduced amounts require
-- an explicit server-owned verification flag, also excluded from billing jobs.
ALTER TABLE "ArtistSubscription" ADD COLUMN "liveVerification" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SubscriptionInvoice" ADD COLUMN "liveVerification" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ArtistSubscription" DROP CONSTRAINT "ArtistSubscription_monthlyAmount_check";
ALTER TABLE "ArtistSubscription" ADD CONSTRAINT "ArtistSubscription_monthlyAmount_check" CHECK (
  (NOT "liveVerification" AND
    ("monthlyAmountCents" IS NULL OR "monthlyAmountCents" = 890 OR "monthlyAmountCents" BETWEEN 1000 AND 3000 AND "monthlyAmountCents" % 100 = 0) AND
    ("pendingAmountCents" IS NULL OR "pendingAmountCents" = 890 OR "pendingAmountCents" BETWEEN 1000 AND 3000 AND "pendingAmountCents" % 100 = 0)) OR
  ("liveVerification" AND ("monthlyAmountCents" IS NULL OR "monthlyAmountCents" = 200) AND "pendingAmountCents" IS NULL)
);
ALTER TABLE "SubscriptionInvoice" DROP CONSTRAINT "SubscriptionInvoice_values_check";
ALTER TABLE "SubscriptionInvoice" ADD CONSTRAINT "SubscriptionInvoice_values_check" CHECK (
  "currency" = 'EUR' AND
  (("liveVerification" AND "amountCents" = 200) OR (NOT "liveVerification" AND ("amountCents" = 890 OR "amountCents" BETWEEN 1000 AND 3000 AND "amountCents" % 100 = 0))) AND
  "automaticAttempts" BETWEEN 0 AND 3 AND "periodEnd" > "periodStart" AND
  "status" IN ('OPEN','PAID','ACTION_REQUIRED','EXHAUSTED','CANCELED')
);
COMMIT;
