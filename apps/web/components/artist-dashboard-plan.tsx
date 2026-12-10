"use client";
import { useState } from "react";
import type { PaymentPage } from "@/lib/artist-dashboard";
import type { SubscriptionOverview } from "@/lib/subscription-overview";
import { subscriptionDate, subscriptionMoney } from "@/lib/subscription-overview";
import { getDashboardPayments } from "@/services/artist-dashboard";
import { UiLoader } from "./ui-loader";
import styles from "./artist-dashboard.module.css";

type PlanUsageCardProps = {
  title: string; plan: string; allowance: string; used: number | null; limit?: number;
  usage: string; period: string; extra?: string; purchaseLabel?: string;
  purchase: string; href: string; action: string;
};

function PlanUsageCard({ title, plan, allowance, used, limit, usage, period, extra, purchaseLabel = "Dodatna kupovina", purchase, href, action }: PlanUsageCardProps) {
  return <section className={styles.planUsage} aria-label={title}>
    <h3>{title}</h3>
    <div className={styles.usageDetails}>
      <span className={styles.usageLabel}>Uključeno u {plan}</span>
      <span className={styles.usageValue}>{allowance}</span>
      <div className={styles.segments} role="img" aria-label={limit === undefined ? "Neograničeno" : used === null ? "Potrošnja trenutno nije dostupna" : `${used} od ${limit} iskorišćeno`}>
        {limit === undefined ? <span data-unlimited="true" /> : Array.from({ length: limit }, (_, i) => <span key={i} data-used={used !== null && i < used} />)}
      </div>
      <span className={styles.helper}>{usage}</span>
      <span className={styles.helper}>{period}</span>
      {extra ? <span className={styles.helper}>{extra}</span> : null}
    </div>
    <div className={styles.usageExtra}>
      <span className={styles.usageLabel}>{purchaseLabel}</span>
      <span>{purchase}</span>
      <a className={styles.outline} href={href}>{action}</a>
    </div>
  </section>;
}

export function ArtistDashboardPlan({ subscription: s, initialPayments }: { subscription: SubscriptionOverview; initialPayments: PaymentPage }) {
  const [payments, setPayments] = useState(initialPayments), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const premium = s.effectivePlan === "PREMIUM", q = s.usage.portfolio, g = s.usage.instagram;
  async function more() {
    setLoading(true); setError("");
    try { const p = await getDashboardPayments(payments.meta.page + 1); setPayments(old => ({ ...p, items: [...old.items, ...p.items] })); }
    catch (e) { setError(e instanceof Error ? e.message : "Istorija nije dostupna."); } finally { setLoading(false); }
  }
  return <div className={styles.panel}><section className={styles.card} aria-label="Trenutni plan"><div className={styles.planTop}><div className={styles.usageDetails}><span className={styles.kicker}>Trenutni plan</span><div className={styles.actions}><h2 className={styles.planName}>{premium ? "Premium" : "Free"}</h2><span className={styles.countPill}>{premium ? s.state === "CANCELED_PENDING_EXPIRY" ? "Aktivan do isteka" : s.state === "PAYMENT_FAILED" ? "Plaćanje nije uspjelo" : "Aktivan" : "Free plan"}</span></div><p className={styles.deleteText}>{premium ? `${s.billing.cancelAtPeriodEnd ? "Pristup do" : "Obnova"} ${subscriptionDate(s.billing.periodEnd)}` : "Besplatan plan, bez mjesečne pretplate."}</p>{premium && s.billing.paymentMethod ? <p className={styles.helper}>{s.billing.paymentMethod.brand} ···· {s.billing.paymentMethod.last4}</p> : premium ? <p className={styles.helper}>Podaci o kartici još nijesu dostupni.</p> : null}</div><div className={styles.usageDetails}><span className={styles.price}>{premium ? `${s.billing.monthlyAmountCents === null ? "od " : ""}${subscriptionMoney(s.billing.monthlyAmountCents ?? s.prices.premiumMinimumCents)}` : "0 €"}</span><span className={styles.helper}>{premium ? "mjesečno" : "bez pretplate"}</span>{premium && s.billing.monthlyAmountCents===null ? <span className={styles.helper}>Tačan ugovoreni iznos nije evidentiran.</span> : null}</div></div>
      <div className={styles.planGrid}>
        <PlanUsageCard title="Instagram objave" plan={premium ? "Premium" : "Free"}
          allowance={premium ? `${g.limit} objava mjesečno` : "1 besplatna objava"}
          used={g.known ? g.used : null} limit={g.limit}
          usage={g.known ? `${g.used} od ${g.limit} iskorišćeno${g.reserved ? ` · U obradi: ${g.reserved}` : ""}` : "Potrošnja trenutno nije dostupna."}
          period={g.periodEnd ? `Obnova ${subscriptionDate(g.periodEnd)}` : "Jednom po nalogu"}
          extra={g.purchased ? `Kupljene dodatne objave: ${g.purchased} · ne ističu` : undefined}
          purchase={`10 dodatnih objava · ${subscriptionMoney(s.prices.instagramPackCents)}`}
          href="/placanje?proizvod=dopuna-generatora" action="Kupi set" />
        <PlanUsageCard title="Portfolio Builder" plan={premium ? "Premium" : "Free"}
          allowance={premium ? `${q.limit} izvoza mjesečno` : "1 besplatan izvoz"}
          used={q.known ? q.used : null} limit={q.limit}
          usage={q.known ? `${q.used} od ${q.limit} iskorišćeno${q.reserved ? ` · U obradi: ${q.reserved}` : ""}` : "Potrošnja trenutno nije dostupna."}
          period={q.periodEnd ? `Obnova ${subscriptionDate(q.periodEnd)}` : "Jednom po nalogu"}
          purchase={`1 dodatni izvoz · ${subscriptionMoney(s.prices.extraExportCents)}`}
          href="/placanje?proizvod=portfolio" action="Kupi izvoz" />
        <PlanUsageCard title="QR vizit karta" plan={premium ? "Premium" : "Free"}
          allowance={premium ? "Neograničene verzije" : "1 besplatna QR kartica"}
          used={premium || !s.usage.qr.known ? null : s.usage.qr.available ? 0 : 1} limit={premium ? undefined : 1}
          usage={!s.usage.qr.known ? "Potrošnja trenutno nije dostupna." : premium ? "Nove verzije bez ograničenja." : `${s.usage.qr.available ? 0 : 1} od 1 iskorišćeno`}
          period={premium ? "Bez mjesečnog limita" : "Jednom po nalogu"}
          purchaseLabel={premium ? "Uključeno u Premium" : "Dodatne verzije"}
          purchase={premium ? "Bez dodatne naplate" : "Nove QR kartice uz Premium"}
          href={premium ? "/qr-vizit-karta" : "/pretplata/placanje?proizvod=premium"}
          action={premium ? "Otvori QR editor" : "Aktiviraj Premium"} />
      </div>

      {premium ? <p className={styles.helper}>Neiskorišćene mjesečne kvote ne prenose se u sljedeći mjesec.</p> : null}<div className={styles.actions}>{!premium ? <a className={styles.primary} href="/pretplata/placanje?proizvod=premium">Aktiviraj Premium</a> : null}<a className={styles.outline} href="/artist/subscription">Upravljaj pretplatom</a></div>
    </section><section className={styles.card} aria-labelledby="dashboard-payment-history"><h2 className={styles.fieldLabel} id="dashboard-payment-history">Istorija plaćanja</h2>{!payments.items.length ? <p className={styles.helper}>Još nema plaćanja.</p> : <div className={styles.tableScroll}><table className={styles.history}><thead><tr><th>Datum</th><th>Proizvod</th><th>Iznos</th><th>Račun</th></tr></thead><tbody>{payments.items.map(p=><tr key={p.id}><td>{subscriptionDate(p.paidAt || p.createdAt)}</td><td>{p.product === "GENERATOR_PACK" ? "Generator · 10 objava" : p.product === "GENERATOR_PACK" ? "Generator · 10 objava" : p.product === "CV" ? "CV PDF" : "Portfolio PDF"}{p.status==="REFUNDED" ? " · Refundirano" : ""}</td><td>{p.currency === "EUR" ? subscriptionMoney(p.amountCents) : `${(p.amountCents/100).toFixed(2)} ${p.currency}`}</td><td>{p.receiptUrl ? <a className={styles.outline} href={p.receiptUrl} target="_blank" rel="noopener noreferrer">Račun</a> : <button className={styles.outline} type="button" disabled title="Račun nije dostavljen od payment providera">Račun</button>}</td></tr>)}</tbody></table></div>}{payments.items.some(p=>!p.receiptUrl) ? <p className={styles.helper}>Računi će biti dostupni kada ih platni procesor dostavi. Evidencija kupovine nije fiskalni račun.</p> : null}{payments.meta.page < payments.meta.totalPages ? <button className={styles.outline} type="button" disabled={loading} onClick={() => void more()}>{loading ? <UiLoader variant="inline" label="Učitavamo…" /> : "Učitaj još"}</button> : null}{error ? <p className={styles.error} role="alert">{error}</p> : null}</section></div>;
}
