/** Exact public routes; editors, dashboards, admin and generated documents are excluded. */
export function usesArtBoardPublicTypography(pathname: string) {
  return [
    "/umjetnici", "/artists", "/oglasi", "/oglasi/objavi", "/paketi",
    "/artboard/kontakt", "/uslovi-koriscenja", "/portfolio-builder",
    "/prijava", "/prijava-umjetnika", "/registracija", "/login", "/artist/login",
    "/artist/forgot-password", "/artist/reset-password", "/artist/setup-password",
    "/pretplata", "/pretplata/placanje", "/placanje", "/artist/subscription", "/artist/subscribe",
  ].includes(pathname) || /^\/(umjetnik|artists)\/[^/]+$/.test(pathname)
    || /^\/artboard\/umjetnik\/[^/]+$/.test(pathname)
    || /^\/portfolio-purchase\/[^/]+$/.test(pathname);
}

/** Rendering only: include Studio and both homepages, without changing their type scale. */
export function usesPublicFontRendering(pathname: string) {
  return ["/", "/usluge", "/kontakt", "/artboard"].includes(pathname)
    || usesArtBoardPublicTypography(pathname);
}
