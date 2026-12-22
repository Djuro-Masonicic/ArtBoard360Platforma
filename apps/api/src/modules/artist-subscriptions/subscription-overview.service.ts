import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { PortfolioCommerceService } from "../portfolio-projects/portfolio-commerce.service";
import { portfolioPrices, premiumMonthlyAmounts } from "../portfolio-projects/portfolio-prices";
import { isManagedRecurring, canManageLocalSubscription, hasPremiumAccess, subscriptionState, subscriptionQuotaWindow } from "./subscription-access";
import { qrEntitlement } from "../qr-cards/qr-card.access";
import { promotionUsage } from "../promotions/promotion.access";
import { canReviewSandboxRenewal } from "../payments/premium-sandbox-review";
import { premiumCardSummary } from "../payments/premium-card-registration";
@Injectable()
export class SubscriptionOverviewService {
  constructor(private readonly prisma: PrismaService, private readonly commerce: PortfolioCommerceService) {}
  async get(owner: string, inspection = false) {
    return this.prisma.$transaction(async tx => {
    if (inspection) await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
    const now = new Date();
    const account = await tx.artistAccount.findUnique({ where: { id: owner }, include: { subscription: true } });
    if (!account || (!inspection && !account.isActive)) throw new NotFoundException("Nalog nije pronađen.");
    const s = account.subscription, state = subscriptionState(s, now), premium = hasPremiumAccess(s, now), quota = await this.commerce.entitlement(owner, tx, now);
    const bank = isManagedRecurring(s);
    const card = inspection ? { paymentMethod: null, cardRemoval: null, canDeleteCard: false, blocked: true } : await premiumCardSummary(tx, s);
    const invoices = s ? await tx.subscriptionInvoice.findMany({ where: { subscriptionId: s.id }, orderBy: { createdAt: "desc" }, take: 20,
      select: { id: true, periodStart: true, periodEnd: true, amountCents: true, currency: true, status: true, automaticAttempts: true, nextAttemptDate: true, paidAt: true,
        attempts: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, settledAt: true, submittedAt: true } } } }) : [];
    const unpaid = invoices.find(i => ["OPEN", "ACTION_REQUIRED", "EXHAUSTED"].includes(i.status));
    const failed = unpaid?.attempts.find(a => a.status === "FAILED");
    const local = canManageLocalSubscription(s);
    const window = subscriptionQuotaWindow(s, now);
    const qr = await qrEntitlement(tx, owner, s);
    const generatorReady = (await tx.$queryRaw<Array<{ready:boolean}>>`SELECT to_regclass('public."PromotionGeneration"') IS NOT NULL AS ready`)[0]?.ready;
    const instagram = generatorReady ? { known:true,...await promotionUsage(tx,owner,s,now) } : { known:false,limit:premium?10:1,used:null,periodEnd:null };
    return {
      state, effectivePlan: premium ? "PREMIUM" : "FREE", revision: s?.updatedAt.toISOString() ?? null,
      account: { createdAt: account.createdAt, email: account.email },
      billing: { subscriptionId: s?.id ?? null, provider: s?.provider ?? null, cancelAtPeriodEnd: s?.cancelAtPeriodEnd ?? false,
        activatedAt: s?.currentPeriodStart ?? null, periodStart: window?.start ?? s?.currentPeriodStart ?? null, periodEnd: window?.end ?? s?.currentPeriodEnd ?? null,
        accessUntil: premium ? (s?.graceUntil && s.graceUntil > now ? s.graceUntil : s?.currentPeriodEnd) : null, lastPremiumStart: state === "EXPIRED" && s?.plan === "PLATINUM" ? s.currentPeriodStart : null,
        lastPremiumEnd: state === "EXPIRED" ? s?.currentPeriodEnd ?? null : null,
        monthlyAmountCents: s?.monthlyAmountCents ?? null, pendingAmountCents: s?.pendingAmountCents ?? null, pendingAmountEffectiveAt: s?.pendingAmountCents ? s.nextBillingDate : null,
        paymentMethod: card.paymentMethod, cardRemoval: card.cardRemoval, lastFailedAt: failed?.settledAt ?? null, failedAmountCents: failed ? unpaid?.amountCents ?? null : null,
        nextRetryAt: unpaid?.nextAttemptDate ?? null, attempts: unpaid?.automaticAttempts ?? 0, maxAttempts: 3,
        suspendedAt: s?.suspendedAt ?? null, graceUntil: s?.graceUntil ?? null, nextBillingDate: s?.nextBillingDate ?? null,
        unresolvedAttemptId: unpaid?.attempts.find(a => ["SUBMITTED", "PENDING", "UNKNOWN"].includes(a.status))?.id ?? null,
        invoices: invoices.map(({ attempts, ...i }) => i) },
      usage: { portfolio: { known: true, limit: quota.limit, used: quota.used, reserved: quota.reserved, remaining: quota.remaining, periodEnd: quota.periodEnd },
        instagram, qr: { known: true, available: qr.available } },
      capabilities: { canCancel: bank ? !s?.cancelAtPeriodEnd : premium && state !== "CANCELED_PENDING_EXPIRY" && local,
        canReactivate: !card.blocked && premium && state === "CANCELED_PENDING_EXPIRY" && (local || bank && s?.status === "ACTIVE"),
        canChangeAmount: !card.blocked && bank && premium && s?.status === "ACTIVE", canUpdatePaymentMethod: bank && state === "SUSPENDED", canDeleteCard: card.canDeleteCard,
        providerConnected: bank, generatorConnected: Boolean(generatorReady), canTestRecurring: canReviewSandboxRenewal(account.email) },
      prices: { premiumMinimumCents: premiumMonthlyAmounts[0], extraExportCents: portfolioPrices.extraExportCents, instagramPackCents: 490, currency: "EUR" },
      limitations: bank ? ["Kartične podatke obrađuje AllSecure; puni broj kartice i CVV se ne čuvaju u ArtBoardu.", ...(!generatorReady ? ["Instagram potrosnja trenutno nije dostupna."] : [])]
        : ["Promjena iznosa i kartice dostupna je za AllSecure pretplate.", ...(!generatorReady ? ["Instagram potrosnja trenutno nije dostupna."] : [])],
    };
    }, { isolationLevel: "RepeatableRead", maxWait: 10_000, timeout: 15_000 });
  }
}
