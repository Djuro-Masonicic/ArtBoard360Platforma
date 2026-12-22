import { assertPaymentEnvironment } from "./allsecure-environment";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
  NotFoundException,
} from "@nestjs/common";

import { PrismaService } from "../../prisma/prisma.service";
import {
  parseAllSecureWebhookPayload,
  type AllSecureWebhookPayload,
} from "./allsecure-webhook-payload";
import { createHash } from "node:crypto";
import { creditPromotionPurchase } from "../promotions/promotion-purchase.service";
import { Prisma } from "@prisma/client";
import { PortfolioPurchaseMailService } from "../portfolio-projects/portfolio-purchase-mail.service";
import { PremiumBillingService } from "./premium-billing.service";
import { AllSecureAuditService } from "./allsecure-audit.service";
import { buildPaymentReceipt, storePaymentReceipt } from "./payment-receipt";
import { PremiumCardService } from "./premium-card.service";

@Injectable()
export class AllSecureWebhookService {
  constructor(private readonly prisma: PrismaService, private readonly purchaseMail: PortfolioPurchaseMailService,
    private readonly audit: AllSecureAuditService, @Optional() private readonly billing?: PremiumBillingService,
    @Optional() private readonly cards?: PremiumCardService) {}

  async handle(rawBody: Buffer) {
    return this.audit.run(async () => {
      try { return await this.process(rawBody); }
      catch (error) { await this.audit.failure("WEBHOOK", error); throw error; }
    });
  }

  private async process(rawBody: Buffer) {
    const receivedAt = new Date();
    let value: unknown;

    try {
      value = JSON.parse(rawBody.toString("utf8"));
    } catch {
      throw new BadRequestException("Neispravan webhook JSON.");
    }

    if (value && typeof value === "object" && String((value as Record<string, unknown>).transactionType).toUpperCase() === "DEREGISTER" && this.cards) {
      return this.cards.settleCallback(value);
    }
    const payload = parseAllSecureWebhookPayload(value);
    await assertPaymentEnvironment(this.prisma, payload.merchantTransactionId);

    if (payload.transactionType !== "DEBIT") {
      throw new BadRequestException(
        "Ovaj tok trenutno obrađuje samo DEBIT transakcije.",
      );
    }

    const extraData = (value as Record<string, unknown>).extraData;

    if (
      extraData !== null &&
      typeof extraData === "object" &&
      ("networkTokenStatus" in extraData ||
        "networkTokenMetadata" in extraData ||
        "lastNetworkTokenUpdateDate" in extraData ||
        "lastNetworkTokenUpdateResult" in extraData)
    ) {
      throw new BadRequestException(
        "Obavještenje o tokenu nije potvrda naplate.",
      );
    }

    if (this.billing && await this.billing.ownsMerchant(payload.merchantTransactionId)) {
      return this.billing.settle(payload, value, "WEBHOOK");
    }

    const deduplicationKey = createHash("sha256")
      .update(
        JSON.stringify([
          payload.merchantTransactionId,
          payload.uuid,
          payload.transactionType,
          payload.result,
          payload.amountCents,
          payload.currency,
        ]),
      )
      .digest("hex");

    const payloadHash = createHash("sha256").update(rawBody).digest("hex");

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
      SELECT id
      FROM "PortfolioPurchase"
      WHERE provider = 'allsecure'
        AND "providerOrderRef" = ${payload.merchantTransactionId}
      FOR UPDATE
    `;

      const purchase = await this.findPurchase(payload, tx);

      if (
        !["PORTFOLIO", "CV", "GENERATOR_PACK"].includes(purchase.product) ||
        !["PENDING", "FAILED", "PAID"].includes(purchase.status)
      ) {
        throw new ConflictException(
          "Narudžbina ne podržava ovu obradu plaćanja.",
        );
      }

      const previous = await tx.portfolioPaymentEvent.findUnique({
        where: {
          provider_deduplicationKey: {
            provider: "allsecure",
            deduplicationKey,
          },
        },
      });

      if (previous) {
        if (previous.purchaseId !== purchase.id) {
          throw new ConflictException(
            "Događaj je već povezan sa drugom narudžbinom.",
          );
        }

        return {
          id: purchase.id,
          status: purchase.status,
          newlyPaid: false,
          newlyFailed: false,
          duplicate: true,
          statusBefore: purchase.status,
        };
      }

      await tx.portfolioPaymentEvent.create({
        data: {
          purchaseId: purchase.id,
          provider: "allsecure",
          deduplicationKey,
          payloadHash,
          status: "VERIFIED",
          verifiedAt: receivedAt,
        },
      });

      let status = purchase.status;

      if (payload.result === "OK") {
        status = "PAID";
      } else if (payload.result === "ERROR" && purchase.status !== "PAID") {
        status = "FAILED";
      }

      await tx.portfolioPurchase.update({
        where: { id: purchase.id },
        data: {
          status,
          providerPaymentRef: payload.uuid,
          ...(status === "PAID" && purchase.paidAt === null
            ? { paidAt: receivedAt }
            : {}),
        },
      });

      if (payload.result !== "PENDING" && purchase.status !== "PAID") {
        await storePaymentReceipt(tx, buildPaymentReceipt(value, purchase.id, status === "PAID" ? "PAID" : "FAILED", purchase.amountCents, receivedAt, purchase.product as "PORTFOLIO" | "CV" | "GENERATOR_PACK"), payload.uuid, { purchaseId: purchase.id });
      }

      if (payload.result === "OK" && purchase.product === "GENERATOR_PACK") {
        await creditPromotionPurchase(tx, purchase.id);
      }

      return {
        id: purchase.id,
        status,
        newlyPaid: status === "PAID" && purchase.status !== "PAID",
        newlyFailed: status === "FAILED" && purchase.status !== "FAILED",
        duplicate: false,
        statusBefore: purchase.status,
      };
    });
    // Bind after commit: an audit insert with a purchase FK on another
    // connection must not wait on the row lock held by settlement.
    try { await this.audit.bindPurchase(result.id); }
    catch { await this.audit.failure("WEBHOOK_AUDIT_ENRICHMENT", null); }
    await this.audit.record({ direction: "INBOUND", operation: "WEBHOOK", stage: result.duplicate ? "DUPLICATE" : "APPLIED",
      signatureVerified: true, gatewayTransactionId: this.audit.text(payload.uuid, 200),
      statusBefore: result.statusBefore, statusAfter: result.status, responseData: { acknowledgement: "OK" } });
    if (result.newlyPaid) await this.purchaseMail.sendConfirmation(result.id);
    else if (result.newlyFailed) await this.purchaseMail.sendFailure(result.id);
    return { id: result.id, status: result.status };
  }

  async findPurchase(
    payload: AllSecureWebhookPayload,
    reader: Prisma.TransactionClient = this.prisma,
  ) {
    const purchase = await reader.portfolioPurchase.findUnique({
      where: {
        provider_providerOrderRef: {
          provider: "allsecure",
          providerOrderRef: payload.merchantTransactionId,
        },
      },
      select: {
        id: true,
        status: true,
        product: true,
        amountCents: true,
        currency: true,
        providerPaymentRef: true,
        paidAt: true,
      },
    });

    if (!purchase) {
      throw new NotFoundException("AllSecure narudžbina nije pronađena.");
    }

    if (
      purchase.amountCents !== payload.amountCents ||
      purchase.currency !== payload.currency
    ) {
      throw new ConflictException("Iznos ili valuta ne odgovaraju narudžbini.");
    }

    if (
      purchase.providerPaymentRef !== null &&
      purchase.providerPaymentRef !== payload.uuid
    ) {
      throw new ConflictException("Transakcija ne odgovara narudžbini.");
    }

    return purchase;
  }
}
