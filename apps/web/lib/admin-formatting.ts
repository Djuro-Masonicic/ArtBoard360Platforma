export const adminDate = (value?: string | null) => value ? new Intl.DateTimeFormat("sr-Latn-ME", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Podgorica",
}).format(new Date(value)) : "Nije evidentirano";

export const adminMoney = (amountCents: number, currency = "EUR") => new Intl.NumberFormat("sr-Latn-ME", {
  style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(amountCents / 100);

export const adminProduct = (value: string) => ({ PORTFOLIO_PDF: "Portfolio PDF", GENERATOR_PACK: "Generator · 10 objava", PORTFOLIO_EXPORT: "Portfolio izvoz" }[value] ?? value);
export const adminPaymentStatus = (value: string) => ({ PENDING: "Čeka uplatu", PAID: "Plaćeno", FAILED: "Neuspješno", REFUNDED: "Refundirano", CANCELLED: "Otkazano", VERIFIED: "Potvrđeno", RECEIVED: "Primljeno" }[value] ?? value);
