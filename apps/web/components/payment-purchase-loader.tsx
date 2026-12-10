"use client";
import { UiLoadingOverlay } from "./ui-loading-overlay";
import { useEffect, useState } from "react";
import Link from "@/components/ui-link";
import type { PaymentContext } from "@/lib/payment-context";
import { PaymentWorkspace } from "./payment-workspace";
export function PaymentPurchaseLoader({ id, product = "portfolio" }: { id: string; product?: "portfolio" | "generator" | "premium" }) {
  const [context, setContext] = useState<PaymentContext | null>(null), [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setContext(null); setError("");
    const path = product === "generator" ? `generator-purchases/${id}` : `purchases/${id}`;
    void fetch(product === "premium" ? `/api/artist/subscription/billing/attempts/${id}/checkout-context` : `/api/portfolio-commerce/${path}/checkout-context`, { cache: "no-store", signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]) }).then(async r => {
      const data = await r.json(); if (!r.ok) throw Error(data.message || "Narudžbina nije dostupna."); setContext(data);
    }).catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, [id, product]);
  if (context) return <PaymentWorkspace context={context} />;
  if (!error) return <UiLoadingOverlay active label="Provjeravamo tvoje plaćanje" detail="Učitavamo status iste narudžbine. Ne pokrećemo novu naplatu." />;
  return <section style={{ padding: "110px 20px" }}><h1>{error ? "Provjera plaćanja nije dostupna" : "Provjeravamo tvoje plaćanje"}</h1><p role={error ? "alert" : "status"}>{error ? "Detalji trenutno nijesu dostupni. Osvježi stranicu za novu provjeru; nemoj ponavljati uplatu." : "Učitavamo serverski status iste narudžbine. Ne pokrećemo novu naplatu."}</p>{error && <button type="button" onClick={() => window.location.reload()}>Ponovo provjeri</button>}<Link href={product === "premium" ? "/pretplata" : product === "generator" ? "/generator" : "/portfolio-builder"}>{product === "premium" ? "Nazad na pretplatu" : product === "generator" ? "Nazad u Generator" : "Nazad u Portfolio Builder"}</Link></section>;
}
