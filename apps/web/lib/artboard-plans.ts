export const artBoardFreeFeatures = [
  "Besplatna prijava i profil",
  "Uređivanje profila jednom mjesečno",
  "1 besplatna Instagram objava (dopuna 4,90\u00a0€)",
  "1 besplatan Portfolio Builder export",
  "1 besplatna QR vizit karta",
  "Prisustvo u pretraživaču umjetnika",
] as const;

export const artBoardPremiumFeatures: readonly { label: string; comingSoon?: boolean }[] = [
  { label: "Neograničeno uređivanje profila i radova" },
  { label: "Automatsko povezivanje profila i portfolija" },
  { label: "10 Instagram objava mjesečno (dopuna 4,90\u00a0€)" },
  { label: "5 Portfolio Builder exporta mjesečno (dopuna 4,90\u00a0€)" },
  { label: "Neograničen export QR vizit kartica" },
  { label: "Pristup ArtBoard Edu sadržajima", comingSoon: true },
  { label: "Mogućnost kreiranja i prodaje Edu sadržaja", comingSoon: true },
];

export const artBoardPremiumDescription = "Pun Premium pristup, a iznos pretplate biraš prema svojim mogućnostima.";
