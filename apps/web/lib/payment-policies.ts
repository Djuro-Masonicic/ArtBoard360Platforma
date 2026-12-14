// Shared legal/checkout disclosures adapted from AllSecure's supplied templates.
export const paymentMethodsDescription = "Plaćanje digitalnih proizvoda i usluga na ArtBoardu moguće je platnim karticama Visa, Maestro i Mastercard koje podržavaju plaćanje preko interneta. Kartično plaćanje realizuje se u saradnji sa AllSecure d.o.o. i Hipotekarnom bankom, na bezbjedan i sertifikovan način preko AllSecure Payment Gateway-a.";

export const paymentCardProtection = {
  transport: "Prilikom unosa podataka o platnoj kartici, povjerljive informacije prenose se preko javne mreže u zaštićenoj (kriptovanoj) formi, upotrebom SSL/TLS enkripcije, tokenizacije osjetljivih podataka i u skladu sa PCI DSS standardima. Puni broj kartice i CVV/CVC unose se direktno u AllSecure zaštićena polja, nijesu dostupni ArtBoardu i ne prenose se niti čuvaju na ArtBoard serveru.",
  threeDSecure: "AllSecure Payment Gateway uključuje 3D Secure zaštitu za trgovce i kupce. Banka izdavalac kartice može zatražiti dodatnu potvrdu identiteta korisnika tokom plaćanja. Unos kartičnih podataka zaštićen je SSL/TLS enkripcijom, a puni brojevi kartica ne čuvaju se u ArtBoard sistemu.",
  pciDss: "AllSecure Payment Gateway je PCI DSS Level 1 sertifikovan pružalac platnih usluga. PCI Data Security Standard (PCI DSS) definiše mjere bezbjednosti pri obradi, čuvanju i prenosu osjetljivih kartičnih podataka, od njihovog unosa, preko komunikacije sa bankama i kartičnim organizacijama, do čuvanja u zaštićenom sistemu platnog procesora.",
} as const;

export const paymentCardRefund = "U slučaju djelimičnog ili potpunog povraćaja sredstava kupcu koji je prethodno platio karticom, bez obzira na razlog vraćanja, povraćaj se vrši isključivo preko iste Visa, Maestro ili Mastercard kartice koja je korišćena za plaćanje. Hipotekarna banka će, na naš zahtjev, obaviti povraćaj sredstava na račun korisnika te kartice.";

export const paymentConversion = {
  local: "Sva plaćanja će biti obavljena u eurima (€). Ukoliko se plaćanje obavlja platnim karticama inostranih banaka izdavalaca, iznos transakcije će biti konvertovan u lokalnu valutu korisnika kartice, prema kursu kartičnih kuća Visa/Mastercard.",
  english: "Please note that all payments will be effected in Euro (EUR). If the payment is done using foreign issuers payment cards, total amount of transaction will be converted into bank settlement currency, according to the current exchange rate of Visa/Mastercard.",
} as const;
