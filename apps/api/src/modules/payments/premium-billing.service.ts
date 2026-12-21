import { allsecurePaymentsEnabled } from "../../config/payment-availability";
import { requireLiveMarker, requireLiveRegistration, requireLiveReviewer, reserveLiveVerification } from "./live-verification-policy";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { Prisma, type SubscriptionPaymentAttempt } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { env } from "../../config/env";
import { premiumMonthlyAmounts } from "../portfolio-projects/portfolio-prices";
import { hasPremiumAccess, isManagedRecurring } from "../artist-subscriptions/subscription-access";
import { AllSecureGatewayService } from "./allsecure-gateway.service";
import { AllSecureAuditService } from "./allsecure-audit.service";
import { gatewayErrorCodes } from "./allsecure-response";
import { parseAllSecureWebhookPayload, type AllSecureWebhookPayload } from "./allsecure-webhook-payload";
import { addDays, afterBillingTime, atBillingTime, dateLabel, localDate, nextMonth, RECURRING_CONSENT_VERSION } from "./billing-calendar";
import { ResendMailService } from "../../mail/resend-mail.service";
import { buildPaymentReceipt, readPaymentReceipt, storePaymentReceipt } from "./payment-receipt";
import { canReviewSandboxRenewal, firstSandboxRenewalDelayMs, sandboxFirstRenewalsEnabled } from "./premium-sandbox-review";
import { PREMIUM_CARD_CONSENT_VERSION } from "./premium-card-consent";
import { cardRenewalBlocked, pendingCardRemoval } from "./premium-card-registration";
import { accountBillingPhone, buildAllSecureCustomer, type AllSecureCustomer, type AllSecureCustomerDto } from "./allsecure-customer";

const uncertain = ["SUBMITTED", "PENDING", "UNKNOWN"];
const active = ["CREATED", ...uncertain];
// Explicit retry policy: insufficient funds only. Unknown/general failures need user action.
const retryable = new Set([2006]);
type Tx = Prisma.TransactionClient;
@Injectable()
export class BillingClock { now() { return new Date(); } }

@Injectable()
export class PremiumBillingService {
  private readonly logger = new Logger(PremiumBillingService.name);
  constructor(private readonly prisma: PrismaService, private readonly gateway: AllSecureGatewayService,
    private readonly audit: AllSecureAuditService, private readonly clock: BillingClock, private readonly mail: ResendMailService) {}

  private enabled() {
    if (!env.premiumRecurringEnabled || !allsecurePaymentsEnabled()) throw new ServiceUnavailableException("Premium AllSecure testna naplata nije uklju?ena.");
  }
  private amount(value: number, verification = false) { if (!(verification && env.allsecureLiveVerificationEnabled && value === 200) && !premiumMonthlyAmounts.includes(value)) throw new BadRequestException("Nedozvoljen mjesečni iznos."); }
  private async lock(tx: Tx, owner: string) {
    // Same lock used by entitlement reservations, cancellation and mock activation.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`portfolio-quota:${owner}`},0))`;
  }
  private async account(tx: Tx, owner: string) {
    const a = await tx.artistAccount.findUnique({ where: { id: owner }, include: { subscription: true } });
    if (!a?.isActive) throw new NotFoundException("Nalog nije pronađen."); return a;
  }
  private publicAttempt(a: SubscriptionPaymentAttempt) {
    return { id: a.id, status: a.status === "SUCCEEDED" ? "PAID" : a.status === "FAILED" ? "FAILED" : a.status === "ABANDONED" ? "CANCELED" : "PENDING",
      allsecureStarted: a.status !== "CREATED", message: uncertain.includes(a.status) ? "Čekamo provjerenu potvrdu platnog sistema. Ne pokreći novu naplatu." : undefined };
  }

  async createIntent(owner: string, amountCents: number, operationKey: string, consent: boolean, cardStorageConsent = false, verification = false) {
    this.enabled();
    if (env.allsecureLiveVerificationEnabled && !verification) throw new ForbiddenException("Koristi stranicu LIVE provjere.");
    this.amount(amountCents, verification);
    if (consent !== true) throw new BadRequestException("Potrebna je saglasnost za mjesečnu naplatu.");
    if (cardStorageConsent !== true) throw new BadRequestException("Potrebna je posebna saglasnost za čuvanje Premium kartice kod AllSecurea.");
    const now = this.clock.now(), today = localDate(now);
    return this.prisma.$transaction(async tx => {
      await this.lock(tx, owner); const account = await this.account(tx, owner);
      if (verification) await requireLiveReviewer(tx, owner);
      const old = await tx.subscriptionPaymentAttempt.findUnique({ where: { operationKey }, include: { invoice: { include: { subscription: true } } } });
      if (old) {
        if (old.invoice.subscription.artistAccountId !== owner || old.invoice.amountCents !== amountCents) throw new ConflictException("Identifikator pripada drugoj kupovini.");
        return this.publicAttempt(old);
      }
      let s = account.subscription;
      if (verification && s?.registeredTransactionId) throw new ConflictException("Koristi drugi prazan nalog za drugu karticu. Postojeća registracija se ne zamjenjuje.");
      if (s && await tx.subscriptionCardRemoval.count({ where: { subscriptionId: s.id, status: { in: pendingCardRemoval } } })) throw new ConflictException("Prvo sačekaj potvrdu brisanja prethodne kartice.");
      if (s?.providerSubscriptionId && s.provider !== "mock") throw new ConflictException("Postojeća udaljena pretplata zahtijeva provjeru prije nove aktivacije.");
      if (s && hasPremiumAccess(s, now) && s.status !== "PAST_DUE") throw new ConflictException("Premium je već aktivan. Iznos za naredni period mijenja se u pretplati.");
      s ??= await tx.artistSubscription.create({ data: { artistAccountId: owner, liveVerification: verification } });
      if (s.liveVerification && !verification) throw new ForbiddenException("Verification subscriptions cannot become regular subscriptions.");
      if (verification && !s.liveVerification) s = await tx.artistSubscription.update({ where: { id: s.id }, data: { liveVerification: true } });
      const outstanding = await tx.subscriptionPaymentAttempt.findFirst({ where: { invoice: { subscriptionId: s.id }, status: { in: active } }, include: { invoice: true } });
      if (outstanding && uncertain.includes(outstanding.status)) throw new ConflictException("Prethodna naplata još nije razriješena. Provjeri njen status.");
      if (outstanding?.status === "CREATED") {
        if (outstanding.invoice.amountCents === amountCents) return this.publicAttempt(outstanding);
        await tx.subscriptionPaymentAttempt.update({ where: { id: outstanding.id }, data: { status: "ABANDONED" } });
        await tx.subscriptionInvoice.update({ where: { id: outstanding.invoiceId }, data: { status: "CANCELED", nextAttemptDate: null } });
      }
      // Reuse an unpaid renewal invoice so manual recovery and the worker cannot charge separate invoices.
      let invoice = await tx.subscriptionInvoice.findFirst({ where: { subscriptionId: s.id, status: { in: ["OPEN", "ACTION_REQUIRED", "EXHAUSTED"] } }, orderBy: { createdAt: "desc" } });
      if (invoice && invoice.amountCents !== amountCents) throw new ConflictException("Zaostali račun ima drugi iznos. Prvo izmiri postojeći račun; promjena iznosa važi narednog mjeseca.");
      if (!invoice) invoice = await tx.subscriptionInvoice.create({ data: { subscriptionId: s.id, liveVerification: verification, amountCents, dueDate: dateLabel(today), periodStart: now,
        periodEnd: atBillingTime(nextMonth(today, Number(today.slice(-2)))) } });
      await tx.artistSubscription.update({ where: { id: s.id }, data: { recurringConsentAt: now, recurringConsentVersion: RECURRING_CONSENT_VERSION } });
      const attempt = await tx.subscriptionPaymentAttempt.create({ data: { invoiceId: invoice.id, kind: "INITIAL", operationKey, attemptDate: dateLabel(today),
        cardStorageConsentAt: now, cardStorageConsentVersion: PREMIUM_CARD_CONSENT_VERSION } });
      if (verification) await reserveLiveVerification(tx, attempt.id, owner, "PREMIUM");
      return this.publicAttempt(attempt);
    });
  }

  async getAttempt(owner: string, id: string, reconcile = true) {
    const a = await this.prisma.subscriptionPaymentAttempt.findFirst({ where: { id, invoice: { subscription: { artistAccountId: owner, artistAccount: { isActive: true } } } } });
    if (!a) throw new NotFoundException("Plaćanje nije pronađeno.");
    if (reconcile && env.premiumRecurringEnabled && uncertain.includes(a.status)) await this.reconcile(id);
    return { ...this.publicAttempt(await this.prisma.subscriptionPaymentAttempt.findUniqueOrThrow({ where: { id } })), receipt: await readPaymentReceipt(this.prisma, { orderId: id, artistAccountId: owner }) };
  }
  async context(owner: string, id: string) {
    const purchase = await this.getAttempt(owner, id);
    const a = await this.prisma.subscriptionPaymentAttempt.findUniqueOrThrow({ where: { id }, include: { invoice: { include: { subscription: { include: { artistAccount: true } } } } } });
    const account = a.invoice.subscription.artistAccount;
    return { product: "premium", variant: "PREMIUM", amountCents: a.invoice.amountCents, checkoutAvailable: env.premiumRecurringEnabled,
      status: purchase.status, purchase, account: { name: account.name, email: account.email, phone: await accountBillingPhone(this.prisma, owner, a.invoice.subscription.billingCustomer) }, quota: null, portfolio: null, paymentMethod: null,
      catalog: { currency: "EUR", premiumAmountsCents: premiumMonthlyAmounts, allsecureSandboxEnabled: env.allsecureSandboxEnabled,
        premiumRecurringEnabled: env.premiumRecurringEnabled, mockPaymentsEnabled: false } };
  }

  private urls(id: string, returnOrigin?: string) {
    try {
      const callback = new URL(env.allsecureCallbackUrl ?? "");
      if (callback.protocol !== "https:" || callback.username || callback.password || callback.search || callback.hash || callback.pathname !== "/payments/allsecure/webhook") throw Error();
      const origin = returnOrigin ?? new URL(env.siteBaseUrl).origin, url = new URL(origin);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (url.origin !== origin || !new Set([new URL(env.siteBaseUrl).origin, ...env.webOrigins]).has(origin) || url.username || url.password || (url.protocol !== "https:" && !(local && env.appEnv !== "production" && url.protocol === "http:"))) throw Error();
      const target = new URL(env.allsecureLiveVerificationEnabled ? "/placanje/provjera" : "/pretplata/placanje", url); target.searchParams.set("proizvod", "premium"); target.searchParams.set("narudzbina", id);
      return { callbackUrl: callback.toString(), successUrl: target.toString(), cancelUrl: target.toString(), errorUrl: target.toString() };
    } catch { throw new ServiceUnavailableException("Callback ili povratna adresa plaćanja nije ispravna."); }
  }

  async pay(owner: string, id: string, token: string, returnOrigin?: string, cardStorageConsent = false, customerInput?: AllSecureCustomerDto) {
    if (cardStorageConsent !== true) throw new BadRequestException("Potrebna je posebna saglasnost za čuvanje Premium kartice kod AllSecurea.");
    this.enabled(); this.gateway.assertConfigured(); const urls = this.urls(id, returnOrigin);
    return this.audit.run(async () => {
      const a = await this.prisma.$transaction(async tx => {
        await this.lock(tx, owner); await this.account(tx, owner);
        const a = await tx.subscriptionPaymentAttempt.findFirst({ where: { id, invoice: { subscription: { artistAccountId: owner } } }, include: { invoice: { include: { subscription: { include: { artistAccount: true } } } } } });
        if (!a) throw new NotFoundException("Plaćanje nije pronađeno.");
        if (env.allsecureLiveVerificationEnabled) await requireLiveMarker(tx, id, owner);
        if (await tx.subscriptionCardRemoval.count({ where: { subscriptionId: a.invoice.subscriptionId, status: { in: pendingCardRemoval } } })) throw new ConflictException("Brisanje prethodne kartice još nije potvrđeno.");
        if (hasPremiumAccess(a.invoice.subscription, this.clock.now()) && a.invoice.subscription.status !== "PAST_DUE") throw new ConflictException("Premium je vec aktivan. Nova naplata nije poslata.");
        if (a.kind !== "INITIAL" || a.status !== "CREATED" || a.invoice.status === "PAID") throw new ConflictException("Naplata je već poslata. Provjeri status.");
        if (a.invoice.subscription.recurringConsentVersion !== RECURRING_CONSENT_VERSION) throw new BadRequestException("Nedostaje saglasnost.");
        const customer = buildAllSecureCustomer(customerInput, a.invoice.subscription.artistAccount.email, { requireAddress: true,
          fallbackPhone: await accountBillingPhone(tx, owner, a.invoice.subscription.billingCustomer) });
        const { email: _email, ...billingCustomer } = customer;
        await tx.artistSubscription.update({ where: { id: a.invoice.subscriptionId }, data: { billingCustomer } });
        await tx.subscriptionPaymentAttempt.update({ where: { id }, data: { status: "SUBMITTED", submittedAt: this.clock.now(),
          cardStorageConsentAt: this.clock.now(), cardStorageConsentVersion: PREMIUM_CARD_CONSENT_VERSION } }); return { ...a, customer };
      });
      await this.audit.bindSubscriptionAttempt(id);
      try {
        const result = await this.gateway.debit({ merchantTransactionId: id, transactionToken: token, amount: (a.invoice.amountCents / 100).toFixed(2), currency: "EUR",
          transactionIndicator: "INITIAL", withRegister: true, description: "ArtBoard Premium - mjesečno članstvo", customer: a.customer, ...urls });
        await this.bindResponse(id, result.uuid, result.returnType);
        let redirectUrl: string | undefined;
        if (result.success && result.returnType === "REDIRECT") {
          const u = new URL(result.redirectUrl ?? ""); if (u.protocol !== "https:" || u.username || u.password) throw Error("Invalid redirect"); redirectUrl = u.toString();
        }
        // Only a signed webhook or authenticated status lookup can grant access.
        return { success: result.success, returnType: result.returnType, redirectUrl, purchaseId: id };
      } catch {
        await this.markUnknown(id); throw new ServiceUnavailableException("Odgovor o naplati nije potvrđen. Provjeri status; nemoj slati novu naplatu.");
      }
    });
  }
  private async bindResponse(id: string, uuid?: string, returnType?: string) {
    if (!uuid) return this.markUnknown(id);
    const a = await this.prisma.subscriptionPaymentAttempt.findUniqueOrThrow({ where: { id }, include: { invoice: { include: { subscription: true } } } });
    await this.prisma.$transaction(async tx => {
      await this.lock(tx, a.invoice.subscription.artistAccountId);
      const current = await tx.subscriptionPaymentAttempt.findUniqueOrThrow({ where: { id } });
      if (current.gatewayTransactionId && current.gatewayTransactionId !== uuid) throw new ConflictException("Identitet transakcije nije usklađen.");
      await tx.subscriptionPaymentAttempt.update({ where: { id }, data: { gatewayTransactionId: uuid,
        ...(uncertain.includes(current.status) ? { status: "PENDING",
          // Polling delay only: a signed webhook can settle immediately.
          nextStatusCheckAt: ["REDIRECT", "HTML", "PENDING"].includes(returnType ?? "")
            ? new Date(this.clock.now().getTime() + 30000) : null } : {}) } });
    });
  }
  private async markUnknown(id: string) {
    await this.prisma.subscriptionPaymentAttempt.updateMany({ where: { id, status: { in: ["SUBMITTED", "PENDING"] } }, data: { status: "UNKNOWN", nextStatusCheckAt: null } });
  }

  async ownsMerchant(id: string) {
    if (!/^[a-f\d-]{36}$/i.test(id)) return false;
    return Boolean(await this.prisma.subscriptionPaymentAttempt.findUnique({ where: { id }, select: { id: true } }));
  }
  async settle(payload: AllSecureWebhookPayload, raw: unknown, source: "WEBHOOK" | "STATUS") {
    const found = await this.prisma.subscriptionPaymentAttempt.findUnique({ where: { id: payload.merchantTransactionId }, include: { invoice: { include: { subscription: true } } } });
    if (!found) throw new NotFoundException("Pokušaj naplate nije pronađen.");
    const now = this.clock.now(), today = localDate(now), codes = gatewayErrorCodes(raw);
    const result = await this.prisma.$transaction(async tx => {
      const owner = found.invoice.subscription.artistAccountId; await this.lock(tx, owner);
      const a = await tx.subscriptionPaymentAttempt.findUniqueOrThrow({ where: { id: found.id }, include: { invoice: { include: { subscription: true } } } });
      const invoice = a.invoice, s = invoice.subscription;
      if (payload.transactionType !== "DEBIT" || payload.amountCents !== invoice.amountCents || payload.currency !== invoice.currency || a.gatewayTransactionId && a.gatewayTransactionId !== payload.uuid) throw new ConflictException("Transakcija ne odgovara računu.");
      if (a.status === "CREATED" || a.status === "ABANDONED") throw new ConflictException("Naplata nije bila pokrenuta.");
      if (a.status === "SUCCEEDED" || a.status === "FAILED") {
        if (a.status === "FAILED" && payload.result === "OK") throw new ConflictException("Protivrječan konačan rezultat zahtijeva ručnu provjeru.");
        return { status: a.status, duplicate: true, invoiceId: invoice.id };
      }
      if (payload.result === "PENDING") {
        await tx.subscriptionPaymentAttempt.update({ where: { id: a.id }, data: { gatewayTransactionId: payload.uuid, status: "PENDING" } });
        return { status: "PENDING", invoiceId: invoice.id, duplicate: false };
      }
      // A bare status ERROR can precede completion of 3DS. Keep it unresolved:
      // no failure receipt, email, retry, suspension or new checkout. A signed
      // ERROR webhook remains authoritative even without a detailed code.
      if (source === "STATUS" && payload.result === "ERROR" && codes.length === 0) {
        await tx.subscriptionPaymentAttempt.update({ where: { id: a.id }, data: {
          status: "PENDING", gatewayTransactionId: payload.uuid,
          nextStatusCheckAt: new Date(now.getTime() + 30000),
        } });
        return { status: "PENDING", invoiceId: invoice.id, duplicate: false, deferred: true };
      }
      const paid = payload.result === "OK";
      await tx.subscriptionPaymentAttempt.update({ where: { id: a.id }, data: { status: paid ? "SUCCEEDED" : "FAILED", gatewayTransactionId: payload.uuid, settledAt: now, errorCode: codes[0] ?? null } });
      await storePaymentReceipt(tx, buildPaymentReceipt(raw, a.id, paid ? "PAID" : "FAILED", invoice.amountCents, now, "PREMIUM"), payload.uuid, { artistAccountId: owner });
      if (paid && invoice.status !== "PAID") {
        // An explicit card payment after suspension starts a full new paid month.
        const recovery = a.kind === "INITIAL", anchor = recovery ? Number(today.slice(-2)) : s.renewalAnchorDay!;
        const start = recovery ? now : invoice.periodStart;
        const end = recovery ? atBillingTime(nextMonth(today, anchor)) : invoice.periodEnd;
        if (!anchor || !Number.isFinite(end.getTime())) throw new ConflictException("Nedostaje kalendar obnove.");
        await tx.subscriptionInvoice.update({ where: { id: invoice.id }, data: { status: "PAID", paidAt: now, periodStart: start, periodEnd: end, nextAttemptDate: null, notificationKey: "PAID" } });
        await tx.artistSubscription.update({ where: { id: s.id }, data: { plan: "PLATINUM", status: "ACTIVE", provider: "allsecure", monthlyAmountCents: invoice.amountCents,
          currentPeriodStart: start, currentPeriodEnd: end, renewalAnchorDay: anchor, nextBillingDate: dateLabel(localDate(end)), graceUntil: null, suspendedAt: null,
          ...(recovery ? { registeredTransactionId: payload.uuid, providerSubscriptionId: null, providerCustomerId: null, cancelAtPeriodEnd: false, canceledAt: null } : {}),
          pendingAmountCents: s.pendingAmountCents === invoice.amountCents ? null : s.pendingAmountCents, requestedPlan: null, requestedAt: null } });
      } else if (!paid && invoice.status !== "PAID") {
        const canRetry = a.kind === "RECURRING" && codes.length > 0 && codes.every(c => retryable.has(c)) && invoice.automaticAttempts < 3 && !s.cancelAtPeriodEnd;
        const invoiceStatus = canRetry ? "OPEN" : invoice.automaticAttempts >= 3 ? "EXHAUSTED" : "ACTION_REQUIRED";
        await tx.subscriptionInvoice.update({ where: { id: invoice.id }, data: { status: invoiceStatus, nextAttemptDate: canRetry ? dateLabel(addDays(today, 1)) : null, notificationKey: `FAILED-${a.id}` } });
        if (s.provider === "allsecure") await tx.artistSubscription.update({ where: { id: s.id }, data: { status: "PAST_DUE", ...(canRetry ? {} : { suspendedAt: now, graceUntil: null }) } });
      }
      return { status: paid ? "SUCCEEDED" : "FAILED", invoiceId: invoice.id, duplicate: false };
    });
    await this.audit.bindSubscriptionAttempt(found.id);
    await this.audit.record({ direction: "INTERNAL", operation: "PREMIUM_SETTLEMENT", stage: result.deferred ? "DEFERRED" : result.duplicate ? "DUPLICATE" : "APPLIED", signatureVerified: source === "WEBHOOK",
      gatewayTransactionId: this.audit.text(payload.uuid, 200), statusAfter: result.status, metadata: { source, invoiceId: result.invoiceId, attemptId: found.id,
        ...(result.deferred ? { reason: "AWAITING_FINAL_GATEWAY_RESULT" } : {}) } });
    if (result.deferred) return result;
    await this.notify(result.invoiceId); return result;
  }

  async reconcile(id: string) {
    if (!env.premiumRecurringEnabled) return;
    const now = this.clock.now();
    const attempt = await this.prisma.subscriptionPaymentAttempt.findUnique({ where: { id }, select: { status: true, submittedAt: true } });
    // The debit request times out after 20s. Do not query its status while that
    // request can still be running; crashed/stale submissions remain recoverable.
    if (attempt?.status === "SUBMITTED" && attempt.submittedAt && now.getTime() - attempt.submittedAt.getTime() < 30000) return;
    // Lease limits status requests from multiple browser polls/workers.
    const claimed = await this.prisma.subscriptionPaymentAttempt.updateMany({ where: { id, status: { in: uncertain }, OR: [{ nextStatusCheckAt: null }, { nextStatusCheckAt: { lte: now } }] }, data: { nextStatusCheckAt: new Date(now.getTime() + 30000) } });
    if (!claimed.count) return;
    await this.audit.run(async () => {
      await this.audit.bindSubscriptionAttempt(id);
      try {
        const r = await this.gateway.status(id);
        // Not found/transport errors are uncertain, never permission to retry DEBIT.
        if (r.success !== true || !["SUCCESS", "ERROR"].includes(String(r.transactionStatus))) return;
        const payload = parseAllSecureWebhookPayload({ ...r, result: r.transactionStatus === "SUCCESS" ? "OK" : "ERROR", transactionType: String(r.transactionType).toUpperCase() });
        if (payload.merchantTransactionId !== id) throw new ConflictException("Status pripada drugoj naplati.");
        await this.settle(payload, r, "STATUS");
      } catch { await this.audit.record({ direction: "INTERNAL", operation: "PREMIUM_STATUS", stage: "UNRESOLVED", metadata: { attemptId: id } }); }
    });
  }

  async changeAmount(owner: string, value: number) {
    this.enabled(); this.amount(value);
    return this.prisma.$transaction(async tx => {
      await this.lock(tx, owner); const a = await this.account(tx, owner), s = a.subscription;
      if (s?.liveVerification) throw new ForbiddenException("Iznos LIVE provjere ostaje 2,00 EUR. Ova pretplata nema automatske obnove.");
      if (!s || !isManagedRecurring(s) || !hasPremiumAccess(s, this.clock.now()) || s.status !== "ACTIVE") throw new BadRequestException("Nema aktivne naplaćene pretplate.");
      if (await cardRenewalBlocked(tx, s)) throw new ConflictException("Za ovu karticu je zatraženo ili potvrđeno brisanje.");
      if (await tx.subscriptionInvoice.count({ where: { subscriptionId: s.id, status: { in: ["OPEN", "ACTION_REQUIRED", "EXHAUSTED"] } } })) throw new ConflictException("Prvo završi račun koji je već pripremljen.");
      await tx.artistSubscription.update({ where: { id: s.id }, data: { pendingAmountCents: value === s.monthlyAmountCents ? null : value } });
      return { pendingAmountCents: value, effectiveDate: s.nextBillingDate };
    });
  }
  async setRenewal(owner: string, renew: boolean) {
    // Cancellation must remain available even if charging is temporarily disabled.
    return this.prisma.$transaction(async tx => {
      await this.lock(tx, owner); const a = await this.account(tx, owner), s = a.subscription;
      if (!s || !isManagedRecurring(s)) throw new ServiceUnavailableException("Ova pretplata nema ArtBoard recurring evidenciju. Njen udaljeni raspored nije promijenjen.");
      if (renew && s.liveVerification) throw new ForbiddenException("Automatic renewal is disabled for LIVE verification subscriptions.");
      if (renew && await cardRenewalBlocked(tx, s)) throw new ConflictException("Obnova nije moguća karticom čije je brisanje zatraženo ili potvrđeno.");
      if (renew && (!hasPremiumAccess(s, this.clock.now()) || s.status !== "ACTIVE" || s.suspendedAt)) throw new BadRequestException("Za nastavak je potrebna nova potvrđena uplata.");
      const inFlight = await tx.subscriptionPaymentAttempt.count({ where: { invoice: { subscriptionId: s.id }, status: { in: uncertain } } });
      await tx.artistSubscription.update({ where: { id: s.id }, data: { cancelAtPeriodEnd: !renew, canceledAt: renew ? null : this.clock.now() } });
      if (!renew) await tx.subscriptionInvoice.updateMany({ where: { subscriptionId: s.id, status: "OPEN" }, data: { nextAttemptDate: null } });
      return { canceled: !renew, paymentInProgress: inFlight > 0 };
    });
  }

  async runDue() {
    this.enabled();
    if (!env.billingWorkerEnabled) throw new ForbiddenException("Billing worker nije uključen na ovoj instanci.");
    const now = this.clock.now(), today = localDate(now);
    const firstRenewalsEnabled = sandboxFirstRenewalsEnabled();
    const processDueNow = afterBillingTime(now) || firstRenewalsEnabled && env.premiumSandboxFirstRenewalImmediate;
    if (!afterBillingTime(now) && !firstRenewalsEnabled) return { skipped: "BEFORE_1830", processed: 0 };
    // Reconcile outstanding operations before considering a new charge.
    let reconciled = 0, statusCursor: string | undefined;
    for (;;) {
      const unresolved = await this.prisma.subscriptionPaymentAttempt.findMany({ where: { status: { in: uncertain }, ...(statusCursor ? { id: { gt: statusCursor } } : {}) }, orderBy: { id: "asc" }, take: 100 });
      if (!unresolved.length) break;
      statusCursor = unresolved[unresolved.length - 1]!.id;
      for (const a of unresolved) { await this.reconcile(a.id); reconciled++; }
    }
    await this.prisma.artistSubscription.updateMany({ where: { provider: "allsecure", graceUntil: { lte: now }, status: "PAST_DUE", suspendedAt: null }, data: { suspendedAt: now } });
    let processed = 0, firstRenewalsProcessed = 0, dueCursor: string | undefined;
    if (firstRenewalsEnabled) {
      for (const candidate of await this.firstSandboxRenewalCandidates(now)) {
        try {
          const attempt = await this.claimFirstSandboxRenewal(candidate.owner, candidate.initialId, now);
          if (!attempt) continue;
          processed++; firstRenewalsProcessed++;
          await this.submitRenewal(attempt);
        } catch { this.logger.error("First sandbox renewal requires review; no sensitive response logged."); }
      }
    }
    // Manual sandbox workflow runs may also consume explicit SQL test resets
    // before 18:30. Scheduled monthly billing keeps its existing civil cutoff.
    for (; processDueNow;) {
      const due = await this.prisma.artistSubscription.findMany({ where: { provider: "allsecure", liveVerification: false, cancelAtPeriodEnd: false, suspendedAt: null, nextBillingDate: { lte: dateLabel(today) }, artistAccount: { isActive: true }, ...(dueCursor ? { id: { gt: dueCursor } } : {}) }, orderBy: { id: "asc" }, take: 100 });
      if (!due.length) break;
      dueCursor = due[due.length - 1]!.id;
    for (const s of due) {
      try {
        const attempt = await this.claimRenewal(s.artistAccountId);
        if (!attempt) continue; processed++;
        await this.submitRenewal(attempt);
      } catch { this.logger.error("Premium renewal requires review; no sensitive response logged."); }
    }
    }
    let mailCursor: string | undefined;
    for (;;) {
      const mails = await this.prisma.subscriptionInvoice.findMany({ where: { notificationKey: { not: null }, ...(mailCursor ? { id: { gt: mailCursor } } : {}) }, orderBy: { id: "asc" }, take: 100 });
      if (!mails.length) break;
      mailCursor = mails[mails.length - 1]!.id;
      for (const row of mails) if (row.notificationKey !== row.notificationSentKey) await this.notify(row.id);
    }
    return { processed, reconciled, ...(firstRenewalsEnabled ? { firstRenewalsProcessed } : {}) };
  }

  private firstSandboxRenewalReady(state: {
    canRun: boolean; previous: unknown; initial: SubscriptionPaymentAttempt | null;
    s: { registeredTransactionId: string | null } | null;
  }, now: Date) {
    return Boolean(state.canRun && !state.previous && state.initial?.settledAt &&
      state.initial.gatewayTransactionId === state.s?.registeredTransactionId &&
      state.initial.settledAt.getTime() < now.getTime() &&
      state.initial.settledAt.getTime() + firstSandboxRenewalDelayMs() <= now.getTime());
  }

  private async firstSandboxRenewalCandidates(now: Date) {
    if (!sandboxFirstRenewalsEnabled()) return [];
    const candidates: { owner: string; initialId: string }[] = [];
    let cursor: string | undefined;
    for (;;) {
      const accounts = await this.prisma.artistAccount.findMany({ where: { isActive: true,
        ...(cursor ? { id: { gt: cursor } } : {}),
        subscription: { is: { plan: "PLATINUM", provider: "allsecure", liveVerification: false, status: "ACTIVE", cancelAtPeriodEnd: false,
          suspendedAt: null, currentPeriodEnd: { gt: now } } } },
        select: { id: true }, orderBy: { id: "asc" }, take: 100 });
      if (!accounts.length) break;
      cursor = accounts[accounts.length - 1]!.id;
      for (const account of accounts) {
        const state = await this.prisma.$transaction(async tx => {
          await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
          return this.sandboxReviewState(tx, account.id, true);
        });
        if (this.firstSandboxRenewalReady(state, now)) candidates.push({ owner: account.id, initialId: state.initial!.id });
      }
    }
    return candidates;
  }

  async sandboxFirstRenewalReadiness() {
    return { enabled: sandboxFirstRenewalsEnabled(), delayMinutes: firstSandboxRenewalDelayMs() / 60000,
      due: (await this.firstSandboxRenewalCandidates(this.clock.now())).length };
  }

  private async claimFirstSandboxRenewal(owner: string, initialId: string, now: Date) {
    this.gateway.assertConfigured(); this.urls(randomUUID());
    return this.prisma.$transaction(async tx => {
      await this.lock(tx, owner);
      if (!sandboxFirstRenewalsEnabled()) return null;
      const state = await this.sandboxReviewState(tx, owner, true);
      // Recheck under the same lock as manual renewal, cancellation and card
      // removal. Any prior RECURRING outcome consumes this one accelerated test.
      if (state.initial?.id !== initialId || !this.firstSandboxRenewalReady(state, now)) return null;
      const s = state.s!, today = localDate(now), amount = state.amountCents!;
      const customer = buildAllSecureCustomer(s.billingCustomer, state.account.email, { legacyName: state.account.name, fallbackPhone: await accountBillingPhone(tx, owner, s.billingCustomer) });
      this.amount(amount);
      const invoice = await tx.subscriptionInvoice.create({ data: { subscriptionId: s.id, periodStart: now,
        periodEnd: atBillingTime(nextMonth(today, s.renewalAnchorDay!)), dueDate: dateLabel(today), amountCents: amount, automaticAttempts: 1 } });
      const attempt = await tx.subscriptionPaymentAttempt.create({ data: { invoiceId: invoice.id, operationKey: randomUUID(),
        kind: "RECURRING", status: "SUBMITTED", attemptDate: dateLabel(today), submittedAt: now } });
      await tx.allSecureLog.create({ data: { correlationId: randomUUID(), environment: env.appEnv, sandbox: true,
        direction: "INTERNAL", operation: "PREMIUM_SANDBOX_FIRST_RENEWAL", stage: "RESERVED", artistAccountId: owner,
        product: "PREMIUM", amountCents: amount, currency: "EUR", metadata: { initialAttemptId: initialId, attemptId: attempt.id,
          delayMinutes: firstSandboxRenewalDelayMs() / 60000 } } });
      return { id: attempt.id, amount, reference: s.registeredTransactionId!, customer };
    });
  }

  private async submitRenewal(attempt: { id: string; amount: number; reference: string; customer: AllSecureCustomer }, sandboxReview = false, liveReview = false) {
    return this.audit.run(async () => {
      await this.audit.bindSubscriptionAttempt(attempt.id);
      if (sandboxReview) await this.audit.record({ direction: "INTERNAL", operation: "PREMIUM_SANDBOX_RENEWAL", stage: "CONFIRMED" });
      try {
        const r = await this.gateway.debit({ merchantTransactionId: attempt.id, referenceUuid: attempt.reference, amount: (attempt.amount / 100).toFixed(2), currency: "EUR",
          transactionIndicator: "RECURRING", withRegister: false, description: "ArtBoard Premium - obnova", customer: attempt.customer, ...this.urls(attempt.id) });
        await this.bindResponse(attempt.id, r.uuid, r.returnType);
        if (liveReview && r.success && r.returnType === "REDIRECT") return { redirectUrl: this.paymentRedirect(r.redirectUrl) };
        await this.reconcile(attempt.id);
      } catch { await this.markUnknown(attempt.id); }
      return { redirectUrl: undefined };
    });
  }

  private paymentRedirect(value: unknown): string {
    if (typeof value !== "string" || value.length > 4096) throw new ConflictException("Potvrda banke trenutno nije dostupna. Nova naplata nije poslata.");
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password) throw Error();
      return url.toString();
    } catch { throw new ConflictException("Neispravna adresa potvrde banke."); }
  }

  /** Resume an existing LIVE renewal using STATUS only. Never issue another DEBIT. */
  async continueLiveRenewal(owner: string, id: string) {
    await requireLiveReviewer(this.prisma, owner);
    const attempt = await this.prisma.subscriptionPaymentAttempt.findFirst({ where: { id, kind: "RECURRING",
      invoice: { liveVerification: true, amountCents: 200, subscription: { artistAccountId: owner } } }, include: { invoice: true } });
    if (!attempt) throw new NotFoundException("Obnova nije pronađena.");
    await requireLiveMarker(this.prisma, id, owner);
    if (!uncertain.includes(attempt.status)) return this.getAttempt(owner, id, false);
    if (!attempt.gatewayTransactionId) throw new ConflictException("Identitet obnove još nije potvrđen. Nova naplata nije poslata.");
    return this.audit.run(async () => {
      await this.audit.bindSubscriptionAttempt(id);
      const response = await this.gateway.status(id);
      if (response.success !== true) throw new ConflictException("Status obnove nije potvrđen. Nova naplata nije poslata.");
      const status = String(response.transactionStatus);
      const payload = parseAllSecureWebhookPayload({ ...response, transactionType: String(response.transactionType).toUpperCase(),
        result: status === "SUCCESS" ? "OK" : status === "ERROR" ? "ERROR" : "PENDING" });
      if (payload.merchantTransactionId !== id || payload.uuid !== attempt.gatewayTransactionId || payload.transactionType !== "DEBIT" ||
          payload.amountCents !== attempt.invoice.amountCents || payload.currency !== attempt.invoice.currency) throw new ConflictException("Status ne odgovara postojećoj obnovi.");
      if (status === "SUCCESS" || status === "ERROR") {
        await this.settle(payload, response, "STATUS");
        return this.getAttempt(owner, id, false);
      }
      if (status !== "REDIRECT") throw new ConflictException("Obnova je još u obradi. Nova naplata nije poslata.");
      const extra = response.extraData && typeof response.extraData === "object" && !Array.isArray(response.extraData)
        ? response.extraData as Record<string, unknown> : {};
      const redirectUrl = this.paymentRedirect(response.redirectUrl ?? extra.redirectUrl);
      // A webhook may have settled the attempt while STATUS was in flight.
      const current = await this.prisma.subscriptionPaymentAttempt.findUniqueOrThrow({ where: { id } });
      if (!uncertain.includes(current.status)) return this.getAttempt(owner, id, false);
      if (current.gatewayTransactionId !== payload.uuid) throw new ConflictException("Identitet obnove je promijenjen.");
      return { ...await this.getAttempt(owner, id, false), returnType: "REDIRECT", redirectUrl };
    });
  }

  private async sandboxReviewState(tx: Tx, owner: string, automaticFirstRenewal = false, verification = false) {
    const a = await this.account(tx, owner);
    if (verification) {
      await requireLiveReviewer(tx, owner);
      if (!a.subscription?.registeredTransactionId) throw new ForbiddenException("Prvo plati početnu LIVE uplatu.");
      await requireLiveRegistration(tx, owner, a.subscription.registeredTransactionId);
    }
    if (!verification && (automaticFirstRenewal ? !sandboxFirstRenewalsEnabled() : !canReviewSandboxRenewal(a.email))) throw new ForbiddenException("Testna obnova nije dostupna ovom nalogu.");
    const s = a.subscription;
    const initial = s ? await tx.subscriptionPaymentAttempt.findFirst({ where: { invoice: { subscriptionId: s.id }, kind: "INITIAL", status: "SUCCEEDED" }, orderBy: { createdAt: "desc" } }) : null;
    const previous = initial ? await tx.subscriptionPaymentAttempt.findFirst({ where: { invoice: { subscriptionId: s!.id }, kind: "RECURRING", createdAt: { gte: initial.createdAt } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }) : null;
    const outstanding = s ? await tx.subscriptionInvoice.count({ where: { subscriptionId: s.id, status: { in: ["OPEN", "ACTION_REQUIRED", "EXHAUSTED"] } } }) : 0;
    const amountCents = s?.pendingAmountCents ?? s?.monthlyAmountCents ?? null;
    const cardBlocked = s ? await cardRenewalBlocked(tx, s) : true;
    const canRun = Boolean(!cardBlocked && initial && (!previous || previous.status === "SUCCEEDED") && !outstanding && s && isManagedRecurring(s) && hasPremiumAccess(s, this.clock.now()) && s.status === "ACTIVE" && !s.cancelAtPeriodEnd && amountCents && s.renewalAnchorDay);
    return { s, initial, previous, amountCents, canRun, account: a };
  }

  async liveRenewalInfo(owner: string) {
    const state = await this.prisma.$transaction(tx => this.sandboxReviewState(tx, owner, false, true));
    return { canRun: state.canRun && !state.previous, previousId: state.previous?.id ?? null };
  }

  async sandboxRenewalInfo(owner: string) {
    const a = await this.prisma.artistAccount.findUnique({ where: { id: owner }, select: { email: true, isActive: true } });
    if (!a?.isActive) throw new NotFoundException("Nalog nije pronađen.");
    if (!canReviewSandboxRenewal(a.email)) return { enabled: false };
    const state = await this.prisma.$transaction(tx => this.sandboxReviewState(tx, owner));
    return { enabled: true, canRun: state.canRun, amountCents: state.amountCents,
      attempt: state.previous ? await this.getAttempt(owner, state.previous.id) : null,
      message: state.canRun ? state.previous ? "Prethodna obnova je potvrđena. Novu testnu naplatu pokrećeš posebnom potvrdom iznosa." : "Pokreni ubrzanu recurring naplatu bez ponovnog unosa kartice."
        : state.previous && uncertain.includes(state.previous.status) ? "Testna naplata je u toku. Sačekaj konačnu potvrdu prije nove obnove."
        : "Prvo aktiviraj Premium uspješnom uplatom. Pretplata mora biti aktivna, bez otkazivanja i nerazriješenih naplata." };
  }

  async runSandboxRenewal(owner: string, operationKey: string, amountCents: number, consent: boolean, afterAttemptId?: string, verification = false) {
    if (consent !== true) throw new BadRequestException("Potvrdi iznos testne recurring naplate.");
    const state = await this.prisma.$transaction(async tx => {
      await this.lock(tx, owner);
      const review = await this.sandboxReviewState(tx, owner, false, verification);
      if (verification && review.previous) return { existing: review.previous.id };
      const old = await tx.subscriptionPaymentAttempt.findUnique({ where: { operationKey }, include: { invoice: { include: { subscription: true } } } });
      if (old) {
        if (old.invoice.subscription.artistAccountId !== owner || old.kind !== "RECURRING" || old.invoice.amountCents !== amountCents) throw new ConflictException("Identifikator pripada drugoj naplati.");
        return { existing: old.id };
      }
      // Bind each explicit test to the previously displayed attempt. New keys
      // from stale tabs, parallel clicks or a lost response return the same
      // latest attempt, even if it has already succeeded.
      if (review.previous && review.previous.id !== afterAttemptId) return { existing: review.previous.id };
      if (!review.previous && afterAttemptId) throw new ConflictException("Prethodna testna naplata ne odgovara ovom nalogu. Osvježi stranicu.");
      if (!review.canRun || !review.s?.registeredTransactionId) throw new ConflictException("Testna obnova trenutno nije dostupna. Provjeri status pretplate.");
      if (amountCents !== review.amountCents) throw new ConflictException("Iznos je promijenjen. Osvježi stranicu i ponovo potvrdi iznos.");
      this.amount(amountCents, verification); this.gateway.assertConfigured(); this.urls(randomUUID());
      const now = this.clock.now(), today = localDate(now), s = review.s;
      const customer = buildAllSecureCustomer(s.billingCustomer, review.account.email, { legacyName: review.account.name, fallbackPhone: await accountBillingPhone(tx, owner, s.billingCustomer) });
      if (now <= s.currentPeriodStart) throw new ConflictException("Početna uplata je upravo potvrđena. Pokušaj za nekoliko trenutaka.");
      // A new sandbox period starts now; historical invoices and original payment
      // timestamps stay intact. Only verified settlement updates the subscription.
      const invoice = await tx.subscriptionInvoice.create({ data: { subscriptionId: s.id, liveVerification: verification, periodStart: now, periodEnd: atBillingTime(nextMonth(today, s.renewalAnchorDay!)), dueDate: dateLabel(today), amountCents, automaticAttempts: 1 } });
      const attempt = await tx.subscriptionPaymentAttempt.create({ data: { invoiceId: invoice.id, operationKey, kind: "RECURRING", status: "SUBMITTED", attemptDate: dateLabel(today), submittedAt: now } });
      if (verification) await reserveLiveVerification(tx, attempt.id, owner, "RECURRING");
      return { attempt: { id: attempt.id, amount: amountCents, reference: s.registeredTransactionId!, customer } };
    });
    const continuation = state.attempt ? await this.submitRenewal(state.attempt, !verification, verification) : undefined;
    const result = await this.getAttempt(owner, state.attempt?.id ?? state.existing!, false);
    return { ...result, ...(verification && result.status === "PENDING" && continuation?.redirectUrl ? { returnType: "REDIRECT", redirectUrl: continuation.redirectUrl } : {}) };
  }

  private async claimRenewal(owner: string) {
    // Validate all local config before reserving; no network call inside the transaction.
    this.gateway.assertConfigured(); this.urls(randomUUID());
    const now = this.clock.now(), today = localDate(now);
    return this.prisma.$transaction(async tx => {
      await this.lock(tx, owner); const a = await this.account(tx, owner), s = a.subscription;
      if (!s || s.liveVerification || !isManagedRecurring(s) || s.cancelAtPeriodEnd || s.suspendedAt || !s.nextBillingDate || s.nextBillingDate > dateLabel(today) || !s.currentPeriodEnd || !s.registeredTransactionId || !s.monthlyAmountCents || s.recurringConsentVersion !== RECURRING_CONSENT_VERSION) return null;
      if (await cardRenewalBlocked(tx, s)) return null;
      const customer = buildAllSecureCustomer(s.billingCustomer, a.email, { legacyName: a.name, fallbackPhone: await accountBillingPhone(tx, owner, s.billingCustomer) });
      const sqlReset = await tx.allSecureLog.findFirst({ where: { artistAccountId: owner, sandbox: true,
        operation: "PREMIUM_SANDBOX_TEST", stage: "DUE_RESET",
        metadata: { path: ["preparedPeriodEnd"], equals: s.currentPeriodEnd.toISOString() } }, select: { id: true } });
      if (sqlReset && !(sandboxFirstRenewalsEnabled() && env.premiumSandboxFirstRenewalImmediate)) return null;
      if (await tx.subscriptionPaymentAttempt.count({ where: { invoice: { subscriptionId: s.id }, status: { in: active } } })) return null;
      let invoice = await tx.subscriptionInvoice.findUnique({ where: { subscriptionId_periodStart: { subscriptionId: s.id, periodStart: s.currentPeriodEnd } } });
      if (!invoice) {
        const due = localDate(s.currentPeriodEnd), end = atBillingTime(nextMonth(due, s.renewalAnchorDay!));
        // An outage must not start billing many missed months. Ask for an explicit new payment.
        if (now >= atBillingTime(addDays(due, 3))) {
          await tx.artistSubscription.update({ where: { id: s.id }, data: { status: "PAST_DUE", suspendedAt: now, graceUntil: null } }); return null;
        }
        invoice = await tx.subscriptionInvoice.create({ data: { subscriptionId: s.id, periodStart: s.currentPeriodEnd, periodEnd: end, dueDate: dateLabel(due), amountCents: s.pendingAmountCents ?? s.monthlyAmountCents, nextAttemptDate: dateLabel(due) } });
        await tx.artistSubscription.update({ where: { id: s.id }, data: { status: "PAST_DUE", graceUntil: atBillingTime(addDays(due, 3)) } });
      }
      if (invoice.status !== "OPEN" || invoice.automaticAttempts >= 3 || !invoice.nextAttemptDate || invoice.nextAttemptDate > dateLabel(today)) return null;
      if (await tx.subscriptionPaymentAttempt.count({ where: { invoiceId: invoice.id, kind: "RECURRING", attemptDate: dateLabel(today) } })) return null;
      const attempt = await tx.subscriptionPaymentAttempt.create({ data: { invoiceId: invoice.id, operationKey: randomUUID(), kind: "RECURRING", status: "SUBMITTED", attemptDate: dateLabel(today), submittedAt: now } });
      await tx.subscriptionInvoice.update({ where: { id: invoice.id }, data: { automaticAttempts: { increment: 1 }, nextAttemptDate: null } });
      return { id: attempt.id, amount: invoice.amountCents, reference: s.registeredTransactionId, customer };
    });
  }

  private async notify(id: string) {
    const row = await this.prisma.subscriptionInvoice.findUniqueOrThrow({ where: { id }, include: { subscription: { include: { artistAccount: true } } } });
    const key = row.notificationKey, now = this.clock.now();
    if (!key || row.notificationSentKey === key) return;
    const claim = await this.prisma.subscriptionInvoice.updateMany({ where: { id, notificationKey: key, AND: [
      { OR: [{ notificationSentKey: null }, { notificationSentKey: { not: key } }] },
      { OR: [{ notificationClaimedAt: null }, { notificationClaimedAt: { lt: new Date(now.getTime() - 600000) } }] },
    ] }, data: { notificationClaimedAt: now } });
    if (!claim.count) return;
    try {
      const settled = await this.prisma.subscriptionPaymentAttempt.findFirst({ where: { invoiceId: id,
        ...(row.status === "PAID" ? { status: "SUCCEEDED" } : { status: "FAILED", ...(key.startsWith("FAILED-") ? { id: key.slice(7) } : {}) }),
      }, orderBy: { settledAt: "desc" } });
      const receipt = settled ? await readPaymentReceipt(this.prisma, { orderId: settled.id, artistAccountId: row.subscription.artistAccountId }) : null;
      await this.mail.sendSubscriptionBillingNotice({ email: row.subscription.artistAccount.email, invoiceId: row.id, amountCents: row.amountCents, paid: row.status === "PAID", suspended: Boolean(row.subscription.suspendedAt),
        receipt,
        attemptKind: settled?.kind === "INITIAL" ? "INITIAL" : "RECURRING",
        periodStart: row.periodStart, periodEnd: row.periodEnd,
        attempts: row.automaticAttempts, nextRetryDate: row.nextAttemptDate?.toISOString().slice(0,10) ?? null, idempotencyKey: `premium-${id}-${key}` });
      await this.prisma.subscriptionInvoice.updateMany({ where: { id, notificationKey: key }, data: { notificationSentKey: key, notificationClaimedAt: null } });
    } catch { this.logger.warn("Premium notification pending; settlement remains committed."); }
  }
}
