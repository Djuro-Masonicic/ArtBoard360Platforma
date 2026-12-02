type RecurringIdentity = { provider?: string | null; registeredTransactionId?: string | null; nextBillingDate?: Date | null; providerSubscriptionId?: string | null; recurringConsentVersion?: string | null };
type Subscription = RecurringIdentity & { plan: string; status: string; currentPeriodStart: Date; currentPeriodEnd: Date | null; cancelAtPeriodEnd?: boolean; canceledAt?: Date | null; graceUntil?: Date | null; suspendedAt?: Date | null };
export function isManagedRecurring(s: RecurringIdentity | null | undefined) {
  return Boolean(s?.provider === "allsecure" && s.registeredTransactionId && s.nextBillingDate && !s.providerSubscriptionId && s.recurringConsentVersion === "premium-monthly-v1");
}
export type SubscriptionState = "ACTIVE" | "CANCELED_PENDING_EXPIRY" | "PAYMENT_FAILED" | "EXPIRED" | "FREE" | "SUSPENDED";
export function canManageLocalSubscription(s: { provider: string | null; providerCustomerId: string | null; providerSubscriptionId: string | null } | null) {
  return Boolean(s && !s.providerCustomerId && ((!s.provider || s.provider === "demo-card") && !s.providerSubscriptionId || s.provider === 'mock' && /^mock-[a-f0-9-]{36}$/i.test(s.providerSubscriptionId ?? '')));
}
export function hasPremiumAccess(s: Subscription | null | undefined, now = new Date()) {
  return Boolean(s && s.plan === "PLATINUM" && ["ACTIVE", "PAST_DUE", "CANCELED"].includes(s.status) && s.currentPeriodStart <= now && !s.suspendedAt && s.currentPeriodEnd && (s.currentPeriodEnd > now || s.status === "PAST_DUE" && !s.cancelAtPeriodEnd && s.graceUntil && s.graceUntil > now));
}
export function subscriptionState(s: Subscription | null | undefined, now = new Date()): SubscriptionState {
  if (s?.suspendedAt || s && isManagedRecurring(s) && s.status === "PAST_DUE" && s.currentPeriodEnd && s.currentPeriodEnd <= now && (!s.graceUntil || s.graceUntil <= now)) return "SUSPENDED";
  if (hasPremiumAccess(s, now)) {
    if (s!.cancelAtPeriodEnd || s!.status === "CANCELED") return "CANCELED_PENDING_EXPIRY";
    return s!.status === "PAST_DUE" ? "PAYMENT_FAILED" : "ACTIVE";
  }
  return s && (s.plan === "PLATINUM" || s.status === "EXPIRED" || s.canceledAt) ? "EXPIRED" : "FREE";
}
export function subscriptionQuotaWindow(s: Subscription | null, now = new Date()) {
  if (!s || !hasPremiumAccess(s, now)) return null;
  if (isManagedRecurring(s)) return { start: s.currentPeriodStart, end: s.currentPeriodEnd! };
  const anchor = s.currentPeriodStart;
  const at = (months: number) => {
    const result = new Date(anchor); result.setUTCDate(1); result.setUTCMonth(anchor.getUTCMonth() + months);
    const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
    result.setUTCDate(Math.min(anchor.getUTCDate(), last)); return result;
  };
  let months = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + now.getUTCMonth() - anchor.getUTCMonth();
  if (at(months) > now) months--;
  const end = at(months + 1);
  return { start: at(months), end: end < s.currentPeriodEnd! ? end : s.currentPeriodEnd! };
}
