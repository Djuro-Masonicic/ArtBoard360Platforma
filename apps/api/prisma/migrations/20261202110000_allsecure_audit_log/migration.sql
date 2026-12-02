-- Additive audit table only. No existing purchases, artists or payment events change.
CREATE TABLE "AllSecureLog" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "correlationId" UUID NOT NULL,
    "environment" TEXT NOT NULL,
    "sandbox" BOOLEAN NOT NULL,
    "direction" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "method" TEXT,
    "endpoint" TEXT,
    "purchaseId" UUID,
    "claimedPurchaseId" UUID,
    "artistAccountId" UUID,
    "artistId" UUID,
    "artistName" TEXT,
    "artistEmail" TEXT,
    "buyerEmail" TEXT,
    "portfolioId" UUID,
    "product" TEXT,
    "amountCents" INTEGER,
    "currency" TEXT,
    "gatewayTransactionId" TEXT,
    "callbackUrl" TEXT,
    "httpStatus" INTEGER,
    "durationMs" INTEGER,
    "signatureVerified" BOOLEAN,
    "statusBefore" TEXT,
    "statusAfter" TEXT,
    "errorCode" TEXT,
    "requestData" JSONB,
    "responseData" JSONB,
    "metadata" JSONB,
    CONSTRAINT "AllSecureLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AllSecureLog_createdAt_idx" ON "AllSecureLog"("createdAt");
CREATE INDEX "AllSecureLog_correlationId_createdAt_idx" ON "AllSecureLog"("correlationId", "createdAt");
CREATE INDEX "AllSecureLog_purchaseId_createdAt_idx" ON "AllSecureLog"("purchaseId", "createdAt");
CREATE INDEX "AllSecureLog_artistAccountId_createdAt_idx" ON "AllSecureLog"("artistAccountId", "createdAt");
CREATE INDEX "AllSecureLog_gatewayTransactionId_idx" ON "AllSecureLog"("gatewayTransactionId");
CREATE INDEX "AllSecureLog_operation_stage_createdAt_idx" ON "AllSecureLog"("operation", "stage", "createdAt");
ALTER TABLE "AllSecureLog" ADD CONSTRAINT "AllSecureLog_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "PortfolioPurchase"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
