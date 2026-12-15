BEGIN;
ALTER TABLE "SubscriptionPaymentAttempt"
  ADD COLUMN "cardStorageConsentAt" TIMESTAMPTZ(3),
  ADD COLUMN "cardStorageConsentVersion" TEXT;

CREATE TABLE "SubscriptionCardRemoval" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "subscriptionId" UUID NOT NULL,
  "operationKey" UUID NOT NULL,
  "referenceUuid" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  "gatewayTransactionId" TEXT,
  "errorCode" INTEGER,
  "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "settledAt" TIMESTAMPTZ(3),
  "nextStatusCheckAt" TIMESTAMPTZ(3),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "SubscriptionCardRemoval_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SubscriptionCardRemoval_status_check" CHECK ("status" IN ('SUBMITTED','PENDING','UNKNOWN','SUCCEEDED','FAILED')),
  CONSTRAINT "SubscriptionCardRemoval_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "ArtistSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SubscriptionCardRemoval_operationKey_key" ON "SubscriptionCardRemoval"("operationKey");
CREATE UNIQUE INDEX "SubscriptionCardRemoval_gatewayTransactionId_key" ON "SubscriptionCardRemoval"("gatewayTransactionId");
CREATE INDEX "SubscriptionCardRemoval_subscriptionId_submittedAt_idx" ON "SubscriptionCardRemoval"("subscriptionId", "submittedAt");
CREATE INDEX "SubscriptionCardRemoval_status_submittedAt_idx" ON "SubscriptionCardRemoval"("status", "submittedAt");
CREATE UNIQUE INDEX "SubscriptionCardRemoval_one_active_card" ON "SubscriptionCardRemoval"("subscriptionId", "referenceUuid") WHERE "status" IN ('SUBMITTED','PENDING','UNKNOWN');
COMMIT;
