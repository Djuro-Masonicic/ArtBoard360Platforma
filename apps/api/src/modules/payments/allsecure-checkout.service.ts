import { requireLiveMarker } from "./live-verification-policy";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";

import { env } from "../../config/env";
import { PrismaService } from "../../prisma/prisma.service";
import { PortfolioCommerceService, contentHash } from "../portfolio-projects/portfolio-commerce.service";
import { AllSecureGatewayService } from "./allsecure-gateway.service";
import { AllSecureAuditService } from "./allsecure-audit.service";
import { accountBillingPhone, buildAllSecureCustomer, type AllSecureCustomerDto } from "./allsecure-customer";

type CheckoutAccess = { deliverySecret: string } | { owner: string };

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
    customer?: AllSecureCustomerDto,
  ) {
    return this.audit.run(async () => {
      try { return await this.startAuthorized(purchaseId, { deliverySecret }, transactionToken, returnOrigin, customer); }
      catch (error) { await this.audit.failure("CHECKOUT", error); throw error; }
    });
  }

  async startGenerator(purchaseId: string, owner: string, transactionToken: string, returnOrigin?: string, customer?: AllSecureCustomerDto) {
    return this.audit.run(async () => {
      try { return await this.startAuthorized(purchaseId, { owner }, transactionToken, returnOrigin, customer); }
      catch (error) { await this.audit.failure("CHECKOUT", error); throw error; }
    });
  }

  /** A retry is a new immutable purchase, never a reset of a bank transaction. */
  async retry(purchaseId: string, access: CheckoutAccess) {
    return this.audit.run(async () => {
      try {
        this.gateway.assertConfigured();
        await this.authorize(purchaseId, access);
        const result = await this.prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM "PortfolioPurchase" WHERE id=${purchaseId}::uuid FOR UPDATE`;
          const original = await this.authorize(purchaseId, access, tx);
          const verified = await tx.portfolioPaymentEvent.findFirst({ where: {
            purchaseId, provider: "allsecure", status: "VERIFIED", verifiedAt: { not: null },
          } });
          if (original.status !== "FAILED" || original.paidAt || original.provider !== "allsecure" || !verified ||
              !("owner" in access ? original.product === "GENERATOR_PACK" : ["PORTFOLIO", "CV"].includes(original.product))) {
            throw new ConflictException("Ponovni pokušaj je dostupan tek nakon provjereno neuspjele naplate. Prvo provjeri status.");
          }
          // A unique event links the old purchase to exactly one successor.
          // Repeated clicks/tabs and lost responses resume that successor.
          const key = { provider: "artboard-retry", deduplicationKey: `retry:${purchaseId}` };
          const previous = await tx.portfolioPaymentEvent.findUnique({ where: { provider_deduplicationKey: key } });
          let purchase;
          if (previous) purchase = await tx.portfolioPurchase.findUniqueOrThrow({ where: { id: previous.purchaseId } });
          else {
            purchase = await tx.portfolioPurchase.create({ data: {
              artistAccountId: original.artistAccountId, portfolioId: original.portfolioId,
              product: original.product, amountCents: original.amountCents, currency: original.currency,
              snapshot: original.snapshot as Prisma.InputJsonValue, snapshotHash: original.snapshotHash,
              buyerEmail: original.buyerEmail, provider: "allsecure-pending",
            } });
            await tx.portfolioPaymentEvent.create({ data: {
              ...key, purchaseId: purchase.id, status: "RECEIVED",
              payloadHash: createHash("sha256").update(JSON.stringify([purchaseId, purchase.id])).digest("hex"),
            } });
          }
          let deliverySecret: string | undefined;
          if ("deliverySecret" in access) {
            const oldGrant = await tx.portfolioDeliveryGrant.findFirstOrThrow({ where: {
              purchaseId, tokenHash: contentHash(access.deliverySecret),
              revokedAt: null, expiresAt: { gt: new Date() },
            } });
            // Deterministic per authorized capability, so retrying this HTTP
            // request neither adds grants nor extends the seven-day expiry.
            deliverySecret = createHash("sha256").update(`retry:${purchase.id}:${access.deliverySecret}`).digest("hex");
            const tokenHash = contentHash(deliverySecret);
            const grant = await tx.portfolioDeliveryGrant.findUnique({ where: { tokenHash } });
            if (grant && (grant.purchaseId !== purchase.id || grant.revokedAt || grant.expiresAt <= new Date())) {
              throw new NotFoundException("Pristup narudžbini nije dostupan.");
            }
            if (!grant) await tx.portfolioDeliveryGrant.create({ data: {
              purchaseId: purchase.id, tokenHash, expiresAt: oldGrant.expiresAt, maximumDownloads: oldGrant.maximumDownloads,
            } });
          }
          return { id: purchase.id, status: purchase.status, amountCents: purchase.amountCents,
            allsecureStarted: purchase.provider === "allsecure", deliverySecret };
        });
        await this.audit.bindPurchase(result.id);
        await this.audit.record({ direction: "INTERNAL", operation: "CHECKOUT_RETRY", stage: "PREPARED",
          metadata: { retryOf: purchaseId }, statusBefore: "FAILED", statusAfter: result.status });
        return result;
      } catch (error) { await this.audit.failure("CHECKOUT_RETRY", error); throw error; }
    });
  }

  private async authorize(purchaseId: string, access: CheckoutAccess, reader: Prisma.TransactionClient = this.prisma) {
    if ("deliverySecret" in access) return this.commerce.authorizeCheckout(purchaseId, access.deliverySecret, reader);
    const purchase = await reader.portfolioPurchase.findFirst({ where: {
      id: purchaseId, artistAccountId: access.owner, product: "GENERATOR_PACK", artistAccount: { isActive: true },
    } });
    if (!purchase) throw new NotFoundException("Narudžbina nije pronađena.");
    return purchase;
  }

  private async startAuthorized(purchaseId: string, access: CheckoutAccess, transactionToken: string, returnOrigin?: string, customerInput?: AllSecureCustomerDto) {
    this.gateway.assertConfigured();

    const callbackUrl = this.getCallbackUrl();

    const returnUrl = this.getReturnUrl(returnOrigin);

    returnUrl.searchParams.set("proizvod", "owner" in access ? "generator" : "portfolio");
    returnUrl.searchParams.set("narudzbina", purchaseId);

    // Portfolio uses its delivery capability; Generator uses the verified owner.
    await this.authorize(purchaseId, access);

    const purchase = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id
        FROM "PortfolioPurchase"
        WHERE id = ${purchaseId}::uuid
        FOR UPDATE
      `;

      const row = await this.authorize(purchaseId, access, tx);
      if (env.allsecureLiveVerificationEnabled) await requireLiveMarker(tx, row.id, row.artistAccountId ?? undefined);
      const customer = buildAllSecureCustomer(customerInput, row.buyerEmail, { requireAddress: true,
        fallbackPhone: row.artistAccountId ? await accountBillingPhone(tx, row.artistAccountId) : undefined });
      const generator = "owner" in access;

      // A late success on an earlier order must block starting its successor.
      let parentLink = await tx.portfolioPaymentEvent.findFirst({ where: { purchaseId: row.id, provider: "artboard-retry" } });
      while (parentLink) {
        const parentId = parentLink.deduplicationKey.slice("retry:".length);
        await tx.$queryRaw`SELECT id FROM "PortfolioPurchase" WHERE id=${parentId}::uuid FOR UPDATE`;
        const parent = await tx.portfolioPurchase.findUniqueOrThrow({ where: { id: parentId } });
        if (parent.status !== "FAILED" || parent.paidAt) throw new ConflictException("Prethodna uplata zahtijeva provjeru. Nova naplata nije pokrenuta.");
        parentLink = await tx.portfolioPaymentEvent.findFirst({ where: { purchaseId: parentId, provider: "artboard-retry" } });
      }

      if (
        row.status !== "PENDING" ||
        !(generator ? row.product === "GENERATOR_PACK" : ["PORTFOLIO", "CV"].includes(row.product)) ||
        (generator && ((row.amountCents !== 490 && !(env.allsecureLiveVerificationEnabled && row.amountCents === 200 && (row.snapshot as Record<string, unknown>)?.liveVerification === true)) || (row.snapshot as Record<string, unknown>)?.credits !== 10)) ||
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

      return { ...row, customer };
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
        purchase.product === "GENERATOR_PACK"
          ? "ArtBoard Generator - 10 objava"
          : purchase.product === "CV"
          ? "ArtBoard CV"
          : "ArtBoard portfolio",
      customer: purchase.customer,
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
      return new URL(env.allsecureLiveVerificationEnabled ? "/placanje/provjera" : "/pretplata/placanje", url);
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
