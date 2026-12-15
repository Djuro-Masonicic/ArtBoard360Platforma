import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import merchant from "../../config/payment-merchant.json";
import type { PaymentReceipt, PaymentReceiptProduct } from "./payment-receipt.types";
import { sanitizeAllSecureJson } from "./allsecure-log-sanitizer";
import { paymentResultDescription } from "./payment-result-description";
export type { PaymentReceipt, PaymentReceiptProduct } from "./payment-receipt.types";

type Reader = Pick<Prisma.TransactionClient, "allSecureLog" | "portfolioPurchase" | "subscriptionPaymentAttempt">;
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const digits = (value: unknown, count: number) => typeof value === "string" && new RegExp(`^\\d{${count}}$`).test(value) ? value : null;
const product = (value: unknown): PaymentReceiptProduct | null => typeof value === "string" && ["PORTFOLIO", "CV", "GENERATOR_PACK", "PREMIUM"].includes(value) ? value as PaymentReceiptProduct : null;
const transactionId = (value: unknown) => typeof value === "string" && /^[a-z0-9._:-]{1,200}$/i.test(value) && !/^\d{13,19}$/.test(value) ? value : null;
const authorization = (value: unknown) => {
  if (typeof value !== "string") return null;
  const text = value.trim();
  // The bank requires the first six characters, even when a connector appends
  // a suffix. Reject possible PANs rather than turning them into an auth code.
  return text.length <= 256 && !/^(?:\d[ -]?){12,18}\d$/.test(text) && /^[a-z0-9]{6}$/i.test(text.slice(0, 6)) ? text.slice(0, 6) : null;
};
const responseCode = (value: unknown) => {
  const code = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  return typeof code === "string" && /^[a-z0-9][a-z0-9_.:-]{0,63}$/i.test(code) && !/^\d{13,19}$/.test(code) ? code : null;
};
const description = (value: unknown) => {
  if (typeof value !== "string") return null;
  const safe = value.replace(/<[^>]*>/g, " ").replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
  return safe || null;
};
function resultDetails(raw: unknown) {
  // Provider text is untrusted and may echo credentials. Apply the same masks
  // as audit logs before projecting only the public result code/description.
  const data = object(sanitizeAllSecureJson(raw, [env.allsecureApiKey, env.allsecureApiUsername, env.allsecureApiPassword,
    env.allsecureSharedSecret, env.adminAuthSecret].filter((item): item is string => typeof item === "string")));
  const errorContainer = object(data.errors);
  const errorValue = Array.isArray(data.errors) ? data.errors : errorContainer.error ?? data.errors ?? data.error;
  const errors = (Array.isArray(errorValue) ? errorValue : errorValue ? [errorValue] : []).slice(0, 10).map(object);
  const result = object(data.result);
  const code = [data.responseCode, data.errorCode, data.code, ...errors.flatMap(error => [error.code, error.errorCode]),
    result.code, data.adapterCode, ...errors.map(error => error.adapterCode),
    typeof data.result === "string" ? data.result : null, data.transactionStatus].map(responseCode).find(Boolean) ?? null;
  const messages = [data.responseDescription, data.errorMessage, data.message, result.description, ...errors.flatMap(error => [error.message, error.errorMessage, error.adapterMessage]), data.adapterMessage]
    .map(description).filter((value): value is string => Boolean(value));
  return { responseCode: code, responseDescription: description([...new Set(messages)].join(" · ")) };
}

// Call only after signature/authenticated status validation AND matching the
// expected order, gateway UUID, amount and currency. Never store raw returnData.
export function buildPaymentReceipt(raw: unknown, orderId: string, status: "PAID" | "FAILED", amountCents: number, now: Date, service: PaymentReceiptProduct): PaymentReceipt {
  const data = object(raw), returned = object(data.returnData), extra = object(data.extraData);
  // Postbacks use flat cardData; authenticated status responses can nest it.
  const card = Object.keys(object(returned.creditcardData)).length ? object(returned.creditcardData)
    : Object.keys(object(returned.cardData)).length ? object(returned.cardData) : returned;
  const brandValue = card.type ?? card.paymentBrand ?? data.paymentBrand;
  const brand = typeof brandValue === "string" ? brandValue.toLowerCase() : "";
  const outcome = resultDetails(raw);
  return { orderId, status, amountCents, currency: "EUR", receivedAt: now.toISOString(),
    product: service, transactionId: transactionId(data.uuid), first6: digits(card.firstSixDigits, 6),
    cardBrand: ["visa", "mastercard", "maestro"].includes(brand) ? brand : null,
    last4: digits(card.lastFourDigits ?? card.last4Digits ?? data.last4Digits, 4),
    authorizationCode: status === "PAID" ? [extra.authCode, extra.ConnectorTxID3, object(data.resultDetails).ConnectorTxID3]
      .map(authorization).find(Boolean) ?? null : null,
    responseCode: outcome.responseCode,
    responseDescription: paymentResultDescription({ status, ...outcome }),
    sandbox: env.allsecureSandboxEnabled, merchantName: merchant.legalName,
    merchantAddress: merchant.address, merchantTaxId: merchant.taxId };
}

export async function storePaymentReceipt(reader: Pick<Reader, "allSecureLog">, receipt: PaymentReceipt, gatewayTransactionId: string,
  identity: { purchaseId?: string; artistAccountId?: string | null }) {
  // Same database transaction as settlement. A rollback cannot leave a receipt
  // claiming that payment succeeded. Existing settlement locks prevent duplicates.
  await reader.allSecureLog.create({ data: { ...identity, correlationId: randomUUID(),
    environment: env.appEnv, sandbox: receipt.sandbox, direction: "INTERNAL",
    operation: "PAYMENT_RECEIPT", stage: "VERIFIED", gatewayTransactionId,
    amountCents: receipt.amountCents, currency: "EUR", product: receipt.product, statusAfter: receipt.status,
    metadata: receipt as unknown as Prisma.InputJsonObject } });
}

export async function readPaymentReceipt(reader: Reader, identity: { purchaseId: string } | { orderId: string; artistAccountId: string }): Promise<PaymentReceipt | null> {
  const row = await reader.allSecureLog.findFirst({ where: { operation: "PAYMENT_RECEIPT", stage: "VERIFIED",
    ...("purchaseId" in identity ? { purchaseId: identity.purchaseId } : {
      artistAccountId: identity.artistAccountId, metadata: { path: ["orderId"], equals: identity.orderId },
    }) }, orderBy: { createdAt: "desc" }, select: { metadata: true, gatewayTransactionId: true } });
  if (!row) return readLegacyReceipt(reader, identity);
  const data = object(row.metadata), orderId = "purchaseId" in identity ? identity.purchaseId : identity.orderId;
  if (data.orderId !== orderId || !["PAID", "FAILED"].includes(String(data.status)) || data.currency !== "EUR" ||
    !Number.isSafeInteger(data.amountCents) || Number(data.amountCents) < 0 || typeof data.receivedAt !== "string" || !Number.isFinite(Date.parse(data.receivedAt))) return null;
  // Explicit projection; never expose the operational log or future added fields.
  return { orderId, status: data.status as "PAID" | "FAILED", amountCents: data.amountCents as number, currency: "EUR",
    receivedAt: data.receivedAt, cardBrand: typeof data.cardBrand === "string" && ["visa", "mastercard", "maestro"].includes(data.cardBrand) ? data.cardBrand : null,
    product: product(data.product) ?? (await readLegacyReceipt(reader, identity))?.product ?? null,
    transactionId: transactionId(data.transactionId) ?? transactionId(row.gatewayTransactionId), first6: digits(data.first6, 6),
    last4: digits(data.last4, 4),
    authorizationCode: data.status === "PAID" ? authorization(data.authorizationCode) : null,
    responseCode: responseCode(data.responseCode),
    responseDescription: paymentResultDescription({ status: data.status as "PAID" | "FAILED", responseCode: responseCode(data.responseCode),
      responseDescription: resultDetails({ message: data.responseDescription }).responseDescription }),
    sandbox: data.sandbox === true, merchantName: typeof data.merchantName === "string" ? data.merchantName : merchant.legalName,
    merchantAddress: typeof data.merchantAddress === "string" ? data.merchantAddress : merchant.address,
    merchantTaxId: typeof data.merchantTaxId === "string" ? data.merchantTaxId : merchant.taxId };
}

// Old paid orders still have an authoritative settlement and gateway reference.
// Read those facts without inventing card details or changing/sending a payment.
async function readLegacyReceipt(reader: Reader, identity: { purchaseId: string } | { orderId: string; artistAccountId: string }): Promise<PaymentReceipt | null> {
  let known: { orderId: string; product: PaymentReceiptProduct | null; transactionId: string; amountCents: number; receivedAt: Date };
  if ("purchaseId" in identity) {
    const p = await reader.portfolioPurchase.findUnique({ where: { id: identity.purchaseId }, select: {
      id: true, product: true, status: true, provider: true, providerPaymentRef: true, amountCents: true, currency: true, paidAt: true,
    } });
    if (!p || p.provider !== "allsecure" || p.status !== "PAID" || p.currency !== "EUR" || !p.paidAt || !p.providerPaymentRef) return null;
    known = { orderId: p.id, product: product(p.product), transactionId: p.providerPaymentRef, amountCents: p.amountCents, receivedAt: p.paidAt };
  } else {
    const a = await reader.subscriptionPaymentAttempt.findFirst({ where: { id: identity.orderId, invoice: { subscription: { artistAccountId: identity.artistAccountId } } },
      include: { invoice: { include: { subscription: true } } } });
    if (!a || a.status !== "SUCCEEDED" || !a.settledAt || !a.gatewayTransactionId || a.invoice.currency !== "EUR" || a.invoice.subscription.provider !== "allsecure") return null;
    known = { orderId: a.id, product: "PREMIUM", transactionId: a.gatewayTransactionId, amountCents: a.invoice.amountCents, receivedAt: a.settledAt };
  }
  const evidence = await reader.allSecureLog.findFirst({ where: {
    ...("purchaseId" in identity ? { purchaseId: identity.purchaseId } : { artistAccountId: identity.artistAccountId }),
    gatewayTransactionId: known.transactionId, stage: "APPLIED", statusAfter: { in: ["PAID", "SUCCEEDED"] },
    operation: { in: ["WEBHOOK", "PREMIUM_SETTLEMENT"] },
  }, orderBy: { createdAt: "desc" }, select: { sandbox: true } });
  if (!evidence) return null;
  return { ...known, receivedAt: known.receivedAt.toISOString(), status: "PAID", currency: "EUR", sandbox: evidence.sandbox,
    first6: null, last4: null, cardBrand: null, authorizationCode: null, responseCode: null, responseDescription: null,
    merchantName: merchant.legalName, merchantAddress: merchant.address, merchantTaxId: merchant.taxId };
}
