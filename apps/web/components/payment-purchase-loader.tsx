"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { PaymentContext } from "@/lib/payment-context";
import { PaymentWorkspace } from "./payment-workspace";
export function PaymentPurchaseLoader({ id, product = "portfolio" }: { id: string; product?: "portfolio" | "generator" | "premium" }) {
  const [context, setContext] = useState<PaymentContext | null>(null), [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setContext(null); setError("");
    const path = product === "generator" ? `generator-purchases/${id}` : `purchases/${id}`;
    void fetch(product === "premium" ? `/api/artist/subscription/billing/attempts/${id}/checkout-context` : `/api/portfolio-commerce/${path}/checkout-context`, { cache: "no-store", signal: abort.signal }).then(async r => {
      const data = await r.json(); if (!r.ok) throw Error(data.message || "Narudžbina nije dostupna."); setContext(data);
    }).catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, [id, product]);
  if (context) return <PaymentWorkspace context={context} />;
  return <section style={{ padding: "110px 20px" }}><p role={error ? "alert" : "status"}>{error || "Učitavam detalje narudžbine…"}</p><Link href={product === "generator" ? "/generator" : "/portfolio-builder"}>{product === "generator" ? "Nazad u Generator" : "Nazad u Portfolio Builder"}</Link></section>;
}
