import { createHash } from "node:crypto";
import type { ArtistSubscription, Prisma, SubscriptionCardRemoval } from "@prisma/client";
import { readPaymentReceipt } from "./payment-receipt";

export const pendingCardRemoval = ["SUBMITTED", "PENDING", "UNKNOWN"];
export const premiumCardId = (s: Pick<ArtistSubscription, "id" | "registeredTransactionId">) =>
  createHash("sha256").update(s.id + ":" + s.registeredTransactionId).digest("hex");

// Stable across workers/restarts, separate from every user-requested operation.
export function expiredCardRemovalKey(s: Pick<ArtistSubscription, "id" | "registeredTransactionId">) {
  const hex = createHash("sha256").update("expired-premium-card:" + s.id + ":" + s.registeredTransactionId).digest("hex");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-${((parseInt(hex[16]!,16)&3)|8).toString(16)}${hex.slice(17,20)}-${hex.slice(20,32)}`;
}

export function publicCardRemoval(r: SubscriptionCardRemoval) {
  return { id: r.operationKey, status: r.status, requestedAt: r.submittedAt.toISOString(),
    confirmedAt: r.status === "SUCCEEDED" ? r.settledAt?.toISOString() ?? null : null, errorCode: r.errorCode };
}

export async function cardRenewalBlocked(tx: Prisma.TransactionClient, s: Pick<ArtistSubscription, "id" | "registeredTransactionId">) {
  if (!s.registeredTransactionId) return true;
  return Boolean(await tx.subscriptionCardRemoval.findFirst({ where: { subscriptionId: s.id, referenceUuid: s.registeredTransactionId,
    status: { in: [...pendingCardRemoval, "SUCCEEDED"] } }, select: { id: true } }));
}

export async function premiumCardSummary(tx: Prisma.TransactionClient, s: ArtistSubscription | null) {
  if (!s || s.provider !== "allsecure" || !s.registeredTransactionId) return { paymentMethod: null, cardRemoval: null, canDeleteCard: false, blocked: false };
  const where = { subscriptionId: s.id, referenceUuid: s.registeredTransactionId };
  // A confirmed deletion dominates any older failed/late operation on this registration.
  const removal = await tx.subscriptionCardRemoval.findFirst({ where: { ...where, status: "SUCCEEDED" }, orderBy: { submittedAt: "desc" } })
    ?? await tx.subscriptionCardRemoval.findFirst({ where, orderBy: { submittedAt: "desc" } });
  const blocked = Boolean(removal && removal.status !== "FAILED");
  if (removal?.status === "SUCCEEDED") return { paymentMethod: null, cardRemoval: publicCardRemoval(removal), canDeleteCard: false, blocked: true };
  const initial = await tx.subscriptionPaymentAttempt.findFirst({ where: { invoice: { subscriptionId: s.id }, kind: "INITIAL", status: "SUCCEEDED",
    gatewayTransactionId: s.registeredTransactionId }, select: { id: true } });
  const receipt = initial ? await readPaymentReceipt(tx, { orderId: initial.id, artistAccountId: s.artistAccountId }) : null;
  const charging = await tx.subscriptionPaymentAttempt.count({ where: { invoice: { subscriptionId: s.id }, status: { in: ["SUBMITTED", "PENDING", "UNKNOWN"] } } });
  return { paymentMethod: { id: premiumCardId(s), brand: receipt?.cardBrand ?? null, first6: receipt?.first6 ?? null, last4: receipt?.last4 ?? null },
    cardRemoval: removal ? publicCardRemoval(removal) : null, canDeleteCard: !blocked && charging === 0, blocked };
}
