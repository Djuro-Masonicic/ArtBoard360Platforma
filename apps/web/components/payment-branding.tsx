import styles from "./payment-branding.module.css";

type Brand = { name: string; file: string; href: string; width: number; height: number };

// Keep Mastercard and Maestro adjacent and in this order (bank instructions).
const cards: Brand[] = [
  { name: "Mastercard", file: "mastercard.svg", href: "https://www.mastercard.us/en-us.html", width: 58, height: 34 },
  { name: "Maestro", file: "maestro.svg", href: "https://www.maestrocard.com/", width: 58, height: 34 },
  { name: "Visa", file: "visa.svg", href: "https://www.visa.co.uk/about-visa/visa-in-europe.html", width: 58, height: 34 },
];
const security: Brand[] = [
  { name: "Visa Secure", file: "visa-secure.svg", href: "https://rs.visa.com/pay-with-visa/security-and-assistance/protected-everywhere.html", width: 40, height: 40 },
  { name: "Mastercard Identity Check", file: "mastercard-id-check.svg", href: "https://www.mastercard.com/rs/consumer/credit-cards.html", width: 40, height: 40 },
];
const partners: Brand[] = [
  { name: "Hipotekarna banka", file: "hipotekarna-banka.png", href: "https://www.hipotekarnabanka.com/", width: 112, height: 26 },
  { name: "AllSecure", file: "allsecure.svg", href: "https://www.allsecure.rs/", width: 88, height: 24 },
];

function BrandLinks({ brands, label }: { brands: Brand[]; label: string }) {
  return <ul className={styles.group} aria-label={label}>
    {brands.map(brand => <li key={brand.file}>
      <a href={brand.href} target="_blank" rel="noopener noreferrer" aria-label={`${brand.name} — zvanični sajt (novi prozor)`}>
        {/* Serve original local artwork; no filters, cropping or recoloring. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/payments/${brand.file}`} alt={brand.name} width={brand.width} height={brand.height} decoding="async" />
      </a>
    </li>)}
  </ul>;
}

export function PaymentBranding() {
  return <section className={styles.branding} aria-label="Kartice i sigurnost plaćanja" data-payment-branding="checkout">
    <div className={styles.methods}>
      <BrandLinks brands={cards} label="Prihvaćene kartice" />
      <BrandLinks brands={security} label="3D Secure programi" />
    </div>
    <BrandLinks brands={partners} label="Banka i platni procesor" />
  </section>;
}
