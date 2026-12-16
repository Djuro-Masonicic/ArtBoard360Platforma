"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, CreditCard, FileText, Camera as Instagram, QrCode, Sparkles, Wallet } from "lucide-react";
import type { DashboardPayment, PaymentPage } from "@/lib/artist-dashboard";
import type { SubscriptionOverview } from "@/lib/subscription-overview";
import { subscriptionDate, subscriptionMoney } from "@/lib/subscription-overview";
import { getDashboardPayments } from "@/services/artist-dashboard";
import { UiLoader } from "./ui-loader";
import { UsageMeter } from "./usage-meter";
import styles from "./artist-dashboard-plan.module.css";

type PlanUsageCardProps = {
  title: string; icon: typeof Instagram; allowance: string; used: number | null; limit?: number;
  usage: string; period: string; extra?: string; purchase: string; href: string; action: string;
};
function PlanUsageCard({ title, icon: Icon, allowance, used, limit, usage, period, extra, purchase, href, action }: PlanUsageCardProps) {
  return <section className={styles.usageCard} aria-label={title}>
    <div className={styles.toolHeading}><span className={styles.icon} aria-hidden="true"><Icon size={21} /></span><h3>{title}</h3></div>
    <p className={styles.allowance}>{allowance}</p><UsageMeter used={used} limit={limit} />
    <p className={styles.usageText}>{usage}</p><p className={styles.note}>{period}</p>
    {extra ? <p className={styles.note}>{extra}</p> : null}
    <div className={styles.toolFooter}><p>{purchase}</p><a className={styles.toolAction} href={href}>{action}<ArrowRight size={15} aria-hidden="true" /></a></div>
  </section>;
}
function paymentLabel(p: DashboardPayment) {
  return p.product === "PREMIUM" ? "Premium" : p.product === "GENERATOR_PACK" ? "Generator · 10 objava" : p.product === "CV" ? "CV PDF" : "Portfolio PDF";
}
function paymentTime(value: string) {
  return Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("sr-Latn-ME", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Podgorica" }).format(new Date(value)) : "";
}
function paymentCount(total: number) {
  const last = total % 10, lastTwo = total % 100;
  return `${total} ${last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? "uplate" : "uplata"}`;
}
export function ArtistDashboardPlan({ subscription: s, initialPayments }: { subscription: SubscriptionOverview; initialPayments: PaymentPage }) {
  const [payments, setPayments] = useState(initialPayments), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const inflight = useRef(false), requestVersion = useRef(0);
  useEffect(() => { requestVersion.current++; setPayments(initialPayments); setError(""); }, [initialPayments]);
  const premium = s.effectivePlan === "PREMIUM", q = s.usage.portfolio, g = s.usage.instagram;
  const canceled = s.billing.cancelAtPeriodEnd, failed = s.state === "PAYMENT_FAILED" || s.state === "SUSPENDED";
  const card = s.billing.paymentMethod;
  async function more() {
    if (inflight.current) return;
    inflight.current = true; setLoading(true); setError(""); const version = requestVersion.current;
    try {
      const next = await getDashboardPayments(payments.meta.page + 1);
      if (version === requestVersion.current) setPayments(old => ({ ...next, items: [...old.items, ...next.items.filter(p => !old.items.some(x => x.id === p.id && x.product === p.product))] }));
    } catch (e) { if (version === requestVersion.current) setError(e instanceof Error ? e.message : "Istorija nije dostupna."); }
    finally { inflight.current = false; setLoading(false); }
  }
  return <div className={styles.panel} data-dashboard-plan="">
    <section className={styles.summary} aria-label="Trenutni plan"><div className={styles.summaryTop}>
      <div className={styles.planIdentity}><span className={styles.planIcon} aria-hidden="true"><Sparkles size={25} /></span><div>
        <p className={styles.eyebrow}>Tvoj plan</p><div className={styles.planTitle}><h2>{premium ? "Premium" : "Free"}</h2><span className={styles.badge}>{failed ? "Provjeri naplatu" : premium ? canceled ? "Obnova isključena" : "Aktivan" : "Besplatno"}</span></div>
        <p className={styles.note}>{premium ? `${canceled ? "Pristup do" : "Sljedeća obnova"} ${subscriptionDate(s.billing.accessUntil || s.billing.periodEnd)}` : "Osnovni alati za predstavljanje tvog rada."}</p>
      </div></div>
      <div className={styles.billing}><p className={styles.price}>{premium ? `${s.billing.monthlyAmountCents === null ? "od " : ""}${subscriptionMoney(s.billing.monthlyAmountCents ?? s.prices.premiumMinimumCents)}` : subscriptionMoney(0)}<span>{premium ? "/ mjesečno" : "bez pretplate"}</span></p>
        {premium && card ? <p className={styles.method}><CreditCard size={16} aria-hidden="true" />{card.brand?.toUpperCase() ?? "Kartica"} ···· {card.last4 ?? "••••"}</p> : null}
      </div>
    </div><div className={styles.summaryFooter}><p>{premium ? canceled ? "Buduće automatske naplate su isključene. Plaćeni period ostaje dostupan." : "Upravljaj iznosom, karticom i automatskom obnovom na jednom mjestu." : "Aktiviraj Premium za veće mjesečne kvote i neograničeno uređivanje profila."}</p>
      <a className={styles.primary} href={premium ? "/artist/subscription" : "/pretplata/placanje?proizvod=premium"}>{premium ? "Upravljaj pretplatom" : "Aktiviraj Premium"}<ArrowRight size={16} aria-hidden="true" /></a>
    </div></section>

    <section aria-labelledby="plan-usage-title"><div className={styles.sectionHeading}><h2 id="plan-usage-title">Tvoji alati i potrošnja</h2><p>{premium ? "Mjesečne kvote u Premium planu" : "Uključeno u besplatan nalog"}</p></div>
      <div className={styles.tools}>
        <PlanUsageCard title="Instagram objave" icon={Instagram} allowance={premium ? `${g.limit} objava mjesečno` : "1 besplatna objava"}
          used={g.known ? g.used : null} limit={g.limit}
          usage={g.known ? `${g.used} od ${g.limit} iskorišćeno${g.reserved ? ` · U obradi: ${g.reserved}` : ""}` : "Potrošnja trenutno nije dostupna."}
          period={g.periodEnd ? `${canceled ? "Period do" : "Obnova"} ${subscriptionDate(g.periodEnd)}` : "Jednom po nalogu"}
          extra={g.purchased ? `Dodatne objave: ${g.purchased} · ne ističu` : undefined}
          purchase={`10 dodatnih objava · ${subscriptionMoney(s.prices.instagramPackCents)}`} href="/placanje?proizvod=dopuna-generatora" action="Kupi set" />
        <PlanUsageCard title="Portfolio Builder" icon={FileText} allowance={premium ? `${q.limit} izvoza mjesečno` : "1 besplatan izvoz"}
          used={q.known ? q.used : null} limit={q.limit}
          usage={q.known ? `${q.used} od ${q.limit} iskorišćeno${q.reserved ? ` · U obradi: ${q.reserved}` : ""}` : "Potrošnja trenutno nije dostupna."}
          period={q.periodEnd ? `${canceled ? "Period do" : "Obnova"} ${subscriptionDate(q.periodEnd)}` : "Jednom po nalogu"}
          purchase={`1 dodatni izvoz · ${subscriptionMoney(s.prices.extraExportCents)}`} href="/placanje?proizvod=portfolio" action="Kupi izvoz" />
        <PlanUsageCard title="QR vizit karta" icon={QrCode} allowance={premium ? "Neograničene verzije" : "1 besplatna QR kartica"}
          used={premium || !s.usage.qr.known ? null : s.usage.qr.available ? 0 : 1} limit={premium ? undefined : 1}
          usage={!s.usage.qr.known ? "Potrošnja trenutno nije dostupna." : premium ? "Kreiraj novu verziju kad god želiš." : `${s.usage.qr.available ? 0 : 1} od 1 iskorišćeno`}
          period={premium ? "Bez mjesečnog limita" : "Jednom po nalogu"} purchase={premium ? "Uključeno u Premium" : "Nove QR kartice uz Premium"}
          href={premium ? "/qr-vizit-karta" : "/pretplata/placanje?proizvod=premium"} action={premium ? "Otvori editor" : "Aktiviraj Premium"} />
      </div>{premium ? <p className={styles.quotaNote}>Neiskorišćene mjesečne kvote ne prenose se u sljedeći mjesec. Kupljene dodatne objave ne ističu.</p> : null}
    </section>

    <section className={styles.history} aria-labelledby="dashboard-payment-history">
      <div className={styles.sectionHeading}><div><h2 id="dashboard-payment-history">Istorija plaćanja</h2><p>Premium pretplata i jednokratne kupovine.</p></div>{payments.meta.total > 0 ? <span className={styles.badge}>{paymentCount(payments.meta.total)}</span> : null}</div>
      {!payments.items.length ? <div className={styles.empty}><span className={styles.icon} aria-hidden="true"><Wallet size={22} /></span><div><h3>Još nema evidentiranih uplata</h3><p>Potvrđene kupovine i obnove Premiuma pojaviće se ovdje.</p></div></div>
        : <><div className={styles.tableHeading} aria-hidden="true"><span>Usluga</span><span>Datum</span><span>Iznos</span><span /></div><ul className={styles.payments}>{payments.items.map(p => {
          const Icon = p.product === "PREMIUM" ? CreditCard : p.product === "GENERATOR_PACK" ? Instagram : FileText;
          const paidDate = p.paidAt || p.createdAt, details = p.detailsUrl || p.receiptUrl;
          return <li key={p.product + ":" + p.id} className={styles.payment}>
            <div className={styles.service}><span className={styles.icon} aria-hidden="true"><Icon size={20} /></span><div><h3>{paymentLabel(p)}</h3><p>{p.product === "PREMIUM" ? p.paymentKind === "RECURRING" ? "Automatska obnova" : p.paymentKind === "INITIAL" ? "Prva uplata" : "Pretplata" : "Jednokratna kupovina"}</p></div></div>
            <div className={styles.paymentDate}><span>{subscriptionDate(paidDate)}</span><small>{paymentTime(paidDate)}</small></div>
            <div className={styles.paymentAmount}><strong>{p.currency === "EUR" ? subscriptionMoney(p.amountCents) : `${(p.amountCents / 100).toFixed(2)} ${p.currency}`}</strong><span><Check size={12} aria-hidden="true" />{p.status === "REFUNDED" ? "Refundirano" : "Plaćeno"}</span></div>
            <div className={styles.paymentAction}>{details ? <a href={details} aria-label={`Detalji: ${paymentLabel(p)}, ${subscriptionDate(paidDate)}`}>Detalji<ArrowRight size={15} aria-hidden="true" /></a> : <span>Evidentirano</span>}</div>
          </li>;
        })}</ul></>}
      {payments.meta.page < payments.meta.totalPages ? <button className={styles.secondary} type="button" disabled={loading} onClick={() => void more()}>{loading ? <UiLoader variant="inline" label="Učitavamo…" /> : "Učitaj još"}</button> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </section>
  </div>;
}
