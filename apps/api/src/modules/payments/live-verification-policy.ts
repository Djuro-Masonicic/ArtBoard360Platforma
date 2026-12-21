import { ForbiddenException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { ALLSECURE_LIVE_ORIGIN, LIVE_VERIFICATION_AMOUNT_CENTS } from "../../config/allsecure-live-verification";

export const liveMarkerWhere = (id: string) => ({ correlationId: id, operation: "LIVE_VERIFICATION", stage: "RESERVED", sandbox: false });
export async function requireLiveReviewer(tx: Prisma.TransactionClient, owner: string) {
  const account = await tx.artistAccount.findUnique({ where: { id: owner }, select: { id: true, email: true, isActive: true, name: true } });
  if (!env.allsecureLiveVerificationEnabled || !account?.isActive || !env.allsecureLiveVerificationEmails.includes(account.email.toLowerCase())) {
    throw new ForbiddenException("LIVE provjera nije dostupna ovom nalogu.");
  }
  return account;
}
export async function reserveLiveVerification(tx: Prisma.TransactionClient, id: string, owner: string, kind: "PREMIUM" | "GENERATOR_PACK" | "RECURRING") {
  await requireLiveReviewer(tx, owner);
  await tx.allSecureLog.create({ data: { ...liveMarkerWhere(id), environment: env.appEnv, direction: "INTERNAL", artistAccountId: owner,
    product: kind === "GENERATOR_PACK" ? kind : "PREMIUM", amountCents: LIVE_VERIFICATION_AMOUNT_CENTS, currency: "EUR", metadata: { kind, origin: ALLSECURE_LIVE_ORIGIN } } });
}
export async function requireLiveMarker(tx: Prisma.TransactionClient, id: string, owner?: string) {
  const marker = await tx.allSecureLog.findFirst({ where: { ...liveMarkerWhere(id), ...(owner ? { artistAccountId: owner } : {}) } });
  if (!marker?.artistAccountId || marker.amountCents !== LIVE_VERIFICATION_AMOUNT_CENTS || marker.currency !== "EUR" ||
      (marker.metadata as Record<string, unknown> | null)?.origin !== ALLSECURE_LIVE_ORIGIN) throw new ForbiddenException("Transakcija nije pripremljena za LIVE provjeru.");
  await requireLiveReviewer(tx, marker.artistAccountId);
  return marker;
}
export async function requireLiveRegistration(tx: Prisma.TransactionClient, owner: string, reference: string) {
  const initial = await tx.subscriptionPaymentAttempt.findFirst({ where: { kind: "INITIAL", status: "SUCCEEDED", gatewayTransactionId: reference,
    invoice: { amountCents: LIVE_VERIFICATION_AMOUNT_CENTS, subscription: { artistAccountId: owner } } } });
  if (!initial) throw new ForbiddenException("Za LIVE provjeru potrebna je nova potvrđena LIVE kartica.");
  await requireLiveMarker(tx, initial.id, owner);
  return initial;
}
