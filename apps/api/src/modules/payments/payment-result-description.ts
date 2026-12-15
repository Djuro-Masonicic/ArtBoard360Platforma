/** Customer-facing fallbacks for Exchange codes when the provider omits its message.
 * Source: https://asxgw.com/documentation/gateway#payment-errors
 * Keep supplied, sanitized provider details: adapters may explain a decline more precisely.
 * This module is shared with the web receipt and must have no server dependencies.
 */
const exchangeReasons: Record<string, string> = {
  "2001": "Dozvola za korišćenje kartice je opozvana.",
  "2002": "Plaćanje je otkazao korisnik.",
  "2003": "Banka je odbila transakciju.",
  "2004": "Dostignut je dozvoljeni limit plaćanja.",
  "2005": "Vrijeme za završetak plaćanja je isteklo.",
  "2006": "Nema dovoljno raspoloživih sredstava za plaćanje.",
  "2007": "Podaci za plaćanje nijesu ispravni.",
  "2008": "Kartica nije važeća.",
  "2009": "Kartica je istekla.",
  "2010": "Transakcija je odbijena zbog sumnje na zloupotrebu kartice.",
  "2011": "Kartica nije podržana za ovu naplatu.",
  "2012": "Transakcija je otkazana.",
  "2013": "Sigurnosna provjera je odbila transakciju.",
  "2014": "Banka je označila karticu za zadržavanje.",
  "2015": "Kartica je prijavljena kao izgubljena.",
  "2016": "Kartica je prijavljena kao ukradena.",
  "2017": "IBAN nije ispravan.",
  "2018": "BIC nije ispravan.",
  "2019": "Podaci kupca nijesu ispravni.",
  "2020": "Nedostaje CVV/CVC kod kartice.",
  "2021": "3D Secure potvrda nije uspjela.",
  "2022": "Banka zahtijeva dodatnu 3D Secure potvrdu.",
  "3001": "Isteklo je vrijeme čekanja na odgovor platnog sistema.",
  "3002": "Platni sistem ne dozvoljava ovu transakciju.",
  "3003": "Platni sistem je privremeno nedostupan.",
  "3004": "Platni sistem je prepoznao ponovljen identifikator transakcije.",
  "3005": "Došlo je do greške u komunikaciji sa platnim sistemom.",
};

const missingReason = "Plaćanje nije uspjelo. Sistem nije dostavio detaljan razlog odbijanja.";
export function paymentResultDescription(receipt: {
  status: "PAID" | "FAILED";
  responseCode?: string | null;
  responseDescription?: string | null;
}): string {
  const supplied = receipt.responseDescription?.trim();
  const code = receipt.responseCode ?? "";
  const mapped = Object.hasOwn(exchangeReasons, code) ? exchangeReasons[code] : undefined;
  const generic = ["Transaction failed", "Payment declined", "Request failed", "Transaction declined"].includes(supplied ?? "");
  if (supplied && supplied !== missingReason && !["ERROR", "FAILED", "NOK"].includes(supplied) && !(receipt.status === "FAILED" && mapped && generic)) return supplied;
  if (receipt.status === "PAID") return "Plaćanje je uspješno potvrđeno.";
  return mapped ?? missingReason;
}
