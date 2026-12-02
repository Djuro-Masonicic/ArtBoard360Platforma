BEGIN;

-- AlterTable
ALTER TABLE "ArtistSubscription" ADD COLUMN     "graceUntil" TIMESTAMPTZ(3),
ADD COLUMN     "monthlyAmountCents" INTEGER,
ADD COLUMN     "nextBillingDate" DATE,
ADD COLUMN     "pendingAmountCents" INTEGER,
ADD COLUMN     "recurringConsentAt" TIMESTAMPTZ(3),
ADD COLUMN     "recurringConsentVersion" TEXT,
ADD COLUMN     "registeredTransactionId" TEXT,
ADD COLUMN     "renewalAnchorDay" INTEGER,
ADD COLUMN     "suspendedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "SubscriptionInvoice" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "subscriptionId" UUID NOT NULL,
    "periodStart" TIMESTAMPTZ(3) NOT NULL,
    "periodEnd" TIMESTAMPTZ(3) NOT NULL,
    "dueDate" DATE NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "automaticAttempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptDate" DATE,
    "paidAt" TIMESTAMPTZ(3),
    "notificationKey" TEXT,
    "notificationClaimedAt" TIMESTAMPTZ(3),
    "notificationSentKey" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SubscriptionInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionPaymentAttempt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoiceId" UUID NOT NULL,
    "operationKey" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "gatewayTransactionId" TEXT,
    "attemptDate" DATE NOT NULL,
    "submittedAt" TIMESTAMPTZ(3),
    "settledAt" TIMESTAMPTZ(3),
    "errorCode" INTEGER,
    "nextStatusCheckAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SubscriptionPaymentAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubscriptionInvoice_status_nextAttemptDate_idx" ON "SubscriptionInvoice"("status", "nextAttemptDate");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionInvoice_subscriptionId_periodStart_key" ON "SubscriptionInvoice"("subscriptionId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionPaymentAttempt_operationKey_key" ON "SubscriptionPaymentAttempt"("operationKey");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionPaymentAttempt_gatewayTransactionId_key" ON "SubscriptionPaymentAttempt"("gatewayTransactionId");

-- CreateIndex
CREATE INDEX "SubscriptionPaymentAttempt_status_createdAt_idx" ON "SubscriptionPaymentAttempt"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "SubscriptionInvoice" ADD CONSTRAINT "SubscriptionInvoice_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "ArtistSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPaymentAttempt" ADD CONSTRAINT "SubscriptionPaymentAttempt_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "SubscriptionInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Database invariants also protect against independent workers and accidental writes.
ALTER TABLE "ArtistSubscription" ADD CONSTRAINT "ArtistSubscription_monthlyAmount_check"
  CHECK (("monthlyAmountCents" IS NULL OR "monthlyAmountCents" = 890 OR "monthlyAmountCents" BETWEEN 1000 AND 3000 AND "monthlyAmountCents" % 100 = 0)
  AND ("pendingAmountCents" IS NULL OR "pendingAmountCents" = 890 OR "pendingAmountCents" BETWEEN 1000 AND 3000 AND "pendingAmountCents" % 100 = 0));
ALTER TABLE "ArtistSubscription" ADD CONSTRAINT "ArtistSubscription_anchor_check" CHECK ("renewalAnchorDay" BETWEEN 1 AND 31);
ALTER TABLE "SubscriptionInvoice" ADD CONSTRAINT "SubscriptionInvoice_values_check" CHECK (
  "currency" = 'EUR' AND ("amountCents" = 890 OR "amountCents" BETWEEN 1000 AND 3000 AND "amountCents" % 100 = 0)
  AND "automaticAttempts" BETWEEN 0 AND 3 AND "periodEnd" > "periodStart"
  AND "status" IN ('OPEN','PAID','ACTION_REQUIRED','EXHAUSTED','CANCELED'));
ALTER TABLE "SubscriptionPaymentAttempt" ADD CONSTRAINT "SubscriptionPaymentAttempt_values_check" CHECK (
  "kind" IN ('INITIAL','RECURRING') AND "status" IN ('CREATED','SUBMITTED','UNKNOWN','PENDING','SUCCEEDED','FAILED','ABANDONED'));
CREATE UNIQUE INDEX "SubscriptionPaymentAttempt_one_active_per_invoice" ON "SubscriptionPaymentAttempt"("invoiceId") WHERE "status" IN ('CREATED','SUBMITTED','UNKNOWN','PENDING');
CREATE UNIQUE INDEX "SubscriptionPaymentAttempt_one_automatic_per_date" ON "SubscriptionPaymentAttempt"("invoiceId", "attemptDate") WHERE "kind" = 'RECURRING';

COMMIT;
