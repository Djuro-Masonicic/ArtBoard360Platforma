/** Version of the supplied document, independent of the current calendar date. */
export const LEGAL_POLICY = {
  version: "2026-10-10",
  effectiveDateLabel: "10. oktobra 2026.",
  artistConfirmation: "„Imam 18 ili više godina i prihvatam Uslove korišćenja i Politiku privatnosti.”",
} as const;

export const LEGAL_ARTICLES = [
  { id: "uslovi", label: "01 Opšte odredbe", part: "terms" },
  { id: "nalog", label: "02 Nalog i uzrast", part: "terms" },
  { id: "autorstvo", label: "03 Autorska prava", part: "terms" },
  { id: "licenca", label: "04 Promotivna upotreba", part: "terms" },
  { id: "odrasli", label: "05 Sadržaj 18+", part: "terms" },
  { id: "zabranjeno", label: "06 Zabranjen sadržaj", part: "terms" },
  { id: "prijava", label: "07 Prijava povrede", part: "terms" },
  { id: "oglasi", label: "08 Oglasna tabla", part: "terms" },
  { id: "placanje", label: "09 Plaćene usluge", part: "terms" },
  { id: "odgovornost", label: "10 Odgovornost", part: "terms" },
  { id: "gasenje", label: "11 Gašenje naloga", part: "terms" },
  { id: "izmjene", label: "12 Izmjene i pravo", part: "terms" },
  { id: "kupovina", label: "13 Kupovina i isporuka", part: "purchase" },
  { id: "reklamacije", label: "14 Reklamacije i povraćaj", part: "purchase" },
  { id: "sigurnost-placanja", label: "15 Uslovi plaćanja i sigurnost", part: "purchase" },
  { id: "privatnost", label: "16 Lični podaci", part: "privacy" },
  { id: "kolacici", label: "17 Kolačići", part: "privacy" },
] as const;
