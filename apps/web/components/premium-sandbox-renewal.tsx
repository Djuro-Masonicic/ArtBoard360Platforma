"use client";

import Link from "@/components/ui-link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { subscriptionMoney } from "@/lib/subscription-overview";
import { UiLoader } from "./ui-loader";
import styles from "./artist-subscription-panel.module.css";

type Attempt = { id: string; status: "PAID" | "FAILED" | "CANCELED" | "PENDING" };
type Review = { enabled: boolean; canRun?: boolean; amountCents?: number | null; message?: string; attempt?: Attempt | null };
const endpoint = "/api/artist/subscription/billing/sandbox-renewal";

export function PremiumSandboxRenewal({ revision }: { revision: string | null }) {
  const router = useRouter();
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const inflight = useRef(false), operation = useRef<{ key: string; after: string | null } | null>(null);
  const finalAttempt = useRef<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(endpoint, { cache: "no-store", signal });
    const data = await response.json();
    if (!response.ok) throw Error(data.message || "Provjera testne obnove nije uspjela.");
    setReview(data as Review);
    return data as Review;
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    setConfirmed(false);
    void refresh(abort.signal).catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, [refresh, revision]);

  useEffect(() => { setConfirmed(false); }, [review?.attempt?.id]);

  useEffect(() => {
    if (!review?.attempt) return;
    const { id, status } = review.attempt;
    if (status !== "PENDING") {
      if (finalAttempt.current !== id) { finalAttempt.current = id; router.refresh(); }
      return;
    }
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>, count = 0;
    const poll = async () => {
      count++;
      try {
        const next = await refresh(abort.signal);
        if (next.attempt?.status !== "PENDING" || count >= 20) return;
      } catch (e) { if (abort.signal.aborted) return; setError(e instanceof Error ? e.message : "Provjeri status prije novog pokušaja."); }
      if (!abort.signal.aborted && count < 20) timer = setTimeout(() => void poll(), 3000);
    };
    timer = setTimeout(() => void poll(), 3000);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [review?.attempt?.id, review?.attempt?.status, refresh, router]);

  async function run() {
    if (inflight.current || !confirmed || !review?.canRun || !review.amountCents) return;
    inflight.current = true; setBusy(true); setError("");
    const after = review.attempt?.id ?? null;
    if (!operation.current || operation.current.after !== after) operation.current = { key: crypto.randomUUID(), after };
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operationKey: operation.current.key, amountCents: review.amountCents, consent: true, ...(after ? { afterAttemptId: after } : {}) }), cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || "Provjeri status prije novog pokušaja.");
      setReview(current => current ? { ...current, canRun: false, attempt: data as Attempt } : current);
      setConfirmed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Provjeri status prije novog pokušaja.");
    } finally {
      // A timeout may still have submitted a debit. Read the durable attempt before
      // showing any action again; retries retain the same operation key.
      try { await refresh(); } catch { setReview(current => current ? { ...current, canRun: false } : current); }
      inflight.current = false; setBusy(false); setConfirmed(false);
    }
  }

  if (review && !review.enabled) return null;
  const amount = review?.amountCents ? subscriptionMoney(review.amountCents) : null;
  const attempt = review?.attempt;
  return <section className={`${styles.card} ${styles.sandboxReview}`} aria-labelledby="sandbox-renewal-title" aria-busy={busy}>
    <span className={styles.eyebrow}>AllSecure sandbox</span>
    <h2 id="sandbox-renewal-title">AllSecure testna obnova</h2>
    <p>Testiraj ponavljajuću naplatu registrovanom karticom, bez ponovnog unosa podataka. Svaki novi test zahtijeva posebnu potvrdu iznosa. Stvarni novac se ne naplaćuje.</p>
    {review?.message ? <p className={styles.note}>{review.message}</p> : null}
    {!review && !error ? <UiLoader variant="inline" label="Provjeravamo testnu obnovu…" /> : null}
    {attempt ? <div className={styles.actionStack}>
      <p role="status">{attempt.status === "PAID" ? "Testna recurring naplata je uspješna." : attempt.status === "FAILED" ? "Testna recurring naplata nije uspjela." : attempt.status === "CANCELED" ? "Testna obnova je otkazana." : "Naplata je pokrenuta. Čekamo potvrdu; ne pokreći novu naplatu."}</p>
      <Link className={styles.outline} href={`/pretplata/placanje?proizvod=premium&narudzbina=${attempt.id}`}>Otvori detalje transakcije</Link>
    </div> : null}
    {(!attempt || review?.canRun) ? <div className={styles.actionStack}>
      {review?.canRun && amount ? <label className={styles.sandboxConsent}><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} /><span>Potvrđujem testnu recurring naplatu od {amount}. Ovim počinje novi probni obračunski period.</span></label> : null}
      <button className={styles.primary} type="button" disabled={busy || !review?.canRun || !confirmed} onClick={() => void run()}>{busy ? <UiLoader variant="inline" label="Pokrećemo obnovu…" /> : `Pokreni testnu obnovu${amount ? ` · ${amount}` : ""}`}</button>
    </div> : null}
    {error ? <div className={styles.actionStack}><p role="alert" className={styles.error}>{error}</p><button className={styles.outline} type="button" disabled={busy} onClick={() => { setError(""); void refresh().catch(e => setError(e.message)); }}>Provjeri status</button></div> : null}
  </section>;
}
