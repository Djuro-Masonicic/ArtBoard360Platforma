import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash } from "node:crypto";

import { env } from "../../config/env";
import { PrismaService } from "../../prisma/prisma.service";
import { PortfolioCommerceService } from "../portfolio-projects/portfolio-commerce.service";
import { AllSecureGatewayService } from "./allsecure-gateway.service";
import { AllSecureAuditService } from "./allsecure-audit.service";

@Injectable()
export class AllSecureCheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commerce: PortfolioCommerceService,
    private readonly gateway: AllSecureGatewayService,
    private readonly audit: AllSecureAuditService,
  ) {}

  async start(
    purchaseId: string,
    deliverySecret: string,
    transactionToken: string,
    returnOrigin?: string,
  ) {
    return this.audit.run(async () => {
      try { return await this.startAuthorized(purchaseId, deliverySecret, transactionToken, returnOrigin); }
      catch (error) { await this.audit.failure("CHECKOUT", error); throw error; }
    });
  }

  private async startAuthorized(purchaseId: string, deliverySecret: string, transactionToken: string, returnOrigin?: string) {
    this.gateway.assertConfigured();

    const callbackUrl = this.getCallbackUrl();

    const returnUrl = this.getReturnUrl(returnOrigin);

    returnUrl.searchParams.set("proizvod", "portfolio");
    returnUrl.searchParams.set("narudzbina", purchaseId);

    // Provjera pristupa postojećom tajnom narudžbine.
    await this.commerce.checkoutSnapshot(
      purchaseId,
      deliverySecret,
    );

    const purchase = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id
        FROM "PortfolioPurchase"
        WHERE id = ${purchaseId}::uuid
        FOR UPDATE
      `;

      const row = await this.commerce.authorizeCheckout(purchaseId, deliverySecret, tx);

      if (
        row.status !== "PENDING" ||
        !["PORTFOLIO", "CV"].includes(row.product) ||
        ![null, "allsecure-pending"].includes(row.provider) ||
        row.providerPaymentRef !== null ||
        row.currency !== "EUR" ||
        row.amountCents <= 0
      ) {
        throw new ConflictException(
          "Narudžbina nije dostupna za novu naplatu.",
        );
      }

      const deduplicationKey = `checkout:${row.id}`;

      const previous = await tx.portfolioPaymentEvent.findUnique({
        where: {
          provider_deduplicationKey: {
            provider: "allsecure",
            deduplicationKey,
          },
        },
      });

      if (previous) {
        throw new ConflictException(
          "Naplata je već pokrenuta. Prvo provjeri njen status.",
        );
      }

      const payloadHash = createHash("sha256")
        .update(JSON.stringify({
          id: row.id,
          amountCents: row.amountCents,
          currency: row.currency,
        }))
        .digest("hex");

      await tx.portfolioPurchase.update({
        where: { id: row.id },
        data: {
          provider: "allsecure",
          providerOrderRef: row.id,
        },
      });

      await tx.portfolioPaymentEvent.create({
        data: {
          purchaseId: row.id,
          provider: "allsecure",
          deduplicationKey,
          payloadHash,
          // Existing SQL enum: RECEIVED / VERIFIED / REJECTED. This records
          // the reserved attempt; only a signed webhook may be VERIFIED.
          status: "RECEIVED",
        },
      });

      return row;
    });

    await this.audit.bindPurchase(purchase.id);
    const amount =
      `${Math.floor(purchase.amountCents / 100)}.` +
      `${purchase.amountCents % 100}`.padStart(2, "0");

    const response = await this.gateway.debit({
      merchantTransactionId: purchase.id,
      amount,
      currency: purchase.currency,
      transactionToken,
      callbackUrl,
      successUrl: returnUrl.toString(),
      cancelUrl: returnUrl.toString(),
      errorUrl: returnUrl.toString(),
      transactionIndicator: "SINGLE",
      withRegister: false,
      description:
        purchase.product === "CV"
          ? "ArtBoard CV"
          : "ArtBoard portfolio",
      ...(purchase.buyerEmail
        ? { customer: { email: purchase.buyerEmail } }
        : {}),
    });

    // The webhook can arrive before the synchronous response. Bind the UUID
    // under the same row lock and never overwrite a different transaction.
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PortfolioPurchase" WHERE id = ${purchase.id}::uuid FOR UPDATE`;
      const current = await tx.portfolioPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
      if (response.uuid) {
        if (current.providerPaymentRef !== null && current.providerPaymentRef !== response.uuid) {
          throw new ConflictException("Transakcija ne odgovara narudžbini. Provjeri status prije ponovnog pokušaja.");
        }
        await tx.portfolioPurchase.update({ where: { id: purchase.id }, data: { providerPaymentRef: response.uuid } });
      }
      await tx.portfolioPaymentEvent.update({
        where: { provider_deduplicationKey: { provider: "allsecure", deduplicationKey: `checkout:${purchase.id}` } },
        data: { status: response.success ? "RECEIVED" : "REJECTED" },
      });
    });

    let redirectUrl: string | undefined;
    if (response.success && response.returnType === "REDIRECT") {
      try {
        const url = new URL(response.redirectUrl ?? "");
        if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid redirect");
        redirectUrl = url.toString();
      } catch {
        throw new ServiceUnavailableException("Platni sistem nije vratio bezbjednu adresu za potvrdu. Provjeri status narudžbine.");
      }
    }

    return {
      purchaseId: purchase.id,
      success: response.success,
      returnType: response.returnType,
      redirectUrl,
      // Deliberately no PAID flag: only the verified webhook settles the order.
    };
  }

  private getReturnUrl(returnOrigin?: string): URL {
    try {
      const base = new URL(env.siteBaseUrl);
      const origin = returnOrigin ?? base.origin;
      const url = new URL(origin);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      const allowed = new Set([base.origin, ...env.webOrigins]);
      if (url.origin !== origin || url.username || url.password || !allowed.has(origin) ||
          (url.protocol !== "https:" && !(env.appEnv !== "production" && local && url.protocol === "http:")) ||
          (env.appEnv === "production" && local)) throw Error("Invalid return origin");
      return new URL("/pretplata/placanje", url);
    } catch {
      throw new BadRequestException("Povratna adresa plaćanja nije dozvoljena.");
    }
  }

  private getCallbackUrl(): string {
    let url: URL;

    try {
      url = new URL(env.allsecureCallbackUrl ?? "");
    } catch {
      throw new ServiceUnavailableException(
        "Nedostaje ispravna AllSecure callback adresa.",
      );
    }

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/payments/allsecure/webhook"
    ) {
      throw new ServiceUnavailableException(
        "AllSecure callback adresa nije ispravna.",
      );
    }

    return url.toString();
  }
}
