import type { PaymentReceipt } from "./payment-receipt.types";

// Pure shared presentation: the browser and email use the same safe fields,
// labels, EUR formatting and Montenegro time zone. No server configuration.
export type ReceiptRow = { label: string; value: string; emphasis?: boolean; reference?: boolean };
export function paymentReceiptRows(receipt: PaymentReceipt): ReceiptRow[] {
  const missing = "Nije dostavljeno";
  const services = { PORTFOLIO: "Portfolio PDF", CV: "CV PDF", GENERATOR_PACK: "Generator — 10 dodatnih objava", PREMIUM: "ArtBoard Premium članstvo" };
  const instant = new Date(receipt.receivedAt);
  const date = Number.isFinite(instant.getTime()) ? new Intl.DateTimeFormat("sr-Latn-ME", {
    dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Podgorica",
  }).format(instant) : missing;
  return [
    { label: "Naziv usluge", value: receipt.product ? services[receipt.product] : "ArtBoard usluga" },
    { label: "Status plaćanja", value: receipt.status === "PAID" ? "Uspješno" : "Neuspješno" },
    { label: "Kod rezultata (response code)", value: receipt.responseCode ?? missing, reference: true },
    { label: "Opis rezultata", value: receipt.responseDescription ?? (receipt.status === "PAID" ? "Plaćanje je uspješno potvrđeno." : "Plaćanje nije uspjelo. Sistem nije dostavio detaljan razlog odbijanja.") },
    { label: "Broj narudžbine", value: receipt.orderId, reference: true },
    { label: "Iznos", value: new Intl.NumberFormat("sr-Latn-ME", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(receipt.amountCents / 100) + " " + receipt.currency, emphasis: true },
    { label: "Tip kartice", value: receipt.cardBrand?.toUpperCase() ?? missing },
    { label: "Prvih šest cifara", value: receipt.first6 ?? missing },
    { label: "Posljednje četiri cifre", value: receipt.last4 ? "•••• " + receipt.last4 : missing },
    { label: "Broj transakcije", value: receipt.transactionId ?? missing, reference: true },
    { label: "Kod autorizacije", value: receipt.authorizationCode ?? (receipt.status === "FAILED" ? "Nije odobrena" : missing), reference: true },
    { label: "Datum potvrde (Crna Gora)", value: date },
  ];
}
