"use client";

import Link from "@/components/ui-link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { subscriptionDate as date, subscriptionMoney as money, type SubscriptionOverview } from "@/lib/subscription-overview";
import { artBoardFreeFeatures, artBoardPremiumFeatures as premiumFeatures, artBoardPremiumDescription } from "@/lib/artboard-plans";
import { updateSubscriptionRenewal } from "@/services/artist-subscriptions";
import styles from "./artist-subscription-panel.module.css";
import { UiLoader } from "./ui-loader";
import { UsageMeter } from "./usage-meter";
import { PremiumSandboxRenewal } from "./premium-sandbox-renewal";
import { PremiumSavedCard } from "./premium-saved-card";

const freeFeatures = artBoardFreeFeatures.map(label => ({ label, comingSoon: false }));

function Check() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" /></svg>; }
function Usage({ title, text, total, used }: { title: string; text: string; total?: number; used?: number | null }) {
  return <div className={styles.usageBox}><div className={styles.usageLine}><strong>{title}</strong><span>{text}</span></div>
    {total !== undefined && used !== null && used !== undefined ? <UsageMeter used={used} limit={total} label={title + ": " + used + " od " + total + " iskorišćeno"} /> : null}
  </div>;
}

export function ArtistSubscriptionPanel({ initialOverview }: { initialOverview: SubscriptionOverview }) {
  const [overview, setOverview] = useState(initialOverview);
  const [confirming, setConfirming] = useState(false), [pending, setPending] = useState(false);
  const [editingAmount, setEditingAmount] = useState(false), [newAmount, setNewAmount] = useState(initialOverview.billing.pendingAmountCents ?? initialOverview.billing.monthlyAmountCents ?? 890);
  const [error, setError] = useState(""), [notice, setNotice] = useState("");
  const inflight = useRef(false), cancelButton = useRef<HTMLButtonElement>(null), confirmationTitle = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  useEffect(() => { setOverview(initialOverview); }, [initialOverview]);
  useEffect(() => {
    if (!overview.billing.accessUntil) return;
    const deadline = Date.parse(overview.billing.accessUntil);
    if (deadline <= Date.now()) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const remaining = deadline - Date.now();
      timer = setTimeout(() => { if (Date.now() >= deadline) router.refresh(); else schedule(); }, Math.min(Math.max(remaining + 100, 1), 86_400_000));
    };
    schedule();
    return () => clearTimeout(timer);
  }, [overview.billing.accessUntil, router]);
  useEffect(() => { if (confirming) confirmationTitle.current?.focus(); }, [confirming]);

  const { state, billing: b, usage, capabilities: caps, prices } = overview;
  const premium = overview.effectivePlan === "PREMIUM", canceled = state === "CANCELED_PENDING_EXPIRY", failed = state === "PAYMENT_FAILED" || state === "SUSPENDED", expired = state === "EXPIRED";
  const amount = b.monthlyAmountCents === null ? "Nije evidentirano" : money(b.monthlyAmountCents);
  const method = b.paymentMethod ? (b.paymentMethod.brand?.toUpperCase() ?? "Kartica") + " " + (b.paymentMethod.first6 ?? "••••••") + " •••••• " + (b.paymentMethod.last4 ?? "••••") : b.cardRemoval?.status === "SUCCEEDED" ? "Kartica je obrisana" : "Nije evidentirano";
  const range = (start: string | null, end: string | null) => start && end ? date(start, true) + " – " + date(end) : date(start || end);
  const status = canceled ? "Otkazano · aktivno do " + date(b.accessUntil, true) : failed ? "Naplata nije uspjela" : premium ? "Aktivan" : expired ? "Premium istekao" : "Free plan";
  const details = failed ? [
    ["Premium aktivan do", date(b.accessUntil)], ["Neuspješna naplata", b.lastFailedAt ? date(b.lastFailedAt) + (b.failedAmountCents !== null ? " · " + money(b.failedAmountCents) : "") : "Nije evidentirano"],
    ["Ponovni pokušaj", b.nextRetryAt ? date(b.nextRetryAt) : "Nije najavljen"], ["Način plaćanja", method],
  ] : premium ? [
    ["Plan aktivan od", date(b.activatedAt)], [canceled ? "Premium aktivan do" : "Obračunski period", canceled ? date(b.accessUntil) : range(b.periodStart, b.periodEnd)],
    ["Sljedeća naplata", canceled ? "Nema, članstvo je otkazano" : caps.providerConnected ? date(b.periodEnd) + (b.monthlyAmountCents !== null ? " · " + amount : "") : "Nije potvrđena"], ["Način plaćanja", method],
  ] : expired ? [["Posljednji evidentirani Premium period", range(b.lastPremiumStart, b.lastPremiumEnd)], ["Sada", "Free plan, bez pretplate"]]
    : [["Plan", "Free, bez pretplate"], ["Nalog otvoren", date(overview.account.createdAt)]];
  const portfolioText = premium ? usage.portfolio.used + " od " + usage.portfolio.limit + " iskorišćeno · " + (canceled ? "važi do " : "obnova ") + date(usage.portfolio.periodEnd)
    : "1 besplatan · " + (usage.portfolio.remaining > 0 ? "dostupan" : usage.portfolio.reserved > 0 ? "u obradi" : "iskorišćen");
  const instagramText = usage.instagram.known && usage.instagram.used !== null ? premium ? usage.instagram.used + " od " + usage.instagram.limit + " iskorišćeno · " + (canceled ? "važi do " : "obnova ") + date(usage.instagram.periodEnd)
    : "1 besplatna · " + (usage.instagram.used > 0 ? "iskorišćena" : "dostupna") : "Podaci još nijesu dostupni";
  const qrText = !usage.qr.known ? "Podaci još nijesu dostupni" : premium ? canceled ? "Uključeno do " + date(b.accessUntil) : "Uključeno · nove verzije bez ograničenja"
    : usage.qr.available ? "1 besplatna · dostupna" : expired ? "Ranije preuzete verzije ostaju dostupne" : "1 besplatna · iskorišćena";
  async function mutate(action: "cancel" | "reactivate") {
    if (inflight.current) return;
    inflight.current = true; setPending(true); setError(""); setNotice("");
    try {
      const updated = await updateSubscriptionRenewal(action);
      setOverview(updated); setConfirming(false);
      setNotice(action === "cancel" ? "Obnavljanje je otkazano." + (updated.billing.accessUntil ? " Premium ostaje aktivan do " + date(updated.billing.accessUntil) : " Sačuvani sadržaji ostaju dostupni.") : "Obnavljanje je ponovo uključeno. Tekući period nije ponovo naplaćen.");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Izmjena nije uspjela. Pokušaj ponovo."); }
    finally { inflight.current = false; setPending(false); }
  }

  async function saveAmount() {
    if (inflight.current) return;
    inflight.current = true; setPending(true); setError("");
    try {
      const r = await fetch("/api/artist/subscription/billing/amount", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amountCents: newAmount }) });
      const data = await r.json(); if (!r.ok) throw Error(data.message || "Izmjena nije uspjela.");
      setNotice("Novi mjesečni iznos važi od " + date(data.effectiveDate) + ". Tekući period ostaje isti."); setEditingAmount(false); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Izmjena nije uspjela."); }
    finally { inflight.current = false; setPending(false); }
  }

  return <div className={styles.frame}><section className={styles.page} aria-labelledby="subscription-title" data-state={state}>
    <span className={styles.eyebrow}>Pretplata</span>
    <h1 className={styles.title} id="subscription-title">Upravljanje <span className={styles.gradient}>pretplatom</span></h1>
    <p className={styles.intro}>Pregledaj plan i potrošnju, promijeni iznos članstva ili ga otkaži kad želiš.</p>
    {notice ? <p role="status" className={styles.notice}>{notice}</p> : null}
    <div className={styles.grid}>
      <section className={styles.card + " " + styles.plan} aria-label="Trenutni plan" data-ab="sub-plan">
        <div className={styles.planTop}>
          <div className={styles.planIdentity}><span className={styles.eyebrow}>Trenutni plan</span><div className={styles.planName}>
            <h2>{premium ? "Premium" : "Free"}</h2><span className={styles.badge + (premium && !failed ? " " + styles.gradientFrame : "")}><span className={failed ? styles.dangerBadge : ""}>{premium && !failed ? <Check /> : null}{status}</span></span>
          </div></div>
          <div className={styles.price}><strong className={premium && b.monthlyAmountCents === null ? styles.unknownPrice : ""}>{premium ? amount : money(0)}</strong><span>{premium ? "mjesečno" : "bez pretplate"}</span></div>
        </div>
        <dl className={styles.details}>{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className={styles.usage}>
          <span className={styles.eyebrow}>Uključeno u {premium ? "Premium" : "Free"}</span>
          <Usage title="Instagram objave" text={instagramText} total={premium ? usage.instagram.limit : undefined} used={usage.instagram.known ? usage.instagram.used : null} />
          <Usage title="Portfolio Builder exporti" text={portfolioText} total={premium ? usage.portfolio.limit : undefined} used={usage.portfolio.used} />
          {usage.portfolio.reserved > 0 ? <span className={styles.note}>U obradi: {usage.portfolio.reserved}. Raspoloživo: {usage.portfolio.remaining}.</span> : null}
          <Usage title="QR vizit karta" text={qrText} />
          <p className={styles.note}>{premium ? "Neiskorišćene objave i exporti se ne prenose u sljedeći mjesec. Set od 10 dodatnih objava i dodatni export koštaju po " + money(prices.extraExportCents) + " i naplaćuju se samo uz tvoju potvrdu."
            : "Poslije besplatnog: set od 10 Instagram objava " + money(prices.instagramPackCents) + ", export " + money(prices.extraExportCents) + ", jednokratno i bez pretplate. Nova QR vizit karta uz Premium."}</p>
          {!premium ? <div className={styles.topups}><Link className={styles.outline} href="/pretplata/placanje?proizvod=generator">Kupi set · {money(prices.instagramPackCents)}</Link><Link className={styles.outline} href="/placanje?proizvod=portfolio">Kupi export · {money(prices.extraExportCents)}</Link></div> : null}
        </div>
      </section>
      <aside className={styles.card + " " + styles.actions} aria-label="Upravljanje članstvom" data-ab="sub-actions" aria-busy={pending}>
        <span className={styles.eyebrow + (failed ? " " + styles.red : "")}>{failed ? "Naplata" : canceled ? "Članstvo je otkazano" : premium ? "Članstvo" : "Premium članstvo"}</span>
        <h2>{failed ? "Naplata nije uspjela." : canceled ? "Premium je aktivan do " + date(b.accessUntil) : premium ? (caps.providerConnected ? "Sljedeće obnavljanje: " + date(b.periodEnd) : "Tekući Premium period: do " + date(b.accessUntil)) : expired ? "Premium je istekao " + date(b.lastPremiumEnd) : "Koristiš Free plan."}</h2>
        <p>{failed ? (b.failedAmountCents !== null ? "Nismo uspjeli naplatiti " + money(b.failedAmountCents) + " za sljedeći period. " : "Naplata za sljedeći period nije potvrđena. ") + (b.nextRetryAt ? "Sljedeći pokušaj je " + date(b.nextRetryAt) + ". " : "Novi pokušaj naplate nije najavljen. ") + (b.accessUntil ? "Premium pristup važi do " + date(b.accessUntil) + "." : "Za nastavak Premium pristupa potrebna je potvrđena uplata.")
          : canceled ? "Nakon toga nalog prelazi na Free. Preuzete objave, PDF-ovi i QR vizit karte ostaju dostupni. " + (b.cardRemoval && b.cardRemoval.status !== "FAILED" ? "Automatske obnove sa ove kartice su isključene." : caps.providerConnected && b.paymentMethod ? "Sačuvanu platnu karticu uklanjamo nakon isteka plaćenog perioda, osim ako prije toga nastaviš pretplatu." : "Ako se predomisliš, članstvo nastavljaš bez nove prijave.")
          : premium ? `Iznos članstva biraš od ${money(890)} do ${money(3000)} mjesečno, a Premium pristup je isti za svaki iznos. Novi iznos važi od sljedećeg obračunskog perioda.`
          : expired ? "Nalog sada koristi Free plan, a preuzete verzije ostaju dostupne. Premium od " + money(prices.premiumMinimumCents) + " mjesečno uključuje 10 Instagram objava, 5 Portfolio Builder exporta i QR vizit kartu."
          : "Premium od " + money(prices.premiumMinimumCents) + " mjesečno uključuje 10 Instagram objava i 5 Portfolio Builder exporta mjesečno, QR vizit kartu i neograničeno uređivanje profila."}</p>
        <div className={styles.actionStack}>
          {b.unresolvedAttemptId ? <Link className={styles.primary} href={`/pretplata/placanje?proizvod=premium&narudzbina=${b.unresolvedAttemptId}`}>Provjeri naplatu u toku</Link>
            : failed ? <Link className={styles.primary} href="/pretplata/placanje?proizvod=premium">Obnovi Premium novom uplatom</Link>
            : canceled ? (b.cardRemoval && b.cardRemoval.status !== "FAILED" ? <p className={styles.note}>{b.cardRemoval.status === "SUCCEEDED" ? "Za novi Premium period biće potreban ponovni unos kartice i nova saglasnost." : "Čekamo potvrdu brisanja kartice prije nove Premium naplate."}</p> : <button className={styles.primary} disabled={pending || !caps.canReactivate} onClick={() => void mutate("reactivate")}>{pending ? <UiLoader variant="inline" label="Obrađujemo…" /> : "Obnovi članstvo"}</button>)
            : premium ? <button className={styles.primary} disabled={!caps.canChangeAmount || pending} onClick={() => setEditingAmount(v => !v)}>Promijeni iznos</button>
            : <Link className={styles.gradientAction} href="/placanje?proizvod=premium">{expired ? "Obnovi Premium" : "Aktiviraj Premium"}</Link>}
          {editingAmount && <div className={styles.actionStack}><label>Mjesečni iznos od narednog perioda<select aria-label="Novi mjesečni iznos" value={newAmount} onChange={e => setNewAmount(Number(e.target.value))}>{[890, ...Array.from({ length: 21 }, (_, i) => (i + 10) * 100)].map(c => <option key={c} value={c}>{money(c)}</option>)}</select></label><button className={styles.outline} disabled={pending} onClick={() => void saveAmount()}>Sačuvaj iznos</button></div>}
          {b.pendingAmountCents != null && <p className={styles.note}>Od {date(b.pendingAmountEffectiveAt)}: {money(b.pendingAmountCents)} mjesečno.</p>}
          {failed && <p className={styles.note}>Automatski pokušaji: {b.attempts ?? 0} od {b.maxAttempts ?? 3}. {state === "SUSPENDED" ? "Premium pristup je suspendovan. Sačuvani podaci ostaju dostupni." : "Nova mjesečna kvota čeka potvrdu uplate."}</p>}

          {((premium && !canceled) || caps.canCancel) && !confirming ? <button ref={cancelButton} className={styles.cancel} disabled={!caps.canCancel} onClick={() => { setError(""); setConfirming(true); }}>Otkaži članstvo</button> : null}
          {confirming ? <section className={styles.confirmation} aria-labelledby="cancel-confirmation-title">
            <h3 ref={confirmationTitle} tabIndex={-1} id="cancel-confirmation-title">Otkazati Premium članstvo?</h3>
            <p>{b.accessUntil ? `Premium ostaje aktivan do ${date(b.accessUntil)}. Nakon toga nalog prelazi na Free.` : "Buduća automatska naplata biće isključena."} Preuzete objave, PDF-ovi i QR vizit karte ostaju dostupni. {caps.providerConnected && b.paymentMethod && b.cardRemoval?.status !== "SUCCEEDED" ? "Sačuvanu platnu karticu automatski ćemo ukloniti nakon isteka plaćenog perioda, osim ako prije toga nastaviš pretplatu. " : ""}{b.unresolvedAttemptId ? "Već poslata naplata može završiti; njena potvrda neće ponovo uključiti obnovu." : ""}</p>
            <div><button className={styles.confirmButton} disabled={pending} onClick={() => void mutate("cancel")}>{pending ? <UiLoader variant="inline" label="Obrađujemo…" /> : "Potvrdi otkazivanje"}</button><button className={styles.dismiss} disabled={pending} onClick={() => { setConfirming(false); setError(""); requestAnimationFrame(() => cancelButton.current?.focus()); }}>Odustani</button></div>
          </section> : null}
        </div>
        {error ? <p role="alert" className={styles.error}>{error}</p> : null}
        {overview.limitations.length > 0 ? <p id="subscription-limitations" className={styles.note}>{overview.limitations.join(" ")}</p> : null}
      </aside>
    </div>
    <PremiumSavedCard card={b.paymentMethod} removal={b.cardRemoval} canDelete={Boolean(caps.canDeleteCard)} accessUntil={b.accessUntil} />
    {caps.canTestRecurring ? <PremiumSandboxRenewal revision={overview.revision} /> : null}
    {b.invoices?.length ? <section className={styles.card + " " + styles.history} aria-label="Istorija Premium naplate"><h2>Istorija Premium naplate</h2><div className={styles.historyList}>{b.invoices.map(i => <div className={styles.historyRow} key={i.id}><span>{date(i.periodStart)} - {date(i.periodEnd)}</span><strong>{money(i.amountCents)}</strong><span>{({ PAID: "Plaćeno", OPEN: "Čeka naplatu", ACTION_REQUIRED: "Potrebna nova uplata", EXHAUSTED: "Tri neuspjela pokušaja", CANCELED: "Otkazano" } as Record<string,string>)[i.status] ?? i.status}</span></div>)}</div></section> : null}
    <section className={styles.plans} aria-label="Planovi"><span className={styles.eyebrow}>Planovi</span><div className={styles.planGrid}>
      {[false, true].map(isPremium => <div key={String(isPremium)} className={isPremium ? styles.premiumFrame : styles.freeFrame}>
        <article className={styles.comparison}><div className={styles.comparisonHeading}><h2>{isPremium ? "Premium" : "Free"}</h2><strong>{isPremium ? "od " + money(prices.premiumMinimumCents) + " mjesečno" : money(0)}</strong></div>
          {isPremium ? <p>{artBoardPremiumDescription}</p> : null}
          <ul>{(isPremium ? premiumFeatures : freeFeatures).map(({ label, comingSoon }) => <li key={label}><Check /><span>{label}{comingSoon ? <small>Uskoro</small> : null}</span></li>)}</ul>
          {isPremium === premium ? <span className={styles.current}>Trenutni plan</span> : null}
        </article>
      </div>)}
    </div></section>
  </section></div>;
}
