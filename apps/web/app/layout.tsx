import type { Metadata } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";

import { getAdminSessionUser } from "@/lib/admin-session";
import { getArtistSessionUser } from "@/lib/artist-session";
import { SiteChrome } from "@/components/site-chrome";
import { AnalyticsTracker } from "@/components/analytics-tracker";
import { SmoothScrollProvider } from "@/components/smooth-scroll-provider";
import { UiFeedbackProvider } from "@/components/ui-feedback-provider";
import { UiLoadingOverlay } from "@/components/ui-loading-overlay";
import { getArtistBySlug } from "@/services/artists";

import "lenis/dist/lenis.css";
import "./globals.css";
import "./artboard/typography.css";
import "./artboard/ui.css";

const alcyone = localFont({
  display: "swap",
  fallback: ["Arial", "sans-serif"],
  preload: false,
  declarations: [{ prop: "font-family", value: "alcyone" }],
  src: [
    { path: "./fonts/Alcyone-Thin.woff2", style: "normal", weight: "100" },
    { path: "./fonts/Alcyone-ExtraLight.woff2", style: "normal", weight: "200" },
    { path: "./fonts/Alcyone-Light.woff2", style: "normal", weight: "300" },
    { path: "./fonts/Alcyone-Regular.woff2", style: "normal", weight: "400" },
    { path: "./fonts/Alcyone-SemiBold.woff2", style: "normal", weight: "600" },
    { path: "./fonts/Alcyone-Black.woff2", style: "normal", weight: "900" },
    { path: "./fonts/Alcyone-ThinItalic.woff2", style: "italic", weight: "100" },
    { path: "./fonts/Alcyone-ExtraLightItalic.woff2", style: "italic", weight: "200" },
    { path: "./fonts/Alcyone-LightItalic.woff2", style: "italic", weight: "300" },
    { path: "./fonts/Alcyone-RegularItalic.woff2", style: "italic", weight: "400" },
    { path: "./fonts/Alcyone-MediumItalic.woff2", style: "italic", weight: "500" },
    { path: "./fonts/Alcyone-SemiBoldItalic.woff2", style: "italic", weight: "600" },
    { path: "./fonts/Alcyone-BoldItalic.woff2", style: "italic", weight: "700" },
    { path: "./fonts/Alcyone-BlackItalic.woff2", style: "italic", weight: "900" },
  ],
  variable: "--font-alcyone",
});

// Complement the same family with priority faces, without preloading all 16 files.
const alcyonePriority = localFont({
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "alcyone" }],
  src: [
    { path: "./fonts/Alcyone-Medium.woff2", style: "normal", weight: "500" },
    { path: "./fonts/Alcyone-Bold.woff2", style: "normal", weight: "700" },
  ],
  variable: "--font-alcyone-priority",
});

export const metadata: Metadata = {
  title: "ArtBoard Platforma",
  description: "Minimal scaffold for the ArtBoard artist platform.",
  icons: {
    icon: "https://pub-a9581a241dac41e7afe35c382ed6f17e.r2.dev/legacy-webflow/site/681b5dac4415aa941af374fe/681b5f1cb811f54718bd2d75_360%20Logo%20Symbols%20Only%2032.png",
    shortcut:
      "https://pub-a9581a241dac41e7afe35c382ed6f17e.r2.dev/legacy-webflow/site/681b5dac4415aa941af374fe/681b5f1cb811f54718bd2d75_360%20Logo%20Symbols%20Only%2032.png",
    apple:
      "https://pub-a9581a241dac41e7afe35c382ed6f17e.r2.dev/legacy-webflow/site/681b5dac4415aa941af374fe/681b5f1cb811f54718bd2d75_360%20Logo%20Symbols%20Only%2032.png",
  },
};

/** Stream the shell and loader before remote session/profile requests finish. */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sr">
      <body className={`${alcyone.className} ${alcyone.variable} ${alcyonePriority.variable}`}>
        <UiFeedbackProvider>
          <SmoothScrollProvider>
            <Suspense fallback={<UiLoadingOverlay active label="Pripremamo stranicu" detail="Učitavamo sadržaj i tvoj nalog." />}>
              <SessionSiteChrome>{children}</SessionSiteChrome>
            </Suspense>
          </SmoothScrollProvider>
        </UiFeedbackProvider>
      </body>
    </html>
  );
}

async function SessionSiteChrome({ children }: Readonly<{ children: React.ReactNode }>) {
  const [adminSession, artistSession] = await Promise.all([
    getAdminSessionUser(),
    getArtistSessionUser(),
  ]);

  let artistProfileImageUrl: string | null = null;

  if (artistSession) {
    try {
      const artist = await getArtistBySlug(artistSession.user.artistSlug);
      artistProfileImageUrl = artist.profileImageUrl ?? artist.profileThumbnailUrl ?? null;
    } catch {
      artistProfileImageUrl = null;
    }
  }

  const headerSession = adminSession
    ? {
        kind: "admin" as const,
        email: adminSession.user.email,
        name: adminSession.user.name,
        avatarUrl: null,
        primaryHref: "/admin",
        primaryLabel: "Admin panel",
      }
    : artistSession
      ? {
          kind: "artist" as const,
          email: artistSession.user.email,
          name: artistSession.user.artistName,
          avatarUrl: artistProfileImageUrl,
          primaryHref: "/artist/dashboard",
          primaryLabel: "Moj nalog",
          publicProfileHref: `/artists/${artistSession.user.artistSlug}`,
        }
      : null;

  return <SiteChrome session={headerSession}><Suspense fallback={null}><AnalyticsTracker enabled={process.env.ANALYTICS_VISITORS_ENABLED==='true'} excluded={!!adminSession}/></Suspense>{children}</SiteChrome>;
}
