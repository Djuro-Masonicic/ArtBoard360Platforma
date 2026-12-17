/**
 * Central route map for the public ArtBoard website.
 *
 * The app still has older English routes like /artists. New public navigation
 * should use the Montenegrin route aliases here, while old routes remain
 * available during the migration.
 */
export const siteRoutes = {
  home: "/",
  about: "/#o-nama",
  artboard: "/artboard",
  artboardContact: "/artboard/kontakt",
  artists: "/umjetnici",
  artistProfileBase: "/umjetnik",
  portfolioBuilder: "/portfolio-builder",
  services: "/usluge",
  opportunities: "/oglasi",
  opportunitySubmit: "/oglasi/objavi",
  pricing: "/paketi",
  contact: "/kontakt",
  application: "/prijava",
  artistApplication: "/prijava-umjetnika",
  registration: "/registracija",
  login: "/artist/login",
  account: "/nalog",
  subscription: "/pretplata",
} as const;
