import Link from "@/components/ui-link";
import { paymentMerchant as merchant } from "@/lib/payment-merchant";
import { paymentConversion } from "@/lib/payment-policies";
import styles from "./payment-disclosures.module.css";

export function PaymentDisclosures({ checkout = false }: { checkout?: boolean }) {
  const merchantDetails = <>
    <p><strong>{merchant.legalName}</strong> · PIB {merchant.taxId}<br />{merchant.address}<br />
      <a href={`mailto:${merchant.email}`}>{merchant.email}</a>{merchant.phone ? ` · ${merchant.phone}` : ""}
      {merchant.registrationNumber && <><br />Registarski broj: {merchant.registrationNumber}</>}
      {merchant.supportHours && <><br />Radno vrijeme podrške: {merchant.supportHours}</>}
    </p>
    {merchant.testDetails && <p role="note" data-merchant-test-details="">Registarski broj, telefon i radno vrijeme su izmišljeni testni podaci. Za podršku koristi navedeni e-mail.</p>}
  </>;
  const policyLinks = <nav aria-label="Uslovi kupovine">
    <Link href="/uslovi-koriscenja#kupovina">Kupovina i isporuka</Link>
    <Link href="/uslovi-koriscenja#reklamacije">Reklamacije i povraćaj</Link>
    <Link href="/uslovi-koriscenja#sigurnost-placanja">Sigurnost plaćanja</Link>
    <Link href="/uslovi-koriscenja#kontakt">Podaci trgovca</Link>
  </nav>;

  if (checkout) return <section className={`${styles.disclosures} ${styles.checkout}`} aria-label="Trgovac i uslovi plaćanja">
    <details className={styles.more}>
      <summary>Više o plaćanju <span aria-hidden="true" className={styles.chevron} /></summary>
      <div className={styles.detailBody}>
        {merchantDetails}
        <p>Sve cijene i plaćanja su u eurima (EUR). Digitalna isporuka nema dodatni trošak dostave. Prije potvrde provjeri sadržaj narudžbine i konačni iznos.</p>
        <p>Kartične podatke obrađuje AllSecure putem zaštićenih polja. ArtBoard ne prima i ne čuva puni broj kartice ni CVV/CVC. Banka može zatražiti 3D Secure potvrdu.</p>
        <p>{paymentConversion.local}</p>
        <p lang="en">{paymentConversion.english}</p>
        {policyLinks}
      </div>
    </details>
  </section>;

  return <section className={styles.disclosures} aria-label="Trgovac i uslovi plaćanja">
    {merchantDetails}
    {policyLinks}
  </section>;
}
