import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { canReviewSandboxRenewal } from "./premium-sandbox-review";
import { cardRenewalBlocked } from "./premium-card-registration";
import { hasPremiumAccess, isManagedRecurring } from "../artist-subscriptions/subscription-access";
import { afterBillingTime, atBillingTime, dateLabel, localDate } from "./billing-calendar";

export type DueTestBackup = {
  version: 1; accountId: string; subscriptionId: string; email: string; capturedAt: string; revision: string;
  before: { currentPeriodStart: string; currentPeriodEnd: string; nextBillingDate: string; renewalAnchorDay: number };
  after: { currentPeriodStart: string; currentPeriodEnd: string; nextBillingDate: string; renewalAnchorDay: number };
};

// This helper changes only an explicitly selected review account's simulated
// cycle. It has no gateway/mail dependency and never rewrites paid invoices.
export async function prepareSandboxDueTest(prisma: PrismaClient, email: string, options: {
  now: Date; apply?: boolean; saveBackup?: (backup: DueTestBackup) => Promise<void>;
}) {
  email = email.trim().toLowerCase();
  if (!canReviewSandboxRenewal(email)) throw Error("SANDBOX_REVIEW_ACCOUNT_REQUIRED");
  const now = options.now, today = localDate(now), dueAt = atBillingTime(today);
  return prisma.$transaction(async tx => {
    if (!options.apply) await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
    const account = await tx.artistAccount.findUnique({ where: { email }, select: { id: true, isActive: true } });
    if (!account?.isActive) throw Error("ACTIVE_TEST_ACCOUNT_REQUIRED");
    if (options.apply) await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`portfolio-quota:${account.id}`},0))`;
    if (options.apply && !(await tx.artistAccount.findUnique({ where: { id: account.id }, select: { isActive: true } }))?.isActive) throw Error("ACTIVE_TEST_ACCOUNT_REQUIRED");
    const s = await tx.artistSubscription.findUnique({ where: { artistAccountId: account.id } });
    if (!s || !isManagedRecurring(s) || s.plan !== "PLATINUM" || s.status !== "ACTIVE" || s.cancelAtPeriodEnd || s.suspendedAt ||
      !s.currentPeriodEnd || !s.nextBillingDate || !s.renewalAnchorDay || !s.monthlyAmountCents) throw Error("ACTIVE_RECURRING_SUBSCRIPTION_REQUIRED");
    if (await cardRenewalBlocked(tx, s)) throw Error("REGISTERED_CARD_REQUIRED");
    const initial = await tx.subscriptionPaymentAttempt.findFirst({ where: { invoice: { subscriptionId: s.id },
      kind: "INITIAL", status: "SUCCEEDED", gatewayTransactionId: s.registeredTransactionId } });
    if (!initial) throw Error("CONFIRMED_INITIAL_PAYMENT_REQUIRED");
    const activeAttempts = await tx.subscriptionPaymentAttempt.count({ where: { invoice: { subscriptionId: s.id }, status: { in: ["CREATED", "SUBMITTED", "PENDING", "UNKNOWN"] } } });
    const unpaidInvoices = await tx.subscriptionInvoice.count({ where: { subscriptionId: s.id, status: { in: ["OPEN", "ACTION_REQUIRED", "EXHAUSTED"] } } });
    if (activeAttempts || unpaidInvoices) throw Error("UNFINISHED_BILLING_MUST_BE_RESOLVED");
    if (await tx.subscriptionInvoice.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: s.id, periodStart: dueAt } }, select: { id: true } })) throw Error("TODAYS_BILLING_TEST_ALREADY_EXISTS");
    const otherDue = await tx.artistSubscription.count({ where: { id: { not: s.id }, provider: "allsecure", cancelAtPeriodEnd: false,
      suspendedAt: null, nextBillingDate: { lte: dateLabel(today) } } });
    const unresolved = await tx.subscriptionPaymentAttempt.count({ where: { status: { in: ["SUBMITTED", "PENDING", "UNKNOWN"] } } });
    if (otherDue || unresolved) throw Error("OTHER_BILLING_WORK_REQUIRES_REVIEW");
    const alreadyDue = s.nextBillingDate <= dateLabel(today) && s.currentPeriodEnd.getTime() === dueAt.getTime();
    if (!alreadyDue && !hasPremiumAccess(s, now)) throw Error("CURRENT_PAID_PERIOD_REQUIRED");
    const previous = dateLabel(today), anchor = Number(today.slice(-2));
    previous.setUTCDate(1); previous.setUTCMonth(previous.getUTCMonth() - 1);
    const last = new Date(Date.UTC(previous.getUTCFullYear(), previous.getUTCMonth() + 1, 0)).getUTCDate();
    previous.setUTCDate(Math.min(anchor, last));
    const after = { currentPeriodStart: atBillingTime(previous.toISOString().slice(0,10)), currentPeriodEnd: dueAt,
      nextBillingDate: dateLabel(today), renewalAnchorDay: anchor };
    const result = { email, amountCents: s.pendingAmountCents ?? s.monthlyAmountCents, currency: "EUR", date: today,
      previousAccessUntil: s.currentPeriodEnd.toISOString(), dueAt: dueAt.toISOString(),
      otherDue, unresolved, alreadyDue, readyToRunNow: afterBillingTime(now), applied: false };
    if (!options.apply || alreadyDue) return result;
    if (!afterBillingTime(now)) throw Error("PREPARATION_AVAILABLE_AFTER_1830");
    if (!options.saveBackup) throw Error("BACKUP_WRITER_REQUIRED");
    const backup: DueTestBackup = { version: 1, accountId: account.id, subscriptionId: s.id, email, capturedAt: now.toISOString(), revision: s.updatedAt.toISOString(),
      before: { currentPeriodStart: s.currentPeriodStart.toISOString(), currentPeriodEnd: s.currentPeriodEnd.toISOString(),
        nextBillingDate: s.nextBillingDate.toISOString(), renewalAnchorDay: s.renewalAnchorDay },
      after: { ...after, currentPeriodStart: after.currentPeriodStart.toISOString(), currentPeriodEnd: after.currentPeriodEnd.toISOString(), nextBillingDate: after.nextBillingDate.toISOString() } };
    await options.saveBackup(backup); // A failed backup rolls back without changing dates.
    await tx.artistSubscription.update({ where: { id: s.id }, data: after });
    await tx.allSecureLog.create({ data: { correlationId: randomUUID(), environment: "staging", sandbox: true, direction: "INTERNAL",
      operation: "PREMIUM_SANDBOX_TEST", stage: "DUE_PREPARED", artistAccountId: account.id, product: "PREMIUM", amountCents: result.amountCents, currency: "EUR",
      metadata: { source: "EXPLICIT_PREPARATION_CLI", date: today, before: backup.before, after: backup.after } } });
    return { ...result, applied: true };
  }, { maxWait: 10000, timeout: 20000 });
}
