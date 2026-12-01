"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export function PortfolioEmailAccess({ id }: { id: string }) {
  const router = useRouter(), token = useRef<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    token.current ??= new URLSearchParams(window.location.hash.slice(1)).get("access") ?? "";
    // Remove the capability before any request or navigation; it is never sent
    // as a query parameter, persisted in browser storage or exposed in markup.
    window.history.replaceState(null, "", window.location.pathname);
    if (!/^[a-f0-9]{64}$/.test(token.current)) {
      setError("Link za pristup nije ispravan. Otvori puni link iz maila.");
      return () => abort.abort();
    }
    void fetch(`/api/portfolio-commerce/purchases/${id}/email-access`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token.current }), cache: "no-store", signal: abort.signal,
    }).then(async response => {
      if (!response.ok) throw Error("Link je istekao, opozvan ili nije ispravan.");
      if (!abort.signal.aborted) {
        token.current = null;
        router.replace(`/pretplata/placanje?proizvod=portfolio&narudzbina=${id}`);
      }
    }).catch(() => { if (!abort.signal.aborted) setError("Pristup nije dostupan. Provjeri link ili pokušaj ponovo iz maila."); });
    return () => abort.abort();
  }, [id, router]);
  return <section style={{ padding: "110px 20px" }}>
    <p role={error ? "alert" : "status"}>{error || "Otvaram tvoju narudžbinu…"}</p>
    {error ? <Link href="/portfolio-builder">Portfolio Builder</Link> : null}
  </section>;
}
