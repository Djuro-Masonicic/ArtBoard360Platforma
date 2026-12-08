"use client";
import { UiLoader } from "./ui-loader";
import { UiLoadingOverlay } from "./ui-loading-overlay";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PortfolioProject } from "@/types/api";
import type { GuestPortfolioMemoryAdapter } from "@/lib/guest-portfolio-memory";
import { guestDocumentForm, newDeliverySecret } from "@/lib/portfolio-guest-transport";
import styles from "./portfolio-export-workspace.module.css";
import { formatPaymentAmount } from "@/lib/payment-context";

export function PortfolioGuestCheckout({ project, adapter, onPreview, disabled = false, onValidate }: { project: PortfolioProject; adapter: GuestPortfolioMemoryAdapter; onPreview: (url: string) => void; disabled?: boolean; onValidate?: () => boolean }) {
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [purchase, setPurchase] = useState<string | null>(null);
  const processing = busy || isNavigating;
  const sending = useRef(false);
  const attempt = useRef<{ operationKey: string; secret: string; project: PortfolioProject } | null>(null), preview = useRef("");
  const [operation, setOperation] = useState<"preview" | "purchase" | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/payment-catalog", { cache: "no-store", signal: abort.signal }).then(async response => {
      if (!response.ok) throw Error("Cijena kupovine nije dostupna.");
      const catalog = await response.json(); setPrice(catalog.guestExportCents);
    }).catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, []);
  useEffect(() => () => { if (preview.current) URL.revokeObjectURL(preview.current); }, []);
  async function send(action: "preview" | "purchase") {
    if (sending.current || isNavigating) return;
    if (onValidate && !onValidate()) return;
    if (action === "purchase" && purchase) {
      startNavigation(() => router.push(`/pretplata/placanje?proizvod=portfolio&narudzbina=${purchase}`));
      return;
    }
    sending.current = true;
    setBusy(true); setOperation(action); setError("");
    try {
      if (!attempt.current && action === "purchase") attempt.current = { operationKey: crypto.randomUUID(), secret: newDeliverySecret(), project: structuredClone(project) };
      const frozen = action === "preview" ? { operationKey: crypto.randomUUID(), secret: newDeliverySecret(), project } : attempt.current!;
      const form = await guestDocumentForm(action === "preview" ? project : frozen.project, adapter, frozen.operationKey, frozen.secret);
      const response = await fetch(`/api/portfolio-commerce/guest/${action}`, { method: "POST", body: form, cache: "no-store" });
      if (!response.ok) { const result = await response.json(); if (action === "purchase" && response.status < 500) attempt.current = null; throw Error(result.message || "Zahtjev nije uspio."); }
      if (action === "purchase") {
        const result = await response.json();
        setPurchase(result.id);
        // The proxy has set the HttpOnly delivery cookie before navigation.
        // Opening checkout does not submit a payment or mark the order paid.
        // Keep feedback visible until Next commits the checkout route, too.
        startNavigation(() => router.push(`/pretplata/placanje?proizvod=portfolio&narudzbina=${result.id}`));
      }
      else { const url = URL.createObjectURL(await response.blob()); if (preview.current) URL.revokeObjectURL(preview.current); preview.current = url; onPreview(url); }
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Zahtjev nije uspio."); }
    finally { sending.current = false; setBusy(false); setOperation(null); }
  }
  return <section className={styles.card} aria-label="Guest kupovina">
    <UiLoadingOverlay active={isNavigating || (busy && operation === "purchase")} label="Pripremamo plaćanje" detail="Čuvamo sadržaj narudžbine i otvaramo stranicu za plaćanje." />
    {busy && operation === "preview" ? <UiLoader label="Pripremamo tvoj PDF pregled" detail="Slike i stranice se obrađuju bez čuvanja drafta." /> : null}
    <h2>Guest PDF{price !== null ? ` · ${formatPaymentAmount(price)}` : ""}</h2>
    <p className={styles.help}>Uređivanje je privremeno. Refresh briše nezavršeni rad. Pregled ima watermark i ne čuva draft.</p>
    <button className={styles.outline} disabled={processing || disabled} onClick={() => void send("preview")} type="button">PDF preview</button>
    <button className={styles.primary} disabled={processing || disabled || price === null} onClick={() => void send("purchase")} type="button">{processing ? "Obrada…" : price === null ? "Učitavam cijenu…" : `Plati · ${formatPaymentAmount(price)}`}</button>
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {disabled ? <p className={styles.help}>Provjeri podatke forme prije PDF pregleda ili pripreme narudžbine.</p> : null}
  </section>;
}
