import { allsecureSandboxPaymentsEnabled } from "../src/config/payment-availability";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AllSecureGatewayService } from "../src/modules/payments/allsecure-gateway.service";
import { AllSecureAuditService } from "../src/modules/payments/allsecure-audit.service";
import { BillingClock } from "../src/modules/payments/premium-billing.service";
import { MailModule } from "../src/mail/mail.module";
import { PrismaModule } from "../src/prisma/prisma.module";
import { Module } from "@nestjs/common";
import { PremiumBillingService } from "../src/modules/payments/premium-billing.service";
import { env } from "../src/config/env";
import { PrismaService } from "../src/prisma/prisma.service";
import { BILLING_TIME, BILLING_ZONE, dateLabel, localDate } from "../src/modules/payments/billing-calendar";
import { PremiumCardService } from "../src/modules/payments/premium-card.service";

@Module({ imports: [PrismaModule, MailModule], providers: [PremiumBillingService, PremiumCardService, BillingClock, AllSecureGatewayService, AllSecureAuditService] })
class BillingCommandModule {}

async function main() {
  // Opt-in. Local development must never run this against the shared test DB by accident.
  if (!env.billingWorkerEnabled || !env.premiumRecurringEnabled || !allsecureSandboxPaymentsEnabled()) {
    throw new Error("Billing worker disabled. Set BILLING_WORKER_ENABLED=true only on the designated sandbox worker.");
  }
  const app = await NestFactory.createApplicationContext(BillingCommandModule, { logger: ["error", "warn"] });
  try {
    if (process.env.BILLING_CHECK_ONLY === "true") {
      const prisma = app.get(PrismaService);
      const readiness = { mode: "check", zone: BILLING_ZONE, time: BILLING_TIME,
        date: localDate(new Date()),
        due: await prisma.artistSubscription.count({ where: { provider: "allsecure", cancelAtPeriodEnd: false, suspendedAt: null, nextBillingDate: { lte: dateLabel(localDate(new Date())) } } }),
        unresolved: await prisma.subscriptionPaymentAttempt.count({ where: { status: { in: ["SUBMITTED", "PENDING", "UNKNOWN"] } } }),
        sandboxFirstRenewal: await app.get(PremiumBillingService).sandboxFirstRenewalReadiness(),
        cardCleanup: await app.get(PremiumCardService).expiredCancellationReadiness(),
      };
      console.info("ARTBOARD_BILLING_REPORT " + JSON.stringify(readiness));
    } else {
      const billing = await app.get(PremiumBillingService).runDue();
      const cardCleanup = await app.get(PremiumCardService).cleanupExpiredCancellations();
      console.info("ARTBOARD_BILLING_REPORT " + JSON.stringify({ mode: "run", ...billing, cardCleanup }));
    }
  }
  finally { await app.close(); }
}
main().catch(() => { console.error("Premium billing command failed; inspect redacted AllSecureLog records."); process.exitCode = 1; });
