// Recover a missing receipt for an already-paid sandbox order. Default: check
// only. --write saves receipt metadata; it never debits, changes access or mails.
import "reflect-metadata";
import { env } from "../src/config/env";
import { PrismaService } from "../src/prisma/prisma.service";
import { createAllSecureSignature } from "../src/modules/payments/allsecure-signature";
import { parseAllSecureWebhookPayload } from "../src/modules/payments/allsecure-webhook-payload";
import { buildPaymentReceipt, storePaymentReceipt, type PaymentReceiptProduct } from "../src/modules/payments/payment-receipt";

const id = process.argv.find(value => /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value));
const write = process.argv.includes("--write");
async function main() {
  if (!id || !env.allsecureSandboxEnabled || env.allsecureApiOrigin !== "https://asxgw.paymentsandbox.cloud") throw Error("Sandbox order ID required");
  if (!env.allsecureApiKey || !env.allsecureApiUsername || !env.allsecureApiPassword || !env.allsecureSharedSecret) throw Error("Sandbox configuration required");
  const db = new PrismaService();
  try {
    const p = await db.portfolioPurchase.findUnique({ where: { id }, select: {
      id: true, status: true, provider: true, providerOrderRef: true, providerPaymentRef: true,
      product: true, amountCents: true, currency: true, paidAt: true,
    } });
    if (!p || p.status !== "PAID" || p.provider !== "allsecure" || !p.providerOrderRef || !p.providerPaymentRef || !p.paidAt || !["PORTFOLIO", "CV", "GENERATOR_PACK"].includes(p.product)) throw Error("Already-paid AllSecure order required");
    const evidence = await db.allSecureLog.findFirst({ where: { purchaseId: id, operation: "WEBHOOK", stage: "APPLIED", signatureVerified: true, statusAfter: "PAID", gatewayTransactionId: p.providerPaymentRef }, select: { sandbox: true } });
    if (!evidence?.sandbox) throw Error("Verified sandbox settlement required");
    const uri = `/api/v3/status/${encodeURIComponent(env.allsecureApiKey)}/getByMerchantTransactionId/${encodeURIComponent(p.providerOrderRef)}`;
    const date = new Date().toUTCString(), contentType = "application/json; charset=utf-8";
    const response = await fetch(new URL(uri, env.allsecureApiOrigin), { method: "GET", redirect: "error", signal: AbortSignal.timeout(15000), headers: {
      "Content-Type": contentType, Date: date,
      Authorization: `Basic ${Buffer.from(`${env.allsecureApiUsername}:${env.allsecureApiPassword}`).toString("base64")}`,
      "X-Signature": createAllSecureSignature({ method: "GET", requestUri: uri, body: "", contentType, date, sharedSecret: env.allsecureSharedSecret }),
    } });
    const raw = await response.json() as Record<string, unknown>;
    if (!response.ok || raw.success !== true || raw.transactionStatus !== "SUCCESS") throw Error("Authenticated paid status required");
    const verified = parseAllSecureWebhookPayload({ ...raw, result: "OK", transactionType: String(raw.transactionType).toUpperCase() });
    if (verified.merchantTransactionId !== p.providerOrderRef || verified.uuid !== p.providerPaymentRef || verified.amountCents !== p.amountCents || verified.currency !== p.currency || verified.transactionType !== "DEBIT") throw Error("Gateway status must match the stored settlement");
    const receipt = buildPaymentReceipt(raw, p.id, "PAID", p.amountCents, p.paidAt, p.product as PaymentReceiptProduct);
    let saved = false;
    if (write) await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "PortfolioPurchase" WHERE id=${id}::uuid FOR UPDATE`;
      const current = await tx.portfolioPurchase.findUniqueOrThrow({ where: { id } });
      if (current.status !== "PAID" || current.provider !== "allsecure" || current.providerPaymentRef !== verified.uuid || current.amountCents !== verified.amountCents || current.currency !== verified.currency) throw Error("Settlement changed");
      const existing = await tx.allSecureLog.findFirst({ where: { purchaseId: id, operation: "PAYMENT_RECEIPT", stage: "VERIFIED" }, select: { id: true } });
      if (!existing) { await storePaymentReceipt(tx, receipt, verified.uuid, { purchaseId: id }); saved = true; }
    });
    console.log(JSON.stringify({ purchaseId: id, checked: true, saved, amountCents: receipt.amountCents, cardDetailsAvailable: Boolean(receipt.cardBrand && receipt.first6 && receipt.last4), authorizationCodeAvailable: Boolean(receipt.authorizationCode), paymentSent: false, mailSent: false }));
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error("Receipt recovery failed. No payment or email was sent."); process.exitCode = 1; });
