"use client";
import { UiLoadingOverlay } from "./ui-loading-overlay";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { newDeliverySecret } from "@/lib/portfolio-guest-transport";
import styles from "./portfolio-export-workspace.module.css";
export function PortfolioAccountPurchase({ id, disabled, onValidate, onBeforePurchase }: { id: string; disabled: boolean; onValidate?: () => boolean; onBeforePurchase?: () => Promise<{ id: string; revision?: number } | null> }) {
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [purchase, setPurchase] = useState<string | null>(null);
  const processing = busy || isNavigating;
  const sending = useRef(false);
  const attempt = useRef<{ operationKey: string; deliverySecret: string } | null>(null);
  const attemptDocument = useRef<string | null>(null);
  async function prepare() {
    if (sending.current || isNavigating) return;
    if (onValidate && !onValidate()) return;
    sending.current = true;
    setBusy(true); setError("");
    try {
      const saved = onBeforePurchase ? await onBeforePurchase() : { id };
      if (!saved) return;
      const documentKey = `${saved.id}:${saved.revision ?? ""}`;
      if (attemptDocument.current !== documentKey) { attempt.current = null; setPurchase(null); attemptDocument.current = documentKey; }
      else if (purchase) { startNavigation(() => router.push(`/pretplata/placanje?proizvod=portfolio&narudzbina=${purchase}`)); return; }
      attempt.current ??= { operationKey: crypto.randomUUID(), deliverySecret: newDeliverySecret() };
      const response = await fetch(`/api/portfolio-commerce/projects/${saved.id}/purchase`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(attempt.current) });
      const result = await response.json(); if (!response.ok) { if (response.status < 500) attempt.current = null; throw Error(result.message || "Narudžbina nije pripremljena."); }
      setPurchase(result.id);
      startNavigation(() => router.push(`/pretplata/placanje?proizvod=portfolio&narudzbina=${result.id}`));
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Narudžbina nije pripremljena."); }
    finally { sending.current = false; setBusy(false); }
  }
  return <div><UiLoadingOverlay active={processing} label="Pripremamo plaćanje" detail="Otvaramo detalje dodatnog izvoza." /><button type="button" className={styles.outline} disabled={processing || disabled} onClick={() => void prepare()}>{processing ? "Priprema…" : "Plati dodatni izvoz"}</button>
    {error ? <p className={styles.error} role="alert">{error}</p> : null}</div>;
}
