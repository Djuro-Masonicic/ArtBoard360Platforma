import styles from "./payment-branding.module.css";

type Brand = { name: string; file: string; href: string; width: number; height: number };

// Card order requested by AllSecure during the final compliance review.
const cards: Brand[] = [
  { name: "Visa", file: "visa.svg", href: "https://www.visa.co.uk/about-visa/visa-in-europe.html", width: 58, height: 34 },
  { name: "Maestro", file: "maestro.svg", href: "https://www.maestrocard.com/", width: 58, height: 34 },
  { name: "Mastercard", file: "mastercard.svg", href: "https://www.mastercard.us/en-us.html", width: 58, height: 34 },
];
const security: Brand[] = [
  { name: "Visa Secure", file: "visa-secure.svg", href: "https://rs.visa.com/pay-with-visa/security-and-assistance/protected-everywhere.html", width: 40, height: 40 },
  { name: "Mastercard Identity Check", file: "mastercard-id-check.svg", href: "https://www.mastercard.com/rs/consumer/credit-cards.html", width: 40, height: 40 },
];
const partners: Brand[] = [
  { name: "Hipotekarna banka", file: "hipotekarna-banka.png", href: "https://www.hipotekarnabanka.com/", width: 112, height: 26 },
  { name: "AllSecure", file: "allsecure.svg", href: "https://www.allsecure.rs/", width: 88, height: 24 },
];

// Reverse artwork supplied for dark backgrounds; checkout keeps its existing files.
const darkArtwork: Record<string, Pick<Brand, "file" | "width" | "height">> = {
  "mastercard.svg": { file: "mastercard-symbol.svg", width: 44, height: 34 },
  "maestro.svg": { file: "maestro-dark.svg", width: 48, height: 40 },
  "visa.svg": { file: "visa-white.png", width: 52, height: 20 },
  "mastercard-id-check.svg": { file: "mastercard-id-check-dark.svg", width: 92, height: 27 },
  "allsecure.svg": { file: "allsecure-dark.png", width: 104, height: 28 },
};

function BrandLinks({ brands, label, dark = false }: { brands: Brand[]; label: string; dark?: boolean }) {
  return <ul className={styles.group} aria-label={label}>
    {brands.map(brand => {
      const artwork = dark ? darkArtwork[brand.file] ?? brand : brand;
      return <li key={brand.file}>
      <a href={brand.href} target="_blank" rel="noopener noreferrer" aria-label={`${brand.name} — zvanični sajt (novi prozor)`}>
        {/* Serve original local artwork; no filters, cropping or recoloring. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/payments/${artwork.file}`} alt={brand.name} width={artwork.width} height={artwork.height} decoding="async" />
      </a>
    </li>; })}
  </ul>;
}

export function PaymentBranding({ variant = "checkout", tone = "light" }: { variant?: "checkout" | "footer"; tone?: "light" | "dark" }) {
  const dark = variant === "footer" && tone === "dark";
  return <section className={`${styles.branding} ${variant === "footer" ? styles.footer : ""}`} aria-label="Kartice i sigurnost plaćanja" data-payment-branding={variant}>
    {variant === "footer" ? <>
      <BrandLinks brands={cards} label="Prihvaćene kartice" dark={dark} />
      <BrandLinks brands={partners} label="Banka i platni procesor" dark={dark} />
      <BrandLinks brands={security} label="3D Secure programi" dark={dark} />
    </> : <>
      <div className={styles.methods}>
        <BrandLinks brands={cards} label="Prihvaćene kartice" dark={dark} />
        <BrandLinks brands={security} label="3D Secure programi" dark={dark} />
      </div>
      <BrandLinks brands={partners} label="Banka i platni procesor" dark={dark} />
    </>}
  </section>;
}
