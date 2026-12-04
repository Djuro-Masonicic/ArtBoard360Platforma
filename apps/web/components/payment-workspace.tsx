"use client";
import { UiLoader, UiLoaderMark } from "./ui-loader";
import { UiLoadingOverlay } from "./ui-loading-overlay";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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

type BankPhase = "idle" | "tokenizing" | "preparing" | "submitting" | "redirecting";
const progressCopy: Record<Exclude<BankPhase, "idle">, [string, string]> = {
  tokenizing: ["Pripremamo plaćanje", "Bezbjedno provjeravamo kartične podatke. Sačekaj trenutak."],
  preparing: ["Pripremamo narudžbinu", "Čuvamo podatke potrebne da se plaćanje završi."],
  submitting: ["Pokrećemo plaćanje", "Povezujemo se sa platnim sistemom. Nemoj ponovo kliknuti Plati."],
  redirecting: ["Potvrdi plaćanje kod banke", "Preusmjeravamo te na bankarsku potvrdu. Nakon potvrde vraćaš se ovdje."],
};

const benefits = [
  "Neograničeno uređivanje profila i radova",
  "Automatsko povezivanje profila i portfolija",
  "10 Instagram objava mjesečno (10 dodatnih za 4,90 €)",
  "5 Portfolio Builder exporta mjesečno (dodatni 4,90 €)",
  "Neograničen export QR vizit kartica",
  "Pristup ArtBoard Edu sadržajima",
  "Mogućnost kreiranja i prodaje Edu sadržaja",
];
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
}: {
  cents: number;
  allowed: number[];
  onChange: (c: number) => void;
}) {
  const p = amountToPercent(cents / 100),
    position = (percent: number) =>
      `calc(${percent}% + ${13 - 0.26 * percent}px)`;
  function point(event: React.PointerEvent<HTMLDivElement>) {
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
        tabIndex={0}
        onPointerDown={(e) => {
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
            {money(v)}
          </span>
        ))}
      </div>
    </div>
  );
}
function CardFields({ method }: { method: PaymentContext["paymentMethod"] }) {
  if (method)
    return (
      <section className={styles.method}>
        <h3 data-ab-type="eyebrow">Način plaćanja</h3>
        <strong>
          Platna kartica · {method.brand} ···· {method.last4}
        </strong>
        <p>Ista kao za Premium članstvo</p>
      </section>
    );
  return (
    <section
      className={styles.cardFields}
      aria-label="Podaci o kartici — plaćanje još nije dostupno"
    >
      <h3 data-ab-type="eyebrow">Podaci o kartici</h3>
      <div className={styles.fields}>
        <label>
          Ime na kartici
          <input disabled autoComplete="off" placeholder="Ime i prezime" />
        </label>
        <label>
          Broj kartice
          <input
            disabled
            autoComplete="off"
            inputMode="numeric"
            placeholder="1234 5678 9012 3456"
          />
        </label>
        <div className={styles.fieldPair}>
          <label>
            Datum isteka
            <input disabled autoComplete="off" placeholder="MM / GG" />
          </label>
          <label>
            CVC
            <input disabled autoComplete="off" placeholder="123" />
          </label>
        </div>
      </div>
    </section>
  );
}
export function PaymentWorkspace({ context }: { context: PaymentContext }) {
  const [c, setContext] = useState(context),
    [busy, setBusy] = useState(false),
    [mockMessage, setMockMessage] = useState(""),
    [mockStatus, setMockStatus] = useState("");
  const attempt = useRef<{
      operationKey: string;
      deliverySecret: string;
    } | null>(null),
    router = useRouter();
  const [amount, setAmount] = useState(
    c.product === "premium" && !c.purchase && !c.amountLocked ? c.catalog.premiumAmountsCents[0]! : c.amountCents,
  );
  const [email, setEmail] = useState(c.buyerEmail ?? ""),
    [consent, setConsent] = useState(false),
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
  const mock = Boolean(c.catalog.mockPaymentsEnabled),
    paid = mockStatus === "PAID" || c.status === "PAID";
  // The API's APP_ENV/flag is authoritative, including a production Next build
  // serving the explicitly configured public staging environment.
  const sandboxAvailable = Boolean(c.catalog.allsecureSandboxEnabled) &&
    (isPremium && Boolean(c.account) && Boolean(c.catalog.premiumRecurringEnabled) || c.product === "portfolio" || (generator && Boolean(c.account) && c.catalog.generatorAvailable));
  const [paymentMode, setPaymentMode] = useState<"mock" | "sandbox">(
    c.purchase?.allsecureStarted || isPremium && c.catalog.premiumRecurringEnabled || !mock ? "sandbox" : "mock",
  );
  const [bankAttempted, setBankAttempted] = useState(Boolean(c.purchase?.allsecureStarted));
  const [bankMessage, setBankMessage] = useState("");
  const [bankPhase, setBankPhase] = useState<BankPhase>("idle");
  const [checkingStatus, setCheckingStatus] = useState(false);
  const bankLock = useRef(false);
  const bankStarted = bankAttempted || Boolean(c.purchase?.allsecureStarted);
  const sandbox = (sandboxAvailable && paymentMode === "sandbox") || bankStarted;
  const bankTerminal = ["PAID", "FAILED", "CANCELED"].includes(c.purchase?.status ?? "");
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
      purchase: { id, status: data.status, allsecureStarted: Boolean(data.allsecureStarted) } }));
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

  async function paySandbox(transactionToken: string) {
    if (!sandboxAvailable || bankLock.current || bankStarted || busy || paid) return;
    if (isPremium && !consent) throw Error("Prihvati saglasnost za mjesečnu naplatu.");
    if (guest && (!consent || !email.trim())) throw Error("Provjeri e-mail i prihvati uslove korišćenja.");
    bankLock.current = true;
    setBusy(true);
    setError("");
    setBankMessage("");
    let id = c.purchase?.id;
    let redirecting = false;
    try {
      if (!id) {
        setBankPhase("preparing");
        if (!isPremium && !generator && (!c.portfolio?.id || hasAllowance)) throw Error("Pripremi narudžbinu u Portfolio Builderu. Raspoloživi izvoz se koristi bez plaćanja.");
        attempt.current ??= { operationKey: crypto.randomUUID(), deliverySecret: newDeliverySecret() };
        const prepared = await fetch(isPremium ? "/api/artist/subscription/billing/intents" : generator ? "/api/artist/promotions/purchases" : `/api/portfolio-commerce/projects/${c.portfolio!.id}/purchase`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(isPremium ? { amountCents: amount, operationKey: attempt.current.operationKey, consent } : generator ? { operationKey: attempt.current.operationKey } : attempt.current), cache: "no-store", signal: AbortSignal.timeout(35000),
        });
        const purchase = await prepared.json();
        if (!prepared.ok) throw Error(Array.isArray(purchase.message) ? purchase.message.join(" ") : purchase.message || "Priprema narudžbine nije uspjela.");
        id = purchase.id as string;
        setContext(old => ({ ...old, amountCents: purchase.amountCents ?? amount,
          purchase: { id: id!, status: purchase.status, allsecureStarted: Boolean(purchase.allsecureStarted) } }));
        // Keep a return address in the URL, but never put the delivery secret there.
        window.history.replaceState(null, "", `/pretplata/placanje?proizvod=${c.product}&narudzbina=${id}`);
        if (purchase.status !== "PENDING" || purchase.allsecureStarted) {
          await refreshBankStatus(id!);
          return;
        }
      }
      setBankAttempted(true);
      setBankPhase("submitting");
      const debitPath = isPremium ? `/api/artist/subscription/billing/attempts/${id}/allsecure-payment` : generator ? `/api/artist/promotions/purchases/${id}/allsecure-payment` : `/api/portfolio-commerce/purchases/${id}/allsecure-payment`;
      const response = await fetch(debitPath, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionToken }), cache: "no-store", signal: AbortSignal.timeout(35_000),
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
  async function simulate(outcome: "success" | "failure" | "cancel") {
    if (busy || bankLock.current || bankStarted) return;
    setBusy(true);
    setError("");
    setMockMessage("");
    try {
      attempt.current ??= {
        operationKey: crypto.randomUUID(),
        deliverySecret: newDeliverySecret(),
      };
      const post = async (path: string, body: unknown) => {
        const response = await fetch(`/api/portfolio-commerce/${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok)
          throw Error(
            Array.isArray(data.message)
              ? data.message.join(" ")
              : data.message || "Testno plaćanje nije uspjelo.",
          );
        return data;
      };
      let path: string, body: unknown;
      if (c.product === "portfolio") {
        let id = c.purchase?.id;
        if (!id) {
          if (!c.portfolio?.id)
            throw Error("Pripremi narudžbinu u Portfolio Builderu.");
          id = (
            await post(`projects/${c.portfolio.id}/purchase`, attempt.current)
          ).id;
          setContext((old) => ({
            ...old,
            purchase: { id: id!, status: "PENDING" },
          }));
        }
        path = `purchases/${id}/mock-payment`;
        body = { outcome };
      } else {
        path = `mock/${c.product}`;
        body = {
          outcome,
          operationKey: attempt.current.operationKey,
          ...(isPremium ? { amountCents: amount } : {}),
        };
      }
      const result = await post(path, body);
      setContext(result.context);
      setMockStatus(result.status);
      setMockMessage(result.message);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.frame}>
      <UiLoadingOverlay active={Boolean(progress) || busy} label={progress?.[0] || "Obrađujemo testno plaćanje"}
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
            <div className={styles.left}>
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
                      onChange={value => { if (!c.purchase && !c.amountLocked && !busy) setAmount(value); }}
                    />
                    <div className={styles.benefits}>
                      <h3 data-ab-type="eyebrow">Premium uključuje</h3>
                      <ul>
                        {benefits.map((b, i) => (
                          <li key={b}>
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="#1a7cff"
                              strokeWidth="2.4"
                              aria-hidden="true"
                            >
                              <path d="M5 12.5l4.2 4.2L19 7" />
                            </svg>
                            <span>
                              {b}
                              {i > 4 ? <small>Uskoro</small> : null}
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
                if (mock && !sandbox) void simulate("success");
                else if (!sandbox)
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
                  : bankTerminal ? "Ovaj pokušaj nije potvrdio uplatu. Plaćene mogućnosti nijesu otključane." : "Sačekaj serversku potvrdu. Povratak sa bankarske stranice sam po sebi ne potvrđuje uplatu. Nemoj ponavljati plaćanje."}</p></div>
              </div>}
              {sandboxAvailable && !(isPremium && c.purchase) && !bankStarted && !paid && (
                <div className={styles.mockActions} role="group" aria-label="Način testiranja plaćanja">
                  {mock && <button type="button" aria-pressed={paymentMode === "mock"} disabled={busy}
                    onClick={() => { setPaymentMode("mock"); setError(""); }}>Mock simulacija</button>}
                  <button type="button" aria-pressed={paymentMode === "sandbox"} disabled={busy}
                    onClick={() => { setPaymentMode("sandbox"); setError(""); }}>AllSecure sandbox</button>
                </div>
              )}
              {sandbox ? (
                <div className={styles.mockBanner}><strong>AllSecure sandbox · bez stvarne naplate</strong>
                  <span>Koristi samo testnu karticu koju je odobrio AllSecure. {isPremium ? "Premium se aktivira nakon provjerene serverske potvrde." : generator ? "Krediti se dodaju nakon provjerene serverske potvrde." : "PDF se otključava nakon provjerene serverske potvrde."}</span></div>
              ) : mock && (
                <div className={styles.mockBanner}>
                  <strong>Testno plaćanje</strong>
                  <span>
                    Ništa se ne naplaćuje i kartica nije potrebna. Uspješna
                    simulacija aktivira Premium ili dodaje kupljena prava za
                    testiranje.
                  </span>
                </div>
              )}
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
                  label={sandbox ? "Testna naplata" : mock ? "Testni period" : "Naplata"}
                  value={
                    sandbox ? isPremium ? "AllSecure sandbox · mjesečno" : "AllSecure sandbox · jednokratno" : mock
                      ? isPremium
                        ? "Jedan mjesec · bez automatske obnove"
                        : "Jednokratno · bez naplate"
                      : isPremium
                        ? "Mjesečno"
                        : "Jednokratno"
                  }
                />
              </div>
              <div className={styles.total}>
                <span>
                  {sandbox ? "Iznos sandbox testa · bez naplate" : mock ? "Iznos simulacije · bez naplate" : "Ukupno danas"}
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
              {!mock && !sandbox && <CardFields method={c.paymentMethod} />}
              {isPremium && sandbox && !paid && !bankStarted && <label className={styles.consent}><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>Saglasan/na sam sa mjesečnom naplatom {money(amount)} do otkazivanja. Obnova je na datum dospijeća u 18:30 (Crna Gora). Ako nema dovoljno sredstava, najviše tri pokušaja na različite dane. Prihvatam <Link href="/uslovi-koriscenja">Uslove korišćenja</Link>.</span></label>}
              {guest ? (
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
              {sandboxAvailable && sandbox && !paid && !bankStarted && (
                <AllSecureCardFields onToken={paySandbox} amountLabel={money(amount)}
                  onTokenizing={active => setBankPhase(current => active ? "tokenizing" : current === "tokenizing" ? "idle" : current)}
                  disabled={busy || !c.checkoutAvailable || ((guest || isPremium) && !consent) || (!isPremium && !generator && !c.purchase && (!c.portfolio?.id || hasAllowance))} />
              )}
              {!sandbox && <button
                className={styles.submit}
                type="submit"
                disabled={!mock || !c.checkoutAvailable || busy || paid}
                title={
                  mock
                    ? "Serverska simulacija uspješne uplate"
                    : "AllSecure plaćanje još nije povezano"
                }
              >
                {busy
                  ? "Obrada…"
                  : mock
                    ? paid
                      ? "Testno plaćanje potvrđeno"
                      : `Simuliraj uspješnu uplatu · ${money(amount)}`
                    : copy.cta}
              </button>}
              {mock && !sandbox && (
                <div className={styles.mockActions}>
                  <button
                    type="button"
                    disabled={!c.checkoutAvailable || busy || paid}
                    onClick={() => void simulate("failure")}
                  >
                    Odbij uplatu
                  </button>
                  <button
                    type="button"
                    disabled={!c.checkoutAvailable || busy || paid}
                    onClick={() => void simulate("cancel")}
                  >
                    Otkaži plaćanje
                  </button>
                </div>
              )}
              <p className={styles.footnote} data-ab-type="caption">
                {copy.note}
              </p>
              <p className={styles.notice} role="status">
                {sandbox
                  ? paid ? isPremium ? "Premium uplata je potvrđena na serveru. Članstvo je aktivirano." : generator ? "Plaćanje je potvrđeno na serveru. Dodato je 10 objava na tvoj nalog." : "Plaćanje je potvrđeno na serveru. PDF je dostupan za preuzimanje."
                    : c.purchase?.status === "FAILED" ? isPremium ? "Uplata nije uspjela. Premium nije aktiviran ovom uplatom." : generator ? "Plaćanje nije uspjelo. Krediti nijesu dodati." : "Plaćanje nije uspjelo. PDF nije otključan."
                    : c.purchase?.status === "CANCELED" ? "Plaćanje je otkazano. Ova narudžbina nije plaćena."
                    : bankMessage || (bankStarted ? "Čekamo serversku potvrdu. Ne pokreći novu uplatu." : "Izabran je AllSecure sandbox. Ništa se stvarno ne naplaćuje.")
                  : mockMessage ||
                  (mock && c.checkoutAvailable
                    ? "Izaberi ishod testne uplate. Uspjeh stvarno aktivira testna prava na nalogu ili narudžbini."
                    : c.status === "PAID"
                      ? "Plaćanje je potvrđeno na serveru."
                      : c.status === "FAILED"
                        ? generator ? "Plaćanje nije uspjelo. Krediti nijesu dodati." : "Plaćanje nije uspjelo. PDF nije otključan."
                        : c.status === "ALREADY_PREMIUM"
                          ? "Premium je već aktivan. Promjena mjesečnog iznosa čeka povezivanje naplate; ovim izborom ne mijenjaš postojeću pretplatu."
                          : c.product === "generator"
                            ? "AllSecure naplata još nije dostupna. Krediti se dodaju tek nakon potvrđene uplate. Ništa nije naplaćeno."
                            : "AllSecure plaćanje još nije dostupno. Podaci kartice se ne prikupljaju i ništa nije naplaćeno.")}
              </p>
              {sandbox && bankStarted && c.purchase && !bankTerminal && <button type="button" className={styles.upgrade}
                disabled={busy || checkingStatus} onClick={async () => { setError(""); setCheckingStatus(true); try { await refreshBankStatus(c.purchase!.id); } catch(e) { setError(e instanceof Error ? e.message : "Status trenutno nije dostupan."); } finally { setCheckingStatus(false); } }}>
                {checkingStatus ? <UiLoader variant="inline" label="Provjeravamo status…" /> : "Provjeri status"}
              </button>}
              {(mock || sandboxAvailable) && !c.account && !guest && (
                <Link className={styles.upgrade} href="/artist/login">
                  Prijavi se za testnu kupovinu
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
              {isPremium && c.purchase?.status === "FAILED" && <a className={styles.upgrade} href="/pretplata/placanje?proizvod=premium">Pokušaj ponovo drugom testnom karticom</a>}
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
