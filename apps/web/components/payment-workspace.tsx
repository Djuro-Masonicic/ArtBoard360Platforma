"use client";
import { UiLoader, UiLoaderMark } from "./ui-loader";
import { UiLoadingOverlay } from "./ui-loading-overlay";
import Link from "@/components/ui-link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { newDeliverySecret } from "@/lib/portfolio-guest-transport";
import {
  amountToPercent,
  percentToAmount,
  formatPaymentAmount as money,
  paymentCopy,
  type PaymentContext,
} from "@/lib/payment-context";
import styles from "./payment-workspace.module.css";

import { AllSecureCardFields } from "./allsecure-card-fields";
import type { PaymentCustomer } from "@/lib/payment-customer";
import { PaymentDisclosures } from "./payment-disclosures";
import { PaymentBranding } from "./payment-branding";
import { PaymentReceiptDetails } from "./payment-receipt-details";
import { paymentResultDescription } from "../../api/src/modules/payments/payment-result-description";
import { paymentMerchant } from "@/lib/payment-merchant";
import { artBoardPremiumFeatures } from "@/lib/artboard-plans";
import { PREMIUM_CARD_CONSENT_TEXT } from "../../api/src/modules/payments/premium-card-consent";

type BankPhase = "idle" | "tokenizing" | "preparing" | "submitting" | "redirecting";
const progressCopy: Record<Exclude<BankPhase, "idle">, [string, string]> = {
  tokenizing: ["Pripremamo plaćanje", "Bezbjedno provjeravamo kartične podatke. Sačekaj trenutak."],
  preparing: ["Pripremamo narudžbinu", "Čuvamo podatke potrebne da se plaćanje završi."],
  submitting: ["Pokrećemo plaćanje", "Povezujemo se sa platnim sistemom. Nemoj ponovo kliknuti Plati."],
  redirecting: ["Potvrdi plaćanje kod banke", "Preusmjeravamo te na bankarsku potvrdu. Nakon potvrde vraćaš se ovdje."],
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
function AmountSlider({
  cents,
  allowed,
  onChange,
  disabled = false,
}: {
  disabled?: boolean;
  cents: number;
  allowed: number[];
  onChange: (c: number) => void;
}) {
  const p = amountToPercent(cents / 100),
    position = (percent: number) =>
      `calc(${percent}% + ${13 - 0.26 * percent}px)`;
  function point(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    const r = event.currentTarget.getBoundingClientRect();
    const selected = Math.round(
      percentToAmount(
        (100 * (event.clientX - r.left - 13)) / Math.max(1, r.width - 26),
      ) * 100,
    );
    if (allowed.includes(selected)) onChange(selected);
  }
  return (
    <div className={styles.sliderGroup}>
      <div
        className={styles.slider}
        role="slider"
        aria-label="Mjesečni iznos"
        aria-valuemin={8.9}
        aria-valuemax={30}
        aria-valuenow={cents / 100}
        aria-valuetext={money(cents)}
        aria-disabled={disabled}
        aria-describedby={disabled ? "premium-amount-lock" : undefined}
        tabIndex={disabled ? -1 : 0}
        onPointerDown={(e) => {
          if (disabled) return;
          e.preventDefault();
          e.currentTarget.focus();
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          const i = allowed.indexOf(cents);
          let next = i;
          if (["ArrowRight", "ArrowUp"].includes(e.key)) next++;
          else if (["ArrowLeft", "ArrowDown"].includes(e.key)) next--;
          else if (e.key === "Home") next = 0;
          else if (e.key === "End") next = allowed.length - 1;
          else if (e.key === "PageUp") next += 5;
          else if (e.key === "PageDown") next -= 5;
          else return;
          e.preventDefault();
          onChange(allowed[Math.max(0, Math.min(allowed.length - 1, next))]!);
        }}
      >
        <span className={styles.track} />
        <span
          className={styles.fill}
          style={{
            clipPath: `inset(0 calc(${100 - p}% - ${26 * (1 - p / 100)}px) 0 0 round 999px)`,
          }}
        />
        {[0, 20, 40, 60, 80, 100].map((tick) => (
          <span
            className={styles.tick}
            style={{
              left: position(tick),
              background:
                tick === 0 || tick === 100
                  ? "transparent"
                  : tick <= p
                    ? "#fff"
                    : "#c3c7d2",
            }}
            key={tick}
          />
        ))}
        <span className={styles.thumb} style={{ left: position(p) }} />
      </div>
      <div className={styles.ticks} aria-hidden="true">
        {[890, 1000, 1500, 2000, 2500, 3000].map((v, i) => (
          <span style={{ left: position(i * 20) }} key={v}>
            {money(v).replace(/\s+EUR$/, "")}<small> EUR</small>
          </span>
        ))}
      </div>
    </div>
  );
}
export function PaymentWorkspace({ context }: { context: PaymentContext }) {
  const router = useRouter();
  const [retryNavigating, startRetryNavigation] = useTransition();
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = summaryRef.current;
    if (!node) return;
    // Longer Premium summaries can exceed the viewport. Let their top scroll
    // normally, then keep the bottom visible rather than trapping the links.
    const resize = () => node.style.setProperty("--payment-summary-top", `${Math.min(104, window.innerHeight - node.offsetHeight - 24)}px`);
    const observer = new ResizeObserver(resize);
    observer.observe(node); window.addEventListener("resize", resize); resize();
    return () => { observer.disconnect(); window.removeEventListener("resize", resize); };
  }, []);
  const [c, setContext] = useState(context),
    [busy, setBusy] = useState(false);
  const attempt = useRef<{
      operationKey: string;
      deliverySecret: string;
    } | null>(null);
  const [amount, setAmount] = useState(c.amountCents);
  const [email, setEmail] = useState(c.buyerEmail ?? ""),
    [consent, setConsent] = useState(false),
    [cardStorageConsent, setCardStorageConsent] = useState(false),
    [error, setError] = useState("");
  const copy = paymentCopy(c),
    isPremium = c.product === "premium",
    guest = c.variant === "PORTFOLIO_GUEST",
    generator = c.product === "generator";
  const back = isPremium
    ? "/paketi"
    : generator
      ? "/generator"
      : c.portfolio?.id
        ? `/portfolio-builder/${c.portfolio.id}`
        : "/portfolio-builder";
  const renewal = c.quota?.periodEnd
    ? new Intl.DateTimeFormat("sr-Latn-ME", { dateStyle: "medium" }).format(
        new Date(c.quota.periodEnd),
      )
    : "—";
  const premiumPlan = c.variant.endsWith("PREMIUM") && !isPremium;
  const hasAllowance = Boolean(
    c.quota && (c.quota.remaining > 0 || c.quota.reserved > 0),
  );
  const paid = c.status === "PAID";
  // The API's APP_ENV/flag is authoritative, including a production Next build
  // serving the explicitly configured public staging environment.
  const sandboxMode = c.purchase?.receipt?.sandbox ?? Boolean(c.catalog.allsecureSandboxEnabled);
  const sandboxAvailable = Boolean(c.catalog.allsecureAvailable ?? c.catalog.allsecureSandboxEnabled) &&
    (isPremium && Boolean(c.account) && Boolean(c.catalog.premiumRecurringEnabled) || c.product === "portfolio" || (generator && Boolean(c.account) && c.catalog.generatorAvailable));
  const [bankAttempted, setBankAttempted] = useState(Boolean(c.purchase?.allsecureStarted));
  const [bankMessage, setBankMessage] = useState("");
  const [bankPhase, setBankPhase] = useState<BankPhase>("idle");
  const [checkingStatus, setCheckingStatus] = useState(false);
  const bankLock = useRef(false);
  const tokenizing = useRef(false);
  const bankStarted = bankAttempted || Boolean(c.purchase?.allsecureStarted);
  const premiumAmountEditable = isPremium && c.checkoutAvailable && !c.amountLocked && !bankStarted && !paid && !busy && bankPhase === "idle" &&
    (!c.purchase || c.purchase.status === "PENDING");
  function changePremiumAmount(value: number) {
    if (!premiumAmountEditable || bankLock.current || tokenizing.current || value === amount) return;
    // A prepared CREATED attempt is never charged on change. A new explicit
    // preparation replaces it under the same server-side owner lock as debit.
    attempt.current = null; setAmount(value); setError(""); setBankMessage("");
    setContext(old => ({ ...old, amountCents: value, amountLocked: false, purchase: null, status: "UNAVAILABLE" }));
    window.history.replaceState(null, "", "/pretplata/placanje?proizvod=premium");
  }
  const sandbox = sandboxAvailable || bankStarted;
  const bankTerminal = ["PAID", "FAILED", "CANCELED"].includes(c.purchase?.status ?? "");
  const failureReceipt = c.purchase?.receipt?.status === "FAILED" ? c.purchase.receipt : null;
  const failureReason = paymentResultDescription(failureReceipt ?? { status: "FAILED" });
  const canRetry = sandboxAvailable && c.checkoutAvailable && Boolean(c.purchase) &&
    (c.purchase?.status === "FAILED" || (isPremium && c.purchase?.status === "CANCELED"));
  const progress = bankPhase !== "idle" && !bankTerminal ? progressCopy[bankPhase] : null;
  const verificationTitle = paid ? "Plaćanje je uspješno"
    : c.purchase?.status === "FAILED" ? "Plaćanje nije uspjelo"
    : c.purchase?.status === "CANCELED" ? "Plaćanje je otkazano"
    : bankMessage ? "Potvrda plaćanja još nije dostupna" : "Provjeravamo uplatu";

  async function refreshBankStatus(id: string, signal?: AbortSignal) {
    const timeout = AbortSignal.timeout(10_000);
    const statusPath = isPremium ? `/api/artist/subscription/billing/attempts/${id}` : generator ? `/api/artist/promotions/purchases/${id}` : `/api/portfolio-commerce/purchases/${id}`;
    const response = await fetch(statusPath, {
      cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const data = await response.json();
    if (!response.ok) throw Error("Status narudžbine nije dostupan. Sačekaj prije novog pokušaja.");
    if (signal?.aborted) return;
    setContext(old => ({ ...old, status: data.status,
      purchase: { id, status: data.status, allsecureStarted: Boolean(data.allsecureStarted), receipt: data.receipt ?? null } }));
    setBankAttempted(Boolean(data.allsecureStarted));
    return data.status as string;
  }

  useEffect(() => {
    const id = c.purchase?.id;
    if (!id || !bankStarted || ["PAID", "FAILED", "CANCELED"].includes(c.purchase?.status ?? "")) return;
    const abort = new AbortController();
    const waiting = "Potvrda još nije stigla. Automatska provjera je zaustavljena. Koristi Provjeri status; ne pokreći novu uplatu.";
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;
    // A wall-clock deadline also covers slow requests and a background tab.
    // Each request only reads our order; it never submits another bank debit.
    const deadline = setTimeout(() => {
      clearTimeout(timer);
      abort.abort();
      setBankMessage(waiting);
    }, 120_000);
    const check = async () => {
      try {
        const status = await refreshBankStatus(id, abort.signal);
        if (status && ["PAID", "FAILED", "CANCELED"].includes(status)) { clearTimeout(deadline); return; }
      } catch {
        if (abort.signal.aborted) return;
        clearTimeout(deadline);
        setBankMessage("Automatska provjera statusa trenutno nije dostupna. Koristi Provjeri status; ne pokreći novu uplatu.");
        return;
      }
      if (!abort.signal.aborted && ++checks < 60) timer = setTimeout(() => void check(), 2000);
      else if (!abort.signal.aborted) { clearTimeout(deadline); setBankMessage(waiting); }
    };
    timer = setTimeout(() => void check(), 1000);
    return () => { abort.abort(); clearTimeout(timer); clearTimeout(deadline); };
  }, [c.purchase?.id, c.purchase?.status, bankStarted]);

  async function prepareOrder() {
    if (!sandboxAvailable || !c.checkoutAvailable || bankLock.current || bankStarted || busy || paid || c.purchase || !consent || isPremium && !cardStorageConsent) return;
    bankLock.current = true;
    setBusy(true);
    setError("");
    setBankMessage("");
    setBankPhase("preparing");
    try {
      if (!isPremium && !generator && (!c.portfolio?.id || hasAllowance)) throw Error("Pripremi narudžbinu u Portfolio Builderu. Raspoloživi izvoz se koristi bez plaćanja.");
      attempt.current ??= { operationKey: crypto.randomUUID(), deliverySecret: newDeliverySecret() };
      const prepared = await fetch(isPremium ? "/api/artist/subscription/billing/intents" : generator ? "/api/artist/promotions/purchases" : `/api/portfolio-commerce/projects/${c.portfolio!.id}/purchase`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isPremium ? { amountCents: amount, operationKey: attempt.current.operationKey, consent, cardStorageConsent } : generator ? { operationKey: attempt.current.operationKey } : attempt.current), cache: "no-store", signal: AbortSignal.timeout(35000),
      });
      const purchase = await prepared.json();
      if (!prepared.ok) throw Error(Array.isArray(purchase.message) ? purchase.message.join(" ") : purchase.message || "Priprema narudžbine nije uspjela.");
      if (typeof purchase.id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(purchase.id) ||
        !["PENDING", "PAID", "FAILED", "CANCELED"].includes(purchase.status)) throw Error("Priprema narudžbine nije pouzdano potvrđena. Pokušaj ponovo.");
      if (purchase.amountCents !== undefined && purchase.amountCents !== amount) throw Error("Iznos pripremljene narudžbine se razlikuje. Osvježi stranicu prije plaćanja.");
      const id = purchase.id;
      setContext(old => ({ ...old, amountLocked: isPremium ? Boolean(c.amountLocked || purchase.allsecureStarted) : true, amountCents: amount,
        status: purchase.status, purchase: { id, status: purchase.status, allsecureStarted: Boolean(purchase.allsecureStarted) } }));
      // A return address is safe to persist; never put delivery secrets in URLs.
      window.history.replaceState(null, "", `/pretplata/placanje?proizvod=${c.product}&narudzbina=${id}`);
      if (purchase.status !== "PENDING" || purchase.allsecureStarted) {
        await refreshBankStatus(id);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Priprema narudžbine nije uspjela."); }
    finally { bankLock.current = false; setBusy(false); setBankPhase("idle"); }
  }

  async function paySandbox(transactionToken: string, customer: PaymentCustomer) {
    if (!sandboxAvailable || bankLock.current || bankStarted || busy || paid) return;
    if (!consent) throw Error("Prihvati uslove kupovine prije plaćanja.");
    if (isPremium && !cardStorageConsent) throw Error("Potvrdi čuvanje kartice kod AllSecurea za automatsku obnovu Premium pretplate.");
    if (!c.purchase || c.purchase.status !== "PENDING") throw Error("Prvo pripremi narudžbinu prije unosa kartice.");
    if (guest && !email.trim()) throw Error("Provjeri e-mail i prihvati uslove korišćenja.");
    bankLock.current = true;
    setBusy(true);
    setError("");
    setBankMessage("");
    const id = c.purchase.id;
    let redirecting = false;
    try {
      setBankAttempted(true);
      setBankPhase("submitting");
      const debitPath = isPremium ? `/api/artist/subscription/billing/attempts/${id}/allsecure-payment` : generator ? `/api/artist/promotions/purchases/${id}/allsecure-payment` : `/api/portfolio-commerce/purchases/${id}/allsecure-payment`;
      const response = await fetch(debitPath, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionToken, customer, consent: true, termsVersion: paymentMerchant.paymentTermsVersion, ...(isPremium ? { cardStorageConsent } : {}) }), cache: "no-store", signal: AbortSignal.timeout(35_000),
      });
      const result = await response.json();
      if (!response.ok) throw Error(Array.isArray(result.message) ? result.message.join(" ") : result.message || "Odgovor o naplati nije primljen.");
      if (result.success && result.returnType === "REDIRECT") {
        const url = new URL(result.redirectUrl);
        if (url.protocol !== "https:" || url.username || url.password) throw Error("Adresa za potvrdu plaćanja nije ispravna.");
        setBankPhase("redirecting");
        // Let the progress message paint before leaving the page.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        window.location.assign(url.toString());
        redirecting = true;
        return;
      }
      setBankMessage(!result.success || result.returnType === "ERROR"
        ? "AllSecure je odbio zahtjev. Provjeri status narudžbine prije novog pokušaja."
        : ["FINISHED", "PENDING"].includes(result.returnType)
          ? "Zahtjev je poslat. Čekamo provjerenu serversku potvrdu plaćanja."
          : "Ovaj odgovor zahtijeva dodatnu obradu. Ne ponavljaj uplatu; provjeri status narudžbine.");
      await refreshBankStatus(id!);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Odgovor o naplati nije primljen.");
      if (id) await refreshBankStatus(id).catch(() => {});
    } finally {
      bankLock.current = false;
      if (!redirecting) { setBusy(false); setBankPhase("idle"); }
    }
  }
  async function retryPayment() {
    if (!canRetry || busy || retryNavigating || bankLock.current) return;
    setError("");
    if (isPremium) {
      // Existing billing intents enforce ownership, amount and unresolved
      // attempts on the server; only a new explicit card submission pays.
      attempt.current = null;
      setContext(old => ({ ...old, purchase: null, status: "UNAVAILABLE", amountLocked: true }));
      setBankAttempted(false); setBankMessage(""); setBankPhase("idle"); setConsent(false); setCardStorageConsent(false);
      window.history.replaceState(null, "", "/pretplata/placanje?proizvod=premium");
      return;
    }
    bankLock.current = true; setBusy(true);
    try {
      const prefix = generator ? "/api/artist/promotions" : "/api/portfolio-commerce";
      const response = await fetch(`${prefix}/purchases/${c.purchase!.id}/retry`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
        cache: "no-store", signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.message || "Ponovni pokušaj trenutno nije dostupan.");
      startRetryNavigation(() => router.replace(`/pretplata/placanje?proizvod=${c.product}&narudzbina=${result.id}`));
    } catch (e) { setError(e instanceof Error ? e.message : "Priprema ponovnog pokušaja nije uspjela."); }
    finally { bankLock.current = false; setBusy(false); }
  }
  return (
    <div className={styles.frame}>
      <UiLoadingOverlay active={Boolean(progress) || busy || retryNavigating} label={progress?.[0] || (canRetry ? "Pripremamo ponovni pokušaj" : "Obrađujemo testno plaćanje")}
        detail={progress?.[1] || "Sačekaj potvrdu. Ne pokreći novu uplatu."} dataAttributes={progress ? { "data-payment-progress": bankPhase } : undefined} />
      <section className={styles.page} aria-labelledby="payment-title" inert={Boolean(progress)}>
        <div className={styles.inner}>
          <Link className={styles.back} href={back}>
            <span aria-hidden="true">←</span>
            {isPremium
              ? "Nazad na pakete"
              : generator
                ? c.catalog.generatorAvailable
                  ? "Nazad u Generator"
                  : "Nazad na nalog"
                : "Nazad u Portfolio Builder"}
          </Link>
          <div className={styles.grid}>
            <div className={styles.left} ref={summaryRef}>
              <h1 id="payment-title" className={styles.title}>
                {isPremium ? (
                  <>
                    Izaberi svoj <span className={styles.gradient}>iznos.</span>
                  </>
                ) : (
                  copy.title
                )}
              </h1>
              <p className={styles.intro}>{copy.description}</p>
              <section
                className={`${styles.card} ${styles.priceCard}`}
                aria-label={
                  isPremium ? "Mjesečni iznos članstva" : "Cijena kupovine"
                }
              >
                <div className={styles.priceHeading}>
                  <div className={styles.priceLine}>
                    <strong
                      className={`${styles.price} ${styles.gradient}`}
                      data-price="large"
                    >
                      {money(amount).replace(" €", "€")}
                    </strong>
                    <span>/ {isPremium ? "mjesečno" : "jednokratno"}</span>
                  </div>
                  {isPremium || generator ? (
                    <p className={styles.priceNote}>
                      {isPremium
                        ? "Isti Premium pristup za svaki iznos."
                        : "Set od 10 Instagram objava."}
                    </p>
                  ) : null}
                </div>
                {isPremium ? (
                  <>
                    <AmountSlider
                      cents={amount}
                      allowed={c.catalog.premiumAmountsCents}
                      disabled={!premiumAmountEditable}
                      onChange={changePremiumAmount}
                    />
                    {!premiumAmountEditable && <p id="premium-amount-lock" className={styles.footnote} role="note">{bankStarted && !bankTerminal
                      ? "Iznos je zaključan dok čekamo potvrdu prethodne naplate. Provjeri status; ne pokreći novu uplatu."
                      : c.amountLocked ? "Iznos je vezan za postojeći račun. Prvo provjeri ili izmiri taj račun; iznos narednog perioda mijenja se u pretplati."
                        : paid ? "Ova uplata je završena. Iznos narednog perioda možeš promijeniti u pretplati."
                          : "Promjena iznosa trenutno nije dostupna. Sačekaj završetak obrade ili dostupnost plaćanja."}</p>}
                    <div className={styles.benefits}>
                      <h3 data-ab-type="eyebrow">Premium uključuje</h3>
                      <ul>
                        {artBoardPremiumFeatures.map(({ label, comingSoon }) => (
                          <li key={label}>
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.4"
                              aria-hidden="true"
                            >
                              <path d="M5 12.5l4.2 4.2L19 7" />
                            </svg>
                            <span>
                              {label}
                              {comingSoon ? <small>Uskoro</small> : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                ) : (
                  <div className={styles.priceRows}>
                    {generator ? (
                      <>
                        <Row
                          label={
                            premiumPlan
                              ? "Instagram objave"
                              : "Besplatna objava"
                          }
                          value={
                            c.catalog.generatorAvailable
                              ? `${c.quota?.used ?? 0} od ${c.quota?.limit ?? 1} iskorišćeno`
                              : "Podaci još nijesu dostupni"
                          }
                        />
                        <Row
                          label="Set od 10 dodatnih objava"
                          value={money(amount)}
                        />
                      </>
                    ) : guest ? (
                      <>
                        <Row
                          label="Prvi export uz besplatan nalog"
                          value="Besplatno"
                        />
                        <Row label="Export bez naloga" value={money(amount)} />
                      </>
                    ) : (
                      <>
                        <Row
                          label={
                            premiumPlan
                              ? "Portfolio Builder exporti"
                              : hasAllowance
                                ? "Raspoloživi exporti"
                                : "Besplatan export · iskorišćen"
                          }
                          value={
                            premiumPlan
                              ? `${c.quota?.used ?? 0} od ${c.quota?.limit ?? 5}`
                              : hasAllowance
                                ? String(c.quota?.remaining ?? 0)
                                : "Besplatno"
                          }
                        />
                        <Row
                          label={
                            premiumPlan
                              ? "Dodatni export"
                              : "Svaki sljedeći export"
                          }
                          value={money(amount)}
                        />
                      </>
                    )}
                    {premiumPlan ? (
                      <Row
                        label="Obnova Premium limita"
                        value={
                          generator && !c.catalog.generatorAvailable
                            ? "Još nije povezana"
                            : renewal
                        }
                      />
                    ) : (
                      <>
                        <Row
                          label={`Uz Premium, od ${money(c.catalog.premiumAmountsCents[0]!)} mjesečno`}
                          value={
                            generator
                              ? "10 objava mjesečno"
                              : "5 exporta mjesečno"
                          }
                        />
                        <Link
                          className={styles.upgrade}
                          href="/artist/subscribe"
                        >
                          {generator
                            ? "Objavljuješ češće? "
                            : guest
                              ? "Izvoziš češće? "
                              : ""}
                          Izaberi Premium →
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </section>
            </div>
            <form
              className={`${styles.card} ${styles.details}`}
              aria-label="Detalji plaćanja"
              onSubmit={(e) => {
                e.preventDefault();
                if (!sandbox)
                  setError(
                    "AllSecure plaćanje još nije dostupno. Ništa nije naplaćeno.",
                  );
              }}
            >
              <h2>Detalji plaćanja</h2>
              {sandbox && bankStarted && <div className={styles.paymentResult} data-payment-result={paid ? "paid" : bankTerminal ? "failed" : "pending"} role="status" aria-live="polite" aria-atomic="true">
                {!bankTerminal && !bankMessage ? <UiLoaderMark /> : <span className={styles.resultIcon} aria-hidden="true">{paid ? "✓" : bankTerminal ? "!" : "…"}</span>}
                <div><strong>{verificationTitle}</strong><p>{paid
                  ? isPremium ? "Premium je aktivan. Potvrdu šaljemo na e-mail tvog naloga." : generator ? "Dopuna je dodata na tvoj nalog. Možeš se vratiti u Generator." : "Tvoj PDF je otključan. Preuzmi ga dugmetom ispod."
                  : c.purchase?.status === "FAILED" ? `Razlog odbijanja: ${failureReason}`
                  : bankTerminal ? "Ovaj pokušaj nije potvrdio uplatu. Plaćene mogućnosti nijesu otključane." : "Sačekaj serversku potvrdu. Povratak sa bankarske stranice sam po sebi ne potvrđuje uplatu. Nemoj ponavljati plaćanje."}</p>
                  {!paid && c.purchase?.status === "FAILED" && failureReceipt?.responseCode ? <p>Kod rezultata: {failureReceipt.responseCode}</p> : null}</div>
              </div>}
              {sandboxMode ? (
                <div className={styles.mockBanner}><strong>AllSecure sandbox · bez stvarne naplate</strong>
                  <span>Koristi samo testnu karticu koju je odobrio AllSecure. {isPremium ? "Premium se aktivira nakon provjerene serverske potvrde." : generator ? "Krediti se dodaju nakon provjerene serverske potvrde." : "PDF se otključava nakon provjerene serverske potvrde."}</span></div>
              ) : null}
              <div className={styles.summary}>
                {isPremium ? (
                  <Row
                    label="ArtBoard Premium"
                    value={`${money(amount)} / mj.`}
                  />
                ) : generator ? (
                  <>
                    <Row label="Proizvod" value="Dopuna za Generator" />
                    <Row label="Sadržaj" value="10 Instagram objava" />
                    <Row label="Važenje" value="Ne ističe dok ih ne potrošiš" />
                    <Row
                      label="Koristi se u"
                      value="Generator promotivnih materijala"
                    />
                    <Row
                      label="Nalog"
                      value={
                        c.quota?.plan === "PREMIUM"
                          ? "Premium"
                          : c.account
                            ? "Free"
                            : "Potrebna prijava"
                      }
                    />
                  </>
                ) : c.portfolio ? (
                  <>
                    <Row label="Portfolio" value={c.portfolio.title} />
                    <Row label="Stil" value={c.portfolio.style} />
                    <Row label="Format" value={c.portfolio.format} />
                    <Row
                      label="Broj strana"
                      value={String(c.portfolio.pageCount)}
                    />
                    <Row label="Jezik" value={c.portfolio.language} />
                  </>
                ) : (
                  <p className={styles.help}>
                    Pripremi portfolio u editoru da bi se prikazali stvarni
                    podaci narudžbine.
                  </p>
                )}
                {!isPremium ? (
                  <Row
                    label={
                      generator
                        ? "Dopuna za Generator · 10 objava"
                        : "Portfolio Builder export"
                    }
                    value={money(amount)}
                  />
                ) : null}
                <Row
                  label={sandboxMode ? "Testna naplata" : "Naplata"}
                  value={
                    sandboxMode ? isPremium ? "AllSecure sandbox · mjesečno" : "AllSecure sandbox · jednokratno" : isPremium
                        ? "Mjesečno"
                        : "Jednokratno"
                  }
                />
              </div>
              <div className={styles.total}>
                <span>
                  {sandboxMode ? "Iznos sandbox testa · bez naplate"  : "Ukupno danas"}
                </span>
                <strong data-price="total">{money(amount)}</strong>
              </div>
              {!isPremium && c.account ? (
                <section className={styles.account}>
                  <h3 data-ab-type="eyebrow">Tvoj nalog</h3>
                  <div className={styles.identity}>
                    <span aria-hidden="true">
                      {(c.account.name || c.account.email)
                        .slice(0, 1)
                        .toUpperCase()}
                    </span>
                    <strong>{c.account.email}</strong>
                  </div>
                  <p>
                    {generator
                      ? c.catalog.generatorAvailable
                        ? "Objave iz seta dodaju se nakon serverske potvrde uplate."
                        : "Saldo Generatora još nije povezan sa naplatom."
                      : "Draft i PDF se čuvaju u tvom nalogu."}
                  </p>
                </section>
              ) : null}
              {guest ? (
                <section className={styles.guest}>
                  <h3 data-ab-type="eyebrow">E-mail za račun</h3>
                  <label>
                    <span className={styles.srOnly}>E-mail za račun</span>
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="ime@primjer.me"
                      required
                      value={email}
                      readOnly={Boolean(c.purchase)}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <p>
                    Na ovaj e-mail šaljemo potvrdu kupovine i link za preuzimanje PDF-a. Za
                    kupovinu ti ne treba nalog.
                  </p>
                  {c.purchase ? (
                    <p>
                      E-mail pripremljene narudžbine se ne može mijenjati.
                      Potvrdu šaljemo nakon potvrđene uplate.
                    </p>
                  ) : null}
                  <Link href="/prijava">
                    Napravi nalog i prvi export dobij besplatno
                  </Link>
                </section>
              ) : null}
              <dl className={styles.orderSummary} aria-label="Sažetak narudžbine">
                <div><dt>Trgovac</dt><dd>{paymentMerchant.legalName}</dd></div>
                {c.purchase && <div><dt>Broj narudžbine</dt><dd className={styles.orderNumber}>{c.purchase.id}</dd></div>}
                <div><dt>Iznos za plaćanje (EUR)</dt><dd>{money(amount)}</dd></div>
                <div><dt>Digitalna dostava</dt><dd>Besplatna · 0 €</dd></div>
              </dl>
              <PaymentBranding />
              {isPremium && sandbox && !paid && !bankStarted && <label className={styles.consent}><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>Saglasan/na sam sa mjesečnom naplatom {money(amount)} do otkazivanja. Obnova je na datum dospijeća u 18:30 (Crna Gora). Ako nema dovoljno sredstava, najviše tri pokušaja na različite dane. Prihvatam <Link href="/uslovi-koriscenja">Uslove korišćenja</Link>.</span></label>}
              {isPremium && sandbox && !paid && !bankStarted && <label className={styles.consent} data-payment-card-consent=""><input type="checkbox" required checked={cardStorageConsent} onChange={e => setCardStorageConsent(e.target.checked)} /><span>{PREMIUM_CARD_CONSENT_TEXT}</span></label>}
              {!isPremium && !paid && !bankStarted ? (
                <label className={styles.consent}>
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <span>
                    Prihvatam{" "}
                    <Link href="/uslovi-koriscenja">Uslove korišćenja</Link> i{" "}
                    <Link href="/uslovi-koriscenja#privatnost">
                      Politiku privatnosti
                    </Link>
                    .
                  </span>
                </label>
              ) : null}
              {sandboxAvailable && !paid && !bankStarted && !c.purchase && <>
                <button className={styles.submit} type="button" disabled={busy || !consent || isPremium && !cardStorageConsent || !c.checkoutAvailable || (!isPremium && !generator && (!c.portfolio?.id || hasAllowance))}
                  onClick={event => { if (event.currentTarget.form?.reportValidity()) void prepareOrder(); }}>
                  Nastavi na unos kartice
                </button>
                <p className={styles.footnote}>Pripremi narudžbinu i provjeri njen broj prije unosa kartice. Ovim korakom se ništa ne naplaćuje.</p>
              </>}
              {sandboxAvailable && sandbox && !paid && !bankStarted && c.purchase?.status === "PENDING" && consent && (!isPremium || cardStorageConsent) && (
                <AllSecureCardFields live={Boolean(c.catalog.allsecureLiveEnabled)} onToken={paySandbox} amountLabel={money(amount)} buyerName={c.account?.name} buyerPhone={c.account?.phone}
                  onTokenizing={active => { tokenizing.current = active; setBankPhase(current => active ? "tokenizing" : current === "tokenizing" ? "idle" : current); }}
                  disabled={busy || !c.checkoutAvailable || !consent || isPremium && !cardStorageConsent || (!isPremium && !generator && !c.purchase && (!c.portfolio?.id || hasAllowance))} />
              )}
              {sandboxAvailable && !paid && !bankStarted && !consent && <p className={styles.notice}>Za prikaz kartičnih polja prvo prihvati uslove kupovine.</p>}
              {sandboxAvailable && isPremium && !paid && !bankStarted && consent && !cardStorageConsent && <p className={styles.notice}>Za nastavak Premium pretplate potvrdi i čuvanje kartice za automatske obnove.</p>}
              {c.purchase?.receipt && <PaymentReceiptDetails receipt={c.purchase.receipt} />}
              <PaymentDisclosures checkout />
              {(!sandbox || paid || bankStarted || bankTerminal || Boolean(bankMessage)) && <p className={styles.notice} role="status">
                {sandbox
                  ? paid ? isPremium ? "Premium uplata je potvrđena na serveru. Članstvo je aktivirano." : generator ? "Plaćanje je potvrđeno na serveru. Dodato je 10 objava na tvoj nalog." : "Plaćanje je potvrđeno na serveru. PDF je dostupan za preuzimanje."
                    : c.purchase?.status === "FAILED" ? isPremium ? "Uplata nije uspjela. Premium nije aktiviran ovom uplatom." : generator ? "Plaćanje nije uspjelo. Krediti nijesu dodati." : "Plaćanje nije uspjelo. PDF nije otključan."
                    : c.purchase?.status === "CANCELED" ? "Plaćanje je otkazano. Ova narudžbina nije plaćena."
                    : bankMessage || "Čekamo serversku potvrdu. Ne pokreći novu uplatu."
                  : (c.status === "PAID"
                      ? "Plaćanje je potvrđeno na serveru."
                      : c.status === "FAILED"
                        ? generator ? "Plaćanje nije uspjelo. Krediti nijesu dodati." : "Plaćanje nije uspjelo. PDF nije otključan."
                        : c.status === "ALREADY_PREMIUM"
                          ? "Premium je već aktivan. Promjena mjesečnog iznosa čeka povezivanje naplate; ovim izborom ne mijenjaš postojeću pretplatu."
                          : c.product === "generator"
                            ? "AllSecure naplata još nije dostupna. Krediti se dodaju tek nakon potvrđene uplate. Ništa nije naplaćeno."
                            : "AllSecure plaćanje još nije dostupno. Podaci kartice se ne prikupljaju i ništa nije naplaćeno.")}
              </p>}
              {sandbox && bankStarted && c.purchase && !bankTerminal && <button type="button" className={styles.upgrade}
                disabled={busy || checkingStatus} onClick={async () => { setError(""); setCheckingStatus(true); try { await refreshBankStatus(c.purchase!.id); } catch(e) { setError(e instanceof Error ? e.message : "Status trenutno nije dostupan."); } finally { setCheckingStatus(false); } }}>
                {checkingStatus ? <UiLoader variant="inline" label="Provjeravamo status…" /> : "Provjeri status"}
              </button>}
              {!sandbox && !paid && <button className={styles.submit} type="button" disabled>Plaćanje trenutno nije dostupno</button>}
              {!c.account && !guest && (
                <Link className={styles.upgrade} href="/artist/login">
                  Prijavi se za plaćanje
                </Link>
              )}
              {paid && (generator || isPremium) && (
                <Link
                  className={styles.upgrade}
                  href={
                    generator
                      ? "/generator"
                      : "/artist/subscription"
                  }
                >
                  {generator
                    ? "Otvori Generator i provjeri kredite"
                    : "Pregledaj testno Premium članstvo"}
                </Link>
              )}
              {canRetry && <div className={styles.retry}>
                <p>Sadržaj i iznos ostaju isti. Ponovo unesi karticu i potvrdi plaćanje; klik na ovo dugme ne pokreće naplatu.</p>
                <button className={styles.submit} type="button" disabled={busy || retryNavigating} onClick={() => void retryPayment()}>Pokušaj ponovo</button>
              </div>}
              {c.product === "portfolio" && c.purchase?.status === "PAID" ? (
                <a
                  className={styles.download}
                  href={`/api/portfolio-commerce/purchases/${c.purchase.id}/pdf`}
                >
                  Preuzmi PDF
                </a>
              ) : null}
              {c.product === "portfolio" && hasAllowance ? (
                <Link className={styles.upgrade} href={back}>
                  Vrati se i iskoristi raspoloživ izvoz
                </Link>
              ) : null}
              {error ? <p role="alert">{error}</p> : null}
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
