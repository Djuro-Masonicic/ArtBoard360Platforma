import { Injectable, Logger } from "@nestjs/common";
import { createHash, createHmac } from "node:crypto";
import { env } from "../../config/env";
import { ResendMailService } from "../../mail/resend-mail.service";
import { PrismaService } from "../../prisma/prisma.service";
import { readPaymentReceipt } from "../payments/payment-receipt";

@Injectable()
export class PortfolioPurchaseMailService {
  private readonly logger = new Logger(PortfolioPurchaseMailService.name);

  constructor(private readonly prisma: PrismaService, private readonly mail: ResendMailService) {}

  // Called after the first verified transition to FAILED, never for a transport
  // timeout, browser redirect or pending/forged callback. No delivery grant.
  async sendFailure(purchaseId: string): Promise<void> {
    try {
      const purchase = await this.prisma.portfolioPurchase.findFirst({ where: {
        id: purchaseId, provider: "allsecure", status: "FAILED", product: { in: ["PORTFOLIO", "CV", "GENERATOR_PACK"] },
      }, select: { buyerEmail: true, providerPaymentRef: true } });
      if (!purchase?.buyerEmail || !purchase.providerPaymentRef) return;
      const receipt = await readPaymentReceipt(this.prisma, { purchaseId });
      if (!receipt || receipt.status !== "FAILED" || receipt.transactionId !== purchase.providerPaymentRef) return;
      await this.mail.sendPaymentFailureNotice({ email: purchase.buyerEmail, receipt });
    } catch {
      this.logger.error(`Payment failure email was not sent for ${purchaseId}. Payment remains unchanged; manual retry may be required.`);
    }
  }

  // Called only after the transaction that first changes the order to PAID.
  // Mail delivery is separate from settlement: a mail failure never reverses a payment.
  async sendConfirmation(purchaseId: string): Promise<void> {
    try {
      const base = new URL(env.siteBaseUrl);
      if (base.username || base.password ||
          (base.protocol !== "https:" && !(env.nodeEnv !== "production" && base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname)))) {
        throw new Error("Invalid mail site origin");
      }

      const generator = await this.prisma.portfolioPurchase.findFirst({ where: {
        id: purchaseId, product: "GENERATOR_PACK", status: "PAID", paidAt: { not: null },
        artistAccount: { isActive: true }, promotionCredits: { isNot: null },
      } });
      if (generator) {
        if (!generator.buyerEmail) return;
        const url = new URL("/pretplata/placanje", base);
        url.searchParams.set("proizvod", "generator");
        url.searchParams.set("narudzbina", purchaseId);
        await this.mail.sendGeneratorPurchaseConfirmation({
          purchaseId, email: generator.buyerEmail, amountCents: generator.amountCents,
          currency: generator.currency, paidAt: generator.paidAt!, orderUrl: url.toString(),
          testPayment: generator.provider === "mock" || (generator.provider === "allsecure" && env.allsecureSandboxEnabled),
          receipt: await readPaymentReceipt(this.prisma, { purchaseId }),
        });
        return;
      }

      const delivery = await this.prisma.$transaction(async tx => {
        // Serialize issuing a mail grant with administrator revocation.
        await tx.$queryRaw`SELECT id FROM "PortfolioPurchase" WHERE id = ${purchaseId}::uuid FOR UPDATE`;
        const purchase = await tx.portfolioPurchase.findUnique({ where: { id: purchaseId } });
        if (!purchase || purchase.status !== "PAID" || !purchase.paidAt ||
            !["PORTFOLIO", "CV"].includes(purchase.product) || !purchase.buyerEmail) return null;
        const active = await tx.portfolioDeliveryGrant.findFirst({
          where: { purchaseId, revokedAt: null, expiresAt: { gt: new Date() } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        // Never restore access after all grants have expired or been revoked.
        if (!active) return null;

        // Domain-separated HMAC uses the existing server signing secret. No new
        // env key or plaintext delivery token is stored in the database.
        const token = createHmac("sha256", env.adminAuthSecret)
          .update(JSON.stringify(["portfolio-purchase-mail/v1", purchase.id, purchase.paidAt.toISOString(), purchase.providerPaymentRef]))
          .digest("hex");
        // Match PortfolioCommerceService's existing contentHash(secret) format.
        const tokenHash = createHash("sha256").update(JSON.stringify(token)).digest("hex");
        const grant = await tx.portfolioDeliveryGrant.upsert({
          where: { tokenHash }, update: {},
          create: { purchaseId, tokenHash, expiresAt: active.expiresAt, maximumDownloads: 5 },
        });
        if (grant.purchaseId !== purchaseId || grant.revokedAt || grant.expiresAt <= new Date()) return null;
        const url = new URL(`/portfolio-delivery/${purchaseId}`, base);
        // A fragment is not sent in HTTP request URLs, access logs or referrers.
        url.hash = `access=${token}`;
        return { purchase, expiresAt: grant.expiresAt, url: url.toString() };
      });
      if (!delivery) return;

      await this.mail.sendPortfolioPurchaseConfirmation({
        purchaseId, email: delivery.purchase.buyerEmail!, product: delivery.purchase.product as "PORTFOLIO" | "CV",
        amountCents: delivery.purchase.amountCents, currency: delivery.purchase.currency,
        paidAt: delivery.purchase.paidAt!, expiresAt: delivery.expiresAt, orderUrl: delivery.url,
        receipt: await readPaymentReceipt(this.prisma, { purchaseId }),
        testPayment: delivery.purchase.provider === "mock" ||
          (delivery.purchase.provider === "allsecure" && env.allsecureSandboxEnabled),
      });
    } catch {
      // Never log the link/token, recipient, provider response or credentials.
      this.logger.error(`Purchase confirmation email was not sent for ${purchaseId}. Payment remains unchanged; manual retry may be required.`);
    }
  }
}
