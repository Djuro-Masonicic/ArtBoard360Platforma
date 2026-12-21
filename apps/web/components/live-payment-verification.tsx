"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AllSecureCardFields } from "./allsecure-card-fields";
import { PaymentBranding } from "./payment-branding";
import { PaymentDisclosures } from "./payment-disclosures";
import { PaymentReceiptDetails } from "./payment-receipt-details";
import { paymentMerchant } from "@/lib/payment-merchant";
import type { PaymentCustomer } from "@/lib/payment-customer";
import type { PaymentReceipt } from "@/lib/payment-context";
import { PREMIUM_CARD_CONSENT_TEXT } from "../../api/src/modules/payments/premium-card-consent";
import styles from "./live-payment-verification.module.css";

type Operation = { id: string; kind: string; status: string; started: boolean; receipt: PaymentReceipt | null };
type State = { mode: string; amountCents: number; account: { name: string; email: string }; operations: Operation[]; canStartPremium: boolean; canRenew: boolean;
  card: { paymentMethod: { id: string; brand: string | null; first6: string | null; last4: string | null } | null; canDeleteCard: boolean; cardRemoval: { status: string } | null } };
const base = "/api/artist/live-verification";
const labels: Record<string, string> = { PREMIUM: "Početna Premium uplata", RECURRING: "Obnova Premiuma", GENERATOR_PACK: "Dopuna Generatora · 10 objava" };
export function LivePaymentVerification() {
  const [state, setState] = useState<State | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false), [storage, setStorage] = useState(false), [confirm, setConfirm] = useState<"renewal" | "remove" | null>(null);
  const lock = useRef(false), keys = useRef<Record<string, string>>({});
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch(base, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(55000)]) : AbortSignal.timeout(55000) });
    if (!r.ok) throw Error(r.status === 401 ? "Prijavi se odobrenim nalogom." : r.status === 403 ? "LIVE provjera nije uključena ili ovaj nalog nema pristup." : "Status trenutno nije dostupan. Provjeri ponovo prije nove uplate.");
    const data: State = await r.json();
    if (data.mode !== "live-verification" || data.amountCents !== 200) throw Error("Konfiguracija LIVE provjere nije usklađena.");
    setState(data);
    return data;
  }, []);
  useEffect(() => {
    const abort = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined, count = 0;
    async function poll() {
      try {
        const data = await refresh(abort.signal); if (abort.signal.aborted) return;
        setError("");
        if (++count < 90 && (data.operations.some(x => x.started && x.status === "PENDING") || ["SUBMITTED", "PENDING", "UNKNOWN"].includes(data.card.cardRemoval?.status ?? ""))) timer = setTimeout(poll, 4000);
      } catch (e) { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "Status nije dostupan."); }
    }
    void poll(); return () => { abort.abort(); clearTimeout(timer); };
  }, [refresh, busy]);
  async function post(path: string, body: Record<string, unknown>) {
    const r = await fetch(`${base}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    const data = await r.json(); if (!r.ok) throw Error(typeof data.message === "string" ? data.message : "Zahtjev nije potvrđen. Provjeri status.");
    return data;
  }
  async function action(type: "premium" | "generator" | "renewal" | "remove") {
    if (lock.current || !state || !consent || type === "premium" && !storage) return;
    lock.current = true; setBusy(true); setError("");
    const operationKey = keys.current[type] ??= crypto.randomUUID();
    try {
      if (type === "remove") {
        if (!state.card.paymentMethod) throw Error("Nema sačuvane kartice.");
        await post("card-removals", { operationKey, cardId: state.card.paymentMethod.id, consent: true });
      } else {
        const result = await post(type, { operationKey, consent: true, acknowledgement: "PAY_2_EUR", ...(type === "premium" ? { cardStorageConsent: true } : {}) });
        if (type === "renewal" && result.redirectUrl) { bankRedirect(result.redirectUrl); return; }
      }
      setConfirm(null); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Odgovor nije potvrđen. Provjeri status."); }
    finally { lock.current = false; setBusy(false); }
  }
  const checkout = state?.operations.find(x => ["PREMIUM", "GENERATOR_PACK"].includes(x.kind) && x.status === "PENDING" && !x.started);
  const unresolved = state?.operations.some(x => x.started && x.status === "PENDING");
  const pendingRenewal = state?.operations.find(x => x.kind === "RECURRING" && x.status === "PENDING");
  function bankRedirect(value: unknown) {
    if (typeof value !== "string" || value.length > 4096) throw Error("Neispravna adresa potvrde banke.");
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) throw Error("Neispravna adresa potvrde banke.");
    window.location.assign(url.href);
  }
  async function continueRenewal() {
    if (lock.current || !pendingRenewal || !consent) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const result = await post(`renewal/${pendingRenewal.id}/continue`, { consent: true, acknowledgement: "CONTINUE_EXISTING" });
      if (result.redirectUrl) { bankRedirect(result.redirectUrl); return; }
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Potvrda postojeće obnove nije dostupna."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function pay(token: string, customer: PaymentCustomer) {
    if (lock.current || !checkout || !consent || checkout.kind === "PREMIUM" && !storage) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const path = checkout.kind === "PREMIUM" ? "premium" : "generator";
      const data = await post(`${path}/${checkout.id}/debit`, { transactionToken: token, customer, consent: true, termsVersion: paymentMerchant.paymentTermsVersion,
        ...(path === "premium" ? { cardStorageConsent: true } : {}) });
      if (data.redirectUrl) { bankRedirect(data.redirectUrl); return; }
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Status naplate nije potvrđen."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <main className={styles.page}>
    <header><img src="/artboard-logo/ArtBoard-Horizontal-Gradient-Mark-Black-Text.svg" alt="ArtBoard" width="150" height="45" />
      <p>ALLSECURE · LIVE PROVJERA</p><h1>Provjera plaćanja</h1><strong>Stvarna naplata · svaki iznos je 2,00 EUR</strong>
      <p>Premium → obnova sačuvanom karticom → Deregister. Dopuna Generatora je jednokratna kupovina. Za drugu karticu koristi drugi prazan odobreni nalog.</p></header>
    {error && <p className={styles.error} role="alert">{error} <button type="button" disabled={busy} onClick={() => { void refresh().then(() => setError("")).catch(e => setError(e.message)); }}>Provjeri status</button></p>}
    {!state ? <p role="status">{error ? <a href="/artist/login">Uloguj se</a> : "Provjeravamo pristup…"}</p> : <>
      <p>Prijavljen/a: <strong>{state.account.email}</strong></p>
      <section className={styles.card}>
        <label><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} /> Prihvatam <a href="/uslovi-koriscenja#kupovina" target="_blank" rel="noreferrer">uslove plaćanja</a> i <a href="/uslovi-koriscenja#privatnost" target="_blank" rel="noreferrer">politiku privatnosti</a>. Razumijem da se naplaćuje stvarnih 2,00 EUR po potvrđenoj uplati.</label>
        <label><input type="checkbox" checked={storage} disabled={busy} onChange={e => setStorage(e.target.checked)} /> {PREMIUM_CARD_CONSENT_TEXT}</label>
        <p>Premium iznos je 2,00 EUR mjesečno. U ovom režimu automatski billing je isključen; obnova se pokreće samo posebnom potvrdom ispod.</p>
        <div className={styles.actions}>
          <button disabled={!consent || !storage || busy || !state.canStartPremium || Boolean(checkout) || unresolved} onClick={() => void action("premium")}>Premium · 2,00 EUR</button>
          <button disabled={!consent || busy || Boolean(checkout) || unresolved || state.operations.some(x => x.kind === "GENERATOR_PACK" && x.status === "PAID")} onClick={() => void action("generator")}>Dopuna Generatora · 2,00 EUR</button>
        </div>
      </section>
      {checkout && <section className={styles.card}><h2>{labels[checkout.kind]}</h2><p>Broj narudžbine: {checkout.id}</p><p>Trgovac: {paymentMerchant.legalName}</p><p>Ukupno: <strong>2,00 EUR</strong> · digitalna dostava 0,00 EUR</p>
        <PaymentBranding />{consent && (checkout.kind !== "PREMIUM" || storage) ? <AllSecureCardFields key={checkout.id} live amountLabel="2,00 EUR" buyerName={state.account.name} disabled={busy} onToken={pay} /> : <p>Prvo prihvati potrebne saglasnosti.</p>}
        <PaymentDisclosures checkout /></section>}
      <section className={styles.card}><h2>Sačuvana Premium kartica</h2>
        {state.card.paymentMethod ? <p>{state.card.paymentMethod.brand ?? "Kartica"} · {state.card.paymentMethod.first6 ?? "••••••"} •••••• {state.card.paymentMethod.last4 ?? "••••"}</p> : <p>Nema aktivne sačuvane kartice.</p>}
        {state.card.cardRemoval && <p>Deregister: {state.card.cardRemoval.status}</p>}
        <div className={styles.actions}><button disabled={!consent || busy || !state.canRenew || unresolved || Boolean(checkout)} onClick={() => setConfirm("renewal")}>Obnova Premiuma · 2,00 EUR</button>
          <button disabled={busy || !consent || !state.card.canDeleteCard || unresolved || Boolean(checkout)} onClick={() => setConfirm("remove")}>Obriši karticu · Deregister</button></div>
        {pendingRenewal && <div className={styles.confirm}><p>Obnova je već pokrenuta. Nastavi potvrdu iste transakcije kod banke; nova naplata se ne šalje.</p>
          <button disabled={busy || !consent} onClick={() => void continueRenewal()}>Nastavi potvrdu postojeće obnove</button></div>}
        {confirm && <div className={styles.confirm} role="group" aria-label="Potvrda operacije"><p>{confirm === "renewal" ? "Potvrđujem novu stvarnu recurring naplatu od 2,00 EUR sačuvanom karticom." : "Potvrđujem brisanje kartice kod AllSecurea i isključivanje budućih obnova. Brisanje nije povraćaj novca."}</p>
          <button disabled={busy || !consent} onClick={() => void action(confirm === "renewal" ? "renewal" : "remove")}>{busy ? "Sačekaj…" : "Potvrdi"}</button><button disabled={busy} onClick={() => setConfirm(null)}>Odustani</button></div>}
      </section>
      {unresolved && <p role="status">Čekamo provjerenu potvrdu. Nova naplata se ne šalje automatski. <button disabled={busy} onClick={() => void refresh().catch(e => setError(e.message))}>Provjeri status</button></p>}
      <section className={styles.card}><h2>Rezultati</h2>{!state.operations.length && <p>Još nema LIVE uplata ovog naloga.</p>}{state.operations.map(x => <article key={x.id}><h3>{labels[x.kind] ?? x.kind} · 2,00 EUR</h3><p>{x.status} · {x.id}</p>{x.receipt && <PaymentReceiptDetails receipt={x.receipt} />}</article>)}</section>
      <PaymentDisclosures />
    </>}
  </main>;
}
