import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AllSecureGatewayService } from "./allsecure-gateway.service";
import { AllSecureAuditService } from "./allsecure-audit.service";
import { BillingClock } from "./premium-billing.service";
import { gatewayErrorCodes } from "./allsecure-response";
import { pendingCardRemoval, premiumCardId, publicCardRemoval } from "./premium-card-registration";

type Outcome = "OK" | "ERROR" | "PENDING";
const record = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};

@Injectable()
export class PremiumCardService {
  constructor(private readonly prisma: PrismaService, private readonly gateway: AllSecureGatewayService,
    private readonly audit: AllSecureAuditService, private readonly clock: BillingClock) {}

  private async lock(tx: Prisma.TransactionClient, owner: string) {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`portfolio-quota:${owner}`},0))`;
  }

  async remove(owner: string, operationKey: string, cardId: string, consent: boolean) {
    if (consent !== true) throw new BadRequestException("Potvrdi brisanje kartice i isključivanje budućih obnova.");
    this.gateway.assertConfigured();
    return this.audit.run(async () => {
      const reserved = await this.prisma.$transaction(async tx => {
        await this.lock(tx, owner);
        const account = await tx.artistAccount.findUnique({ where: { id: owner }, include: { subscription: true } });
        if (!account?.isActive) throw new NotFoundException("Nalog nije pronađen.");
        const old = await tx.subscriptionCardRemoval.findUnique({ where: { operationKey }, include: { subscription: true } });
        if (old) {
          if (old.subscription.artistAccountId !== owner) throw new NotFoundException("Zahtjev nije pronađen.");
          if (premiumCardId({ id: old.subscriptionId, registeredTransactionId: old.referenceUuid }) !== cardId) throw new ConflictException("Zahtjev pripada drugoj kartici.");
          return { operation: old, send: false };
        }
        const s = account.subscription;
        if (!s || s.provider !== "allsecure" || !s.registeredTransactionId) throw new ConflictException("Nema registrovane Premium kartice.");
        if (premiumCardId(s) !== cardId) throw new ConflictException("Kartica je promijenjena. Osvježi stranicu prije brisanja.");
        const previous = await tx.subscriptionCardRemoval.findFirst({ where: { subscriptionId: s.id, referenceUuid: s.registeredTransactionId,
          status: { in: [...pendingCardRemoval, "SUCCEEDED"] } }, orderBy: { submittedAt: "desc" } });
        if (previous) return { operation: previous, send: false };
        if (await tx.subscriptionPaymentAttempt.count({ where: { invoice: { subscriptionId: s.id }, status: { in: ["SUBMITTED", "PENDING", "UNKNOWN"] } } })) {
          throw new ConflictException("Naplata je u toku. Prvo provjeri njen konačni status, pa obriši karticu.");
        }
        const now = this.clock.now();
        await tx.artistSubscription.update({ where: { id: s.id }, data: { cancelAtPeriodEnd: true, canceledAt: s.canceledAt ?? now, pendingAmountCents: null } });
        await tx.subscriptionInvoice.updateMany({ where: { subscriptionId: s.id, status: "OPEN" }, data: { nextAttemptDate: null } });
        // A prepared checkout cannot register a new card behind this deletion.
        await tx.subscriptionPaymentAttempt.updateMany({ where: { invoice: { subscriptionId: s.id }, status: "CREATED" }, data: { status: "ABANDONED" } });
        const operation = await tx.subscriptionCardRemoval.create({ data: { subscriptionId: s.id, operationKey,
          referenceUuid: s.registeredTransactionId, status: "SUBMITTED", submittedAt: now } });
        return { operation, send: true };
      });
      const op = reserved.operation;
      await this.audit.bindCardRemoval(op.id);
      if (reserved.send) {
        try {
          const response = await this.gateway.deregister({ merchantTransactionId: op.id, referenceUuid: op.referenceUuid });
          if (response.uuid) await this.bind(op.id, response.uuid);
          if (response.uuid && response.success === true && response.returnType === "FINISHED") {
            await this.apply(op.id, response.uuid, "OK", [], "RESPONSE");
          } else if (response.success === false && response.returnType === "ERROR" && response.errorCodes?.length) {
            await this.apply(op.id, response.uuid ?? null, "ERROR", response.errorCodes, "RESPONSE");
          } else await this.uncertain(op.id, response.uuid ? "PENDING" : "UNKNOWN");
        } catch { await this.uncertain(op.id, "UNKNOWN"); }
      }
      return publicCardRemoval(await this.prisma.subscriptionCardRemoval.findUniqueOrThrow({ where: { id: op.id } }));
    });
  }

  async status(owner: string, operationKey: string) {
    const op = await this.prisma.subscriptionCardRemoval.findFirst({ where: { operationKey, subscription: { artistAccountId: owner, artistAccount: { isActive: true } } } });
    if (!op) throw new NotFoundException("Zahtjev nije pronađen.");
    if (pendingCardRemoval.includes(op.status)) await this.reconcile(op.id);
    return publicCardRemoval(await this.prisma.subscriptionCardRemoval.findUniqueOrThrow({ where: { id: op.id } }));
  }

  private async uncertain(id: string, status: "PENDING" | "UNKNOWN") {
    await this.prisma.subscriptionCardRemoval.updateMany({ where: { id, status: { in: pendingCardRemoval } }, data: { status } });
  }
  private async bind(id: string, uuid: string) {
    const result = await this.prisma.subscriptionCardRemoval.updateMany({ where: { id, OR: [{ gatewayTransactionId: null }, { gatewayTransactionId: uuid }] }, data: { gatewayTransactionId: uuid } });
    if (!result.count) throw new ConflictException("Potvrda pripada drugom zahtjevu za brisanje.");
  }
  private async apply(id: string, uuid: string | null, result: Outcome, codes: number[], source: string) {
    const found = await this.prisma.subscriptionCardRemoval.findUniqueOrThrow({ where: { id }, include: { subscription: true } });
    await this.prisma.$transaction(async tx => {
      await this.lock(tx, found.subscription.artistAccountId);
      const op = await tx.subscriptionCardRemoval.findUniqueOrThrow({ where: { id } });
      if (op.gatewayTransactionId && op.gatewayTransactionId !== uuid) throw new ConflictException("Potvrda pripada drugom zahtjevu.");
      if (op.status === "SUCCEEDED" || op.status === "FAILED" && result !== "OK") return;
      const status = result === "OK" ? "SUCCEEDED" : result === "ERROR" ? "FAILED" : "PENDING";
      await tx.subscriptionCardRemoval.update({ where: { id }, data: { status, ...(uuid ? { gatewayTransactionId: uuid } : {}),
        settledAt: result === "PENDING" ? null : this.clock.now(), errorCode: codes[0] ?? null } });
      // Retain the old registration reference as billing history. Reuse paths
      // consult this durable record; only AllSecure can confirm deletion.
    });
    await this.audit.record({ direction: "INTERNAL", operation: "PREMIUM_CARD_REMOVAL", stage: result,
      gatewayTransactionId: uuid, signatureVerified: source === "WEBHOOK", metadata: { removalId: id, source } });
  }

  async settleCallback(raw: unknown) { return this.consume(raw, "WEBHOOK"); }
  private async consume(raw: unknown, source: string, expectedId?: string) {
    const data = record(raw), id = data.merchantTransactionId;
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id) || expectedId && expectedId !== id ||
      String(data.transactionType).toUpperCase() !== "DEREGISTER" || !["OK", "ERROR", "PENDING"].includes(String(data.result)) ||
      typeof data.uuid !== "string" || !data.uuid.trim() || data.uuid.length > 200) throw new BadRequestException("Neispravna potvrda brisanja kartice.");
    const op = await this.prisma.subscriptionCardRemoval.findUnique({ where: { id } });
    if (!op) throw new NotFoundException("Zahtjev za brisanje nije pronađen.");
    if (data.referenceUuid !== undefined && data.referenceUuid !== op.referenceUuid) throw new ConflictException("Potvrda pripada drugoj kartici.");
    await this.audit.bindCardRemoval(id);
    await this.apply(id, data.uuid, data.result as Outcome, gatewayErrorCodes(raw), source);
    return { status: "ACCEPTED" };
  }
  private async reconcile(id: string) {
    const now = this.clock.now();
    const claimed = await this.prisma.subscriptionCardRemoval.updateMany({ where: { id, status: { in: pendingCardRemoval },
      OR: [{ nextStatusCheckAt: null }, { nextStatusCheckAt: { lte: now } }] }, data: { nextStatusCheckAt: new Date(now.getTime() + 30000) } });
    if (!claimed.count) return;
    await this.audit.run(async () => {
      await this.audit.bindCardRemoval(id);
      try {
        const response = await this.gateway.status(id);
        if (response.success !== true || !["SUCCESS", "ERROR"].includes(String(response.transactionStatus))) return;
        await this.consume({ ...response, result: response.transactionStatus === "SUCCESS" ? "OK" : "ERROR" }, "STATUS", id);
      } catch { await this.audit.record({ direction: "INTERNAL", operation: "PREMIUM_CARD_STATUS", stage: "UNRESOLVED", metadata: { removalId: id } }); }
    });
  }
}
