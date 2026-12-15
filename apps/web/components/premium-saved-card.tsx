"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard } from "lucide-react";
import type { PremiumCardRemoval, PremiumSavedCard } from "@/lib/subscription-overview";
import { subscriptionDate } from "@/lib/subscription-overview";
import { UiLoader } from "./ui-loader";
import styles from "./premium-saved-card.module.css";

const processing = (op: PremiumCardRemoval | null) => Boolean(op && ["SUBMITTED", "PENDING", "UNKNOWN"].includes(op.status));
async function removalRequest(key: string, body?: { cardId: string }) {
  const response = await fetch("/api/artist/subscription/billing/card-removals" + (body ? "" : "/" + key), {
    method: body ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(body ? 35000 : 12000),
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operationKey: key, cardId: body.cardId, consent: true }) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(Error(data.message || "Potvrda brisanja trenutno nije dostupna."), { status: response.status });
  if (!/^[a-f0-9-]{36}$/i.test(data.id) || !["SUBMITTED", "PENDING", "UNKNOWN", "SUCCEEDED", "FAILED"].includes(data.status)) throw Error("Odgovor o brisanju nije pouzdano potvrđen.");
  return data as PremiumCardRemoval;
}

export function PremiumSavedCard({ card, removal, canDelete, accessUntil }: {
  card: PremiumSavedCard | null; removal?: PremiumCardRemoval | null; canDelete: boolean; accessUntil: string | null;
}) {
  const router = useRouter(), [operation, setOperation] = useState(removal ?? null);
  const [confirming, setConfirming] = useState(false), [sending, setSending] = useState(false), [checking, setChecking] = useState(false), [error, setError] = useState("");
  const inflight = useRef(false), operationKey = useRef<string | null>(null), alive = useRef(true);
  const [retryPoll, setRetryPoll] = useState(0);
  const priorCard = useRef(card?.id), title = useRef<HTMLHeadingElement>(null), deleteButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (priorCard.current && card?.id && priorCard.current !== card.id) {
      setOperation(removal ?? null); setConfirming(false); operationKey.current = null; setError("");
    } else if (removal) setOperation(old => old?.id === removal.id && old.status === "SUCCEEDED" ? old : removal);
    priorCard.current = card?.id;
  }, [card?.id, removal]);
  useEffect(() => { if (confirming) title.current?.focus(); }, [confirming]);
  useEffect(() => {
    if (!processing(operation) || sending) return;
    let live = true, timer: ReturnType<typeof setTimeout>, attempts = 0;
    const poll = async () => {
      try {
        const next = await removalRequest(operation!.id);
        if (!live) return;
        setOperation(next);
        if (!processing(next)) { router.refresh(); return; }
      } catch { /* Keep the pending state; a lost reply never means deletion succeeded. */ }
      if (live && ++attempts < 20) timer = setTimeout(() => void poll(), 3000);
    };
    timer = setTimeout(() => void poll(), 3000);
    return () => { live = false; clearTimeout(timer); };
  }, [operation?.id, operation?.status, sending, retryPoll, router]);

  async function remove() {
    if (!card?.id || inflight.current) return;
    inflight.current = true; setSending(true); setError(""); setConfirming(false);
    const key = operationKey.current ?? crypto.randomUUID(); operationKey.current = key;
    try {
      const next = await removalRequest(key, { cardId: card.id });
      if (!alive.current) return;
      setOperation(next); router.refresh();
    } catch (e) {
      if (!alive.current) return;
      // Reuse the same operation key after a lost POST response. Never create a
      // second remote removal merely because the first browser request timed out.
      setError((e instanceof Error ? e.message : "Brisanje nije potvrđeno.") + " Provjeri zahtjev prije ponovnog pokušaja.");
      const status = (e as { status?: number }).status;
      if (!status || status >= 500) {
        setOperation({ id: key, status: "UNKNOWN", requestedAt: new Date().toISOString(), confirmedAt: null, errorCode: null });
        router.refresh();
      }
    } finally { inflight.current = false; if (alive.current) setSending(false); }
  }
  async function check() {
    if (!operation || inflight.current) return;
    inflight.current = true; setChecking(true); setError("");
    try {
      let next: PremiumCardRemoval;
      try { next = await removalRequest(operation.id); }
      catch (e) {
        // Explicit recovery of a lost POST uses the same key. The backend
        // returns an existing operation and never resends its Deregister.
        if ((e as { status?: number }).status !== 404 || !card?.id || operationKey.current !== operation.id) throw e;
        next = await removalRequest(operation.id, { cardId: card.id });
      }
      if (alive.current) { setOperation(next); router.refresh(); setRetryPoll(v => v + 1); }
    }
    catch (e) { if (alive.current) setError(e instanceof Error ? e.message : "Status trenutno nije dostupan."); }
    finally { inflight.current = false; if (alive.current) setChecking(false); }
  }
  if (!card && !operation) return null;
  const pending = processing(operation), removed = operation?.status === "SUCCEEDED", failed = operation?.status === "FAILED";
  const paidPeriod = accessUntil ? `Već plaćeni Premium ostaje aktivan do ${subscriptionDate(accessUntil)}.` : "Brisanje kartice ne poništava ranije izvršene uplate.";
  return <section className={styles.card} aria-label="Sačuvana Premium kartica" data-saved-premium-card="" aria-busy={sending || checking}>
    <div className={styles.heading}><span className={styles.icon} aria-hidden="true"><CreditCard size={22} /></span><div><h2>Kartica za Premium</h2><p>Karticu za automatske obnove čuva AllSecure.</p></div></div>
    {card && !removed ? <dl className={styles.details}><div><dt>Tip kartice</dt><dd>{card.brand?.toUpperCase() ?? "Nije dostavljeno"}</dd></div><div><dt>Sačuvana kartica</dt><dd className={styles.number}>{card.first6 ?? "••••••"} <span aria-hidden="true">••••••</span> {card.last4 ?? "••••"}</dd></div></dl> : null}
    {card && !removed && (!card.first6 || !card.last4) ? <p className={styles.note}>Podaci za identifikaciju kartice nijesu u potpunosti dostavljeni.</p> : null}
    {removed ? <p className={styles.success} role="status">AllSecure je potvrdio brisanje kartice. Automatske obnove su isključene. {paidPeriod}</p>
      : pending ? <p className={styles.note} role="status">Brisanje čeka potvrdu AllSecurea. Automatske obnove su isključene; karticu još ne prikazujemo kao obrisanu. {paidPeriod}</p>
      : failed ? <p className={styles.error} role="status">AllSecure nije potvrdio brisanje kartice{operation?.errorCode ? ` (kod ${operation.errorCode})` : ""}. Automatske obnove ostaju isključene. Možeš pokušati ponovo.</p> : null}
    {pending ? <button type="button" className={styles.secondary} disabled={checking || sending} onClick={() => void check()}>{checking ? "Provjeravamo…" : "Provjeri status brisanja"}</button> : null}
    {card?.id && !removed && !pending && !confirming ? <button ref={deleteButton} type="button" className={styles.secondary} disabled={!canDelete || sending} onClick={() => { if (failed) operationKey.current = null; setConfirming(true); setError(""); }}>{sending ? <UiLoader variant="inline" label="Šaljemo zahtjev…" /> : "Obriši karticu"}</button> : null}
    {card && !removed && !pending && !canDelete ? <p className={styles.note}>Brisanje će biti dostupno kada naplata koja je u toku dobije konačan status.</p> : null}
    {confirming ? <section className={styles.confirmation} aria-labelledby="delete-premium-card-title"><h3 ref={title} id="delete-premium-card-title" tabIndex={-1}>Obrisati sačuvanu karticu?</h3>
      <p>Zahtjev šaljemo AllSecureu i isključujemo buduće automatske obnove. {paidPeriod}</p><div className={styles.actions}>
        <button className={styles.primary} type="button" disabled={sending} onClick={() => void remove()}>Potvrdi brisanje kartice</button>
        <button className={styles.secondary} type="button" disabled={sending} onClick={() => { setConfirming(false); requestAnimationFrame(() => deleteButton.current?.focus()); }}>Odustani</button>
      </div></section> : null}
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    <p className={styles.note}>Prikazujemo samo prvih šest i posljednje četiri cifre. Puni broj kartice i CVV/CVC ne čuvamo.</p>
  </section>;
}
