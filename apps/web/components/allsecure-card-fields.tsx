"use client";
import { UiLoader } from "./ui-loader";

import Script from "next/script";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./payment-workspace.module.css";
import type { PaymentCustomer } from "@/lib/payment-customer";
import { OPPORTUNITY_COUNTRIES } from "@/lib/opportunity-countries";

type PaymentJsInstance = {
  init: (key: string, numberId: string, cvvId: string, ready: () => void) => void;
  tokenize: (
    data: { card_holder: string; month: string; year: string },
    success: (token: string) => void,
    failure: (errors: { message?: string }[]) => void,
  ) => void;
  setNumberStyle?: (style: Record<string, string>) => void;
  setCvvStyle?: (style: Record<string, string>) => void;
  setNumberPlaceholder?: (text: string) => void;
  setCvvPlaceholder?: (text: string) => void;
};

export function AllSecureCardFields({ onToken, onTokenizing, disabled = false, amountLabel, buyerName = "", buyerPhone, live = false }: {
  onToken: (token: string, customer: PaymentCustomer) => Promise<void>;
  onTokenizing?: (active: boolean) => void;
  disabled?: boolean;
  amountLabel: string;
  buyerName?: string;
  buyerPhone?: string | null;
  live?: boolean;
}) {
  const id = useId().replace(/[^a-z0-9_-]/gi, "");
  const numberId = `allsecure-number-${id}`, cvvId = `allsecure-cvv-${id}`;
  const paymentRef = useRef<PaymentJsInstance | null>(null);
  const pendingRef = useRef(false), mounted = useRef(true);
  const [ready, setReady] = useState(false), [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [cardHolder, setCardHolder] = useState("");
  const [customer, setCustomer] = useState<PaymentCustomer>(() => {
    const [firstName = "", ...lastName] = buyerName.trim().split(/\s+/);
    return { firstName, lastName: lastName.join(" "), billingAddress1: "", billingCity: "", billingPostcode: "", billingCountry: "", billingPhone: buyerPhone ?? "" };
  });
  const updateCustomer = (key: keyof PaymentCustomer, value: string) => setCustomer(old => ({ ...old, [key]: value }));
  const [month, setMonth] = useState(""), [year, setYear] = useState("");
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  function initialize() {
    if (paymentRef.current) return;
    const key = process.env.NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY?.trim();
    const PaymentJs = (window as Window & { PaymentJs?: new () => PaymentJsInstance }).PaymentJs;
    if (!key || !PaymentJs) {
      setError(!key ? "Nedostaje javni AllSecure integration ključ." : "Payment.js nije dostupan.");
      return;
    }
    try {
      const payment = new PaymentJs();
      paymentRef.current = payment;
      payment.init(key, numberId, cvvId, () => {
        if (!mounted.current) return;
        const fieldStyle = {
          width: "100%", height: "46px", "box-sizing": "border-box",
          padding: "13px 14px", border: "1.4px solid #e3e5eb", "border-radius": "12px",
          background: "#f7f7f9", color: "#111318", "font-family": "Arial, sans-serif",
          "font-size": "15px", outline: "none",
        };
        payment.setNumberStyle?.(fieldStyle);
        payment.setCvvStyle?.(fieldStyle);
        payment.setNumberPlaceholder?.("Broj kartice");
        payment.setCvvPlaceholder?.("CVV / CVC");
        setError("");
        setReady(true);
      });
    } catch {
      paymentRef.current = null;
      setError("Priprema kartičnih polja nije uspjela.");
    }
  }

  async function submit() {
    const payment = paymentRef.current;
    if (!payment || !ready || disabled || pendingRef.current) return;
    const cardYear = Number(year), cardMonth = Number(month), now = new Date();
    if (!cardHolder.trim() || !/^\d{1,2}$/.test(month) || cardMonth < 1 || cardMonth > 12 ||
        !/^\d{4}$/.test(year) || cardYear < now.getFullYear() ||
        (cardYear === now.getFullYear() && cardMonth < now.getMonth() + 1)) {
      setError("Unesi ime na kartici i ispravan mjesec i godinu isteka.");
      return;
    }
    if (!customer.firstName.trim() || !customer.lastName.trim() || customer.firstName.trim().length > 50 || customer.lastName.trim().length > 50) {
      setError("Unesi ime i prezime kupca prije plaćanja.");
      return;
    }
    if (!customer.billingAddress1?.trim() || !customer.billingCity?.trim() || !customer.billingPostcode?.trim() || !customer.billingCountry) {
      setError("Unesi adresu, grad, poštanski broj i državu prije plaćanja.");
      return;
    }
    const phone = customer.billingPhone?.trim().replace(/[\s().\/-]/g, "").replace(/^00/, "+");
    if (phone && !/^\+?\d{6,15}$/.test(phone)) {
      setError("Provjeri broj telefona ili ostavi polje prazno.");
      return;
    }
    const buyer = Object.fromEntries(Object.entries(customer).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value)) as PaymentCustomer;
    if (phone) buyer.billingPhone = phone;
    pendingRef.current = true;
    setPending(true);
    onTokenizing?.(true);
    setError("");
    try {
      // The token stays in this call only; no logging or persistent browser storage.
      const token = await new Promise<string>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => complete(Error("Dobijanje tokena traje predugo. Pokušaj ponovo.")), 30_000);
        const complete = (value: string | Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          value instanceof Error ? reject(value) : resolve(value);
        };
        try {
          payment.tokenize({ card_holder: cardHolder.trim(), month: String(cardMonth), year },
            value => complete(typeof value === "string" && value ? value : Error("AllSecure nije vratio token.")),
            () => complete(Error("Provjeri kartične podatke u AllSecure poljima.")));
        } catch { complete(Error("Dobijanje tokena nije uspjelo.")); }
      });
      if (mounted.current) await onToken(token, buyer);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Plaćanje nije pokrenuto.");
    } finally {
      pendingRef.current = false;
      onTokenizing?.(false);
      if (mounted.current) setPending(false);
    }
  }

  return (
    <section className={styles.cardFields} aria-label={live ? "AllSecure LIVE plaćanje" : "AllSecure sandbox plaćanje"}
      onKeyDown={event => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); event.stopPropagation(); void submit(); }
      }}>
      <Script id={live ? "allsecure-payment-js-live" : "allsecure-payment-js"}
        src={live ? "https://asxgw.com/js/integrated/payment.1.3.min.js" : "https://asxgw.paymentsandbox.cloud/js/integrated/payment.1.3.min.js"}
        data-main="payment-js" strategy="afterInteractive" onReady={initialize}
        onError={() => setError("AllSecure biblioteka nije mogla da se učita.")} />
      <h3 data-ab-type="eyebrow">Podaci kupca</h3>
      <div className={styles.fields}>
        <div className={styles.fieldPair}>
          <label>Ime kupca<input autoComplete="given-name" required maxLength={50} disabled={disabled || pending}
            value={customer.firstName} onChange={e => updateCustomer("firstName", e.target.value)} /></label>
          <label>Prezime kupca<input autoComplete="family-name" required maxLength={50} disabled={disabled || pending}
            value={customer.lastName} onChange={e => updateCustomer("lastName", e.target.value)} /></label>
        </div>
        <label>Telefon (opciono)<input type="tel" autoComplete="tel" maxLength={32} placeholder="+382 67 123 456" disabled={disabled || pending}
          value={customer.billingPhone ?? ""} onChange={e => updateCustomer("billingPhone", e.target.value)} /></label>
        <div className={styles.billingDetails}>
          <div className={styles.fields}>
            <label>Adresa<input autoComplete="billing address-line1" required maxLength={50} disabled={disabled || pending}
              value={customer.billingAddress1 ?? ""} onChange={e => updateCustomer("billingAddress1", e.target.value)} /></label>
            <div className={styles.fieldPair}>
              <label>Grad<input autoComplete="billing address-level2" required maxLength={50} disabled={disabled || pending}
                value={customer.billingCity ?? ""} onChange={e => updateCustomer("billingCity", e.target.value)} /></label>
              <label>Poštanski broj<input autoComplete="billing postal-code" required maxLength={16} disabled={disabled || pending}
                value={customer.billingPostcode ?? ""} onChange={e => updateCustomer("billingPostcode", e.target.value)} /></label>
            </div>
            <label>Država<select aria-label="Država" autoComplete="billing country" required disabled={disabled || pending}
              value={customer.billingCountry ?? ""} onChange={e => updateCustomer("billingCountry", e.target.value)}>
              <option value="">Odaberi državu</option>
              {OPPORTUNITY_COUNTRIES.filter(c => /^[A-Z]{2}$/.test(c.code) && c.code !== "XK").map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select></label>
          </div>
        </div>
      </div>
      <h3 className={styles.cardFieldsHeading} data-ab-type="eyebrow">{live ? "Plaćanje karticom · AllSecure LIVE" : "Testna kartica · AllSecure sandbox"}</h3>
      <div className={styles.fields}>
        <label>Ime i prezime na kartici
          <input autoComplete="cc-name" placeholder="Ime i prezime" maxLength={100}
            disabled={disabled || pending} value={cardHolder} onChange={e => setCardHolder(e.target.value)} />
        </label>
        <div><span>Broj kartice</span><div id={numberId} className={styles.hostedField} /></div>
        <div><span>CVV / CVC</span><div id={cvvId} className={styles.hostedField} /></div>
        <div className={styles.fieldPair}>
          <label>Mjesec isteka<input inputMode="numeric" autoComplete="cc-exp-month" placeholder="MM"
            maxLength={2} disabled={disabled || pending} value={month} onChange={e => setMonth(e.target.value)} /></label>
          <label>Godina isteka<input inputMode="numeric" autoComplete="cc-exp-year" placeholder="GGGG"
            maxLength={4} disabled={disabled || pending} value={year} onChange={e => setYear(e.target.value)} /></label>
        </div>
      </div>
      <button type="button" className={styles.submit} onClick={() => void submit()}
        disabled={!ready || disabled || pending}>
        {pending ? "Pripremamo plaćanje…" : `${live ? "Plati karticom" : "Plati testnom karticom"} · ${amountLabel}`}
      </button>
      {!ready && !error && <UiLoader variant="inline" label="Pripremamo kartična polja…" />}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
