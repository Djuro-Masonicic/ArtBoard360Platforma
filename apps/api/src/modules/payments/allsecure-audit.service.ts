import { HttpException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { PrismaService } from "../../prisma/prisma.service";

type Identity = Pick<Prisma.AllSecureLogUncheckedCreateInput,
  "purchaseId" | "artistAccountId" | "artistId" | "artistName" | "artistEmail" |
  "buyerEmail" | "portfolioId" | "product" | "amountCents" | "currency">;
type AuditContext = { correlationId: string; inboundId?: string; identity: Identity; signatureVerified?: boolean; token?: string };
type Event = Omit<Prisma.AllSecureLogUncheckedCreateInput, "id" | "createdAt" | "environment" | "sandbox" | "correlationId"> & { correlationId?: string };

const fields = new Set([
  "merchantTransactionId", "uuid", "amount", "currency", "transactionType", "result",
  "transactionIndicator", "withRegister", "description", "customer", "email",
  "success", "returnType", "errors", "errorCode", "code", "adapterCode",
  "callbackUrl", "successUrl", "cancelUrl", "errorUrl", "redirectUrl",
  "consent", "termsVersion",
]);
const urlFields = new Set(["callbackUrl", "successUrl", "cancelUrl", "errorUrl", "redirectUrl"]);
export const isAuditUuid = (value: unknown): value is string => typeof value === "string" && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value);

@Injectable()
export class AllSecureAuditService {
  readonly context = new AsyncLocalStorage<AuditContext>();
  private readonly logger = new Logger(AllSecureAuditService.name);
  constructor(private readonly prisma: PrismaService) {}

  correlationId() { return this.context.getStore()?.correlationId ?? randomUUID(); }
  run<T>(work: () => T): T {
    return this.context.getStore() ? work() : this.context.run({ correlationId: randomUUID(), identity: {} }, work);
  }
  setToken(token: unknown) { const state = this.context.getStore(); if (state && typeof token === "string") state.token = token; }
  markSignature(valid: boolean) { const state = this.context.getStore(); if (state) state.signatureVerified = valid; }

  text(value: string, maximum = 500): string {
    let text = value.slice(0, maximum);
    // An allowlist is the primary control; these replacements additionally
    // remove known credentials/tokens if echoed inside an otherwise safe field.
    for (const secret of [this.context.getStore()?.token, env.allsecureApiKey,
      env.allsecureApiUsername, env.allsecureApiPassword, env.allsecureSharedSecret, env.adminAuthSecret]) {
      if (secret && secret.length >= 4) text = text.split(secret).join("[REDACTED]");
    }
    return text.replace(/\b(?:\d[ -]?){12,18}\d\b/g, "[REDACTED_CARD]").replace(/[\r\n\x00-\x1f]/g, " ");
  }

  safeUrl(value: unknown, redirect = false): string | null {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
      if (redirect) return this.text(url.origin + "/[REDACTED_PATH_AND_QUERY]");
      const path = url.pathname === "/payments/allsecure/webhook" || url.pathname === "/pretplata/placanje"
        ? url.pathname : "/[REDACTED_PATH]";
      // Return/query/fragment data can contain capabilities. Never persist it.
      return this.text(url.origin + path);
    } catch { return null; }
  }

  payload(value: unknown, depth = 0, budget = { nodes: 200 }): Prisma.InputJsonValue {
    if (--budget.nodes < 0) return "[OMITTED_LIMIT]";
    if (depth > 4) return "[OMITTED_DEPTH]";
    if (Array.isArray(value)) return value.slice(0, 20).map(item => this.payload(item, depth + 1, budget));
    if (!value || typeof value !== "object") return "[OMITTED_NON_OBJECT]";
    const out: Record<string, Prisma.InputJsonValue> = {};
    let omitted = 0;
    for (const [key, item] of Object.entries(value)) {
      if (!fields.has(key)) { omitted++; continue; }
      if (urlFields.has(key)) { out[key] = this.safeUrl(item, key === "redirectUrl") ?? "[INVALID_OR_REDACTED_URL]"; continue; }
      if (typeof item === "boolean") out[key] = item;
      else if (typeof item === "number" && Number.isFinite(item)) out[key] = item;
      else if (typeof item === "string") out[key] = this.text(item);
      else if (item && typeof item === "object") out[key] = this.payload(item, depth + 1, budget);
    }
    if (omitted) out.omittedFields = omitted;
    return out;
  }

  async bindPurchase(id: string) {
    const state = this.context.getStore();
    if (!state) return;
    const purchase = await this.prisma.portfolioPurchase.findUnique({ where: { id }, select: {
      id: true, artistAccountId: true, portfolioId: true, product: true, amountCents: true, currency: true, buyerEmail: true,
      artistAccount: { select: { artistId: true, email: true, artist: { select: { name: true } } } },
      snapshot: true,
    } });
    if (!purchase) return;
    const snapshot = purchase.snapshot && typeof purchase.snapshot === "object" && !Array.isArray(purchase.snapshot) ? purchase.snapshot : {};
    state.identity = {
      purchaseId: purchase.id, artistAccountId: purchase.artistAccountId, portfolioId: purchase.portfolioId,
      artistId: purchase.artistAccount?.artistId ?? null,
      artistName: purchase.artistAccount?.artist.name ? this.text(purchase.artistAccount.artist.name) : typeof snapshot.artistName === "string" ? this.text(snapshot.artistName) : null,
      artistEmail: purchase.artistAccount?.email ? this.text(purchase.artistAccount.email) : null,
      buyerEmail: purchase.buyerEmail ? this.text(purchase.buyerEmail) : null,
      product: purchase.product, amountCents: purchase.amountCents, currency: purchase.currency,
    };
    // Enrich only after authorization/verified matching, never from a client owner ID.
    if (state.inboundId) await this.prisma.allSecureLog.update({ where: { id: state.inboundId }, data: state.identity });
  }

  async bindSubscriptionAttempt(id: string) {
    const state = this.context.getStore(); if (!state) return;
    const attempt = await this.prisma.subscriptionPaymentAttempt.findUnique({ where: { id }, include: { invoice: { include: { subscription: { include: { artistAccount: { include: { artist: { select: { name: true } } } } } } } } } });
    if (!attempt) return;
    const a = attempt.invoice.subscription.artistAccount;
    state.identity = { purchaseId: null, portfolioId: null, product: "PREMIUM", artistAccountId: a.id, artistId: a.artistId,
      artistName: this.text(a.artist.name), artistEmail: this.text(a.email), buyerEmail: this.text(a.email), amountCents: attempt.invoice.amountCents, currency: attempt.invoice.currency };
    if (state.inboundId) await this.prisma.allSecureLog.update({ where: { id: state.inboundId }, data: state.identity });
  }

  async record(event: Event, required = false): Promise<string | null> {
    const state = this.context.getStore();
    try {
      const row = await this.prisma.allSecureLog.create({ data: {
        ...state?.identity, signatureVerified: state?.signatureVerified,
        ...event, correlationId: event.correlationId ?? this.correlationId(),
        environment: env.appEnv, sandbox: env.allsecureSandboxEnabled,
      } });
      return row.id;
    } catch {
      this.logger.error("AllSecure audit could not be persisted. No payload or credentials logged.");
      if (required) throw new ServiceUnavailableException("Evidencija platnog sistema trenutno nije dostupna. Naplata nije poslata.");
      return null;
    }
  }

  async failure(operation: string, error: unknown) {
    const status = error instanceof HttpException ? error.getStatus() : 500;
    return this.record({ direction: "INTERNAL", operation, stage: "ERROR", httpStatus: status,
      // Do not persist arbitrary exception messages/stacks: they can echo secrets.
      errorCode: error instanceof HttpException ? `HTTP_${status}_${error.name}` : "INTERNAL_ERROR" });
  }

  deploymentMetadata(): Prisma.InputJsonValue {
    let databaseFingerprint = "unavailable";
    try {
      const url = new URL(env.databaseUrl);
      databaseFingerprint = createHash("sha256").update(url.hostname + ":" + (url.port || "5432") + url.pathname).digest("hex").slice(0, 16);
    } catch { /* no URL or credentials in logs */ }
    return { databaseFingerprint, nodeEnv: env.nodeEnv, siteOrigin: this.safeUrl(env.siteBaseUrl, true) ?? "invalid" };
  }
}
