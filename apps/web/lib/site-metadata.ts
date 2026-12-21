import type { Metadata } from "next";

export const publicSiteOrigin = new URL(process.env.SITE_BASE_URL || "https://artstudio360.me").origin;

export function brandIcons(brand: "studio" | "artboard"): Metadata["icons"] {
  const studio = brand === "studio";
  const name = studio ? "artstudio360" : "artboard";
  return {
    icon: [
      { url: `/icons/${name}-32.png`, sizes: "32x32", type: "image/png" },
      { url: studio ? "/artstudio-logo/ArtStudio360-Mark-Color.svg" : "/artboard-logo/ArtBoard-Baza-Gradient.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcut: `/icons/${name}-32.png`,
    apple: [{ url: `/icons/${name}-180.png`, sizes: "180x180", type: "image/png" }],
  };
}

export function siteMetadata(brand: "studio" | "artboard"): Metadata {
  const studio = brand === "studio";
  const title = studio ? "Art Studio 360" : "ArtBoard";
  const description = studio
    ? "Kreativni studio za dizajn, umjetničke projekte i digitalne alate."
    : "Otkrij umjetnike, njihove radove i kolekcije na platformi ArtBoard.";
  const url = new URL(studio ? "/" : "/artboard", publicSiteOrigin).href;
  const image = new URL(`/social/${studio ? "artstudio360" : "artboard"}.png`, publicSiteOrigin).href;
  return {
    title, description, metadataBase: new URL(publicSiteOrigin), alternates: { canonical: url }, icons: brandIcons(brand),
    openGraph: { type: "website", title, description, siteName: title, url, locale: "sr_ME",
      images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
