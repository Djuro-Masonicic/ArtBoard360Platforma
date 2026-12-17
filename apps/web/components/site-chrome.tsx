"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  type MouseEvent as ReactMouseEvent,
  useContext,
  useEffect,
  useState,
} from "react";

import { ArtBoardDirectEntry } from "@/components/artboard-transition-link";
import { ArtBoardSiteHeader } from "@/components/artboard-site-header";
import { SiteFooter } from "@/components/site-footer";
import { usesArtBoardPublicTypography, usesPublicFontRendering } from "@/lib/artboard-public-typography";
import { SiteHeader } from "@/components/site-header";
import { AdminWorkspace } from "@/components/admin-workspace";
import { PaymentComplianceFooter } from "@/components/payment-compliance-footer";
import {
  getSiteSurface,
  shouldOpenArtBoardInNewTab,
  SITE_SURFACE_STORAGE_KEY,
} from "@/lib/site-surface";

type SiteChromeContextValue = {
  isNotFoundPage: boolean;
  setIsNotFoundPage: (isNotFoundPage: boolean) => void;
};

const SiteChromeContext = createContext<SiteChromeContextValue>({
  isNotFoundPage: false,
  setIsNotFoundPage: () => undefined,
});

type SiteChromeProps = {
  children: React.ReactNode;
  session?: {
    kind: "admin" | "artist";
    email: string;
    name: string;
    avatarUrl: string | null;
    primaryHref: string;
    primaryLabel: string;
    publicProfileHref?: string;
  } | null;
};

export function SiteChrome({ children, session = null }: SiteChromeProps) {
  const pathname = usePathname();
  const [isNotFoundPage, setIsNotFoundPage] = useState(false);
  const isNotFoundChrome = isNotFoundPage || getSiteSurface(pathname) === null;
  const isPortfolioBuilder = pathname.startsWith("/portfolio-builder");
  const isArtistDashboard = pathname === "/artist/dashboard" || pathname === "/qr-vizit-karta" || pathname === "/generator";
  const isPortfolioBuilderLanding = pathname === "/portfolio-builder";
  const isOpportunityBoard = pathname === "/oglasi";
  const isArtBoardHome = pathname === "/artboard";
  const isArtStudioHome = pathname === "/";
  const isLegalPage = pathname === "/uslovi-koriscenja";
  const isArtStudioSurface = getSiteSurface(pathname) === "studio";

  useEffect(() => {
    document.documentElement.toggleAttribute("data-artboard-ui", (getSiteSurface(pathname) === "artboard" || pathname === "/kontakt") && !isNotFoundChrome);
    return () => document.documentElement.removeAttribute("data-artboard-ui");
  }, [pathname, isNotFoundChrome]);

  useEffect(() => {
    const surface = getSiteSurface(pathname);

    if (!surface) {
      return;
    }

    try {
      window.sessionStorage.setItem(SITE_SURFACE_STORAGE_KEY, surface);
    } catch {
      // Storage can be unavailable in hardened browser modes.
    }
  }, [pathname]);

  if (pathname.startsWith("/admin") && !isNotFoundChrome) {
    return <SiteChromeContext.Provider value={{ isNotFoundPage, setIsNotFoundPage }}><AdminWorkspace name={session?.name}>{children}<PaymentComplianceFooter /></AdminWorkspace></SiteChromeContext.Provider>;
  }

  const content = isArtistDashboard && !isNotFoundChrome ? <>{children}<PaymentComplianceFooter /></> : isPortfolioBuilder && !isNotFoundChrome ? (
    <div className="min-h-screen bg-[#eef2f7] text-[#20242d]" data-public-font-rendering={isPortfolioBuilderLanding ? "" : undefined}>
      {isPortfolioBuilderLanding ? <ArtBoardSiteHeader session={session} /> : null}
      {children}
      {isPortfolioBuilderLanding ? <SiteFooter /> : <PaymentComplianceFooter />}
    </div>
  ) : (
    <div
      data-public-font-rendering={!isNotFoundChrome && usesPublicFontRendering(pathname) ? "" : undefined}
      className={`site-chrome min-h-screen bg-[var(--background)] text-[var(--foreground)] ${
        isArtStudioSurface && !isNotFoundChrome && !isLegalPage ? "art-studio-page-frame" : ""
      } ${isLegalPage ? "legal-page-frame" : ""} ${isNotFoundChrome ? "site-chrome--not-found" : ""}`}
      onClickCapture={(event) => openArtBoardLinkInNewTab(event, pathname)}
      style={isNotFoundChrome ? { background: "#06070d" } : undefined}
    >
      {isArtBoardHome && !isNotFoundChrome ? <ArtBoardDirectEntry /> : null}
      {!isNotFoundChrome && !isLegalPage && !isArtStudioHome ? <SiteHeader session={session} /> : null}
      <main
        data-ab-public-type={usesArtBoardPublicTypography(pathname) ? "" : undefined}
        className={
          isNotFoundChrome
            ? "site-chrome__main site-chrome__main--not-found"
            : isLegalPage
              ? "site-chrome__main site-chrome__main--legal"
              : isArtStudioHome
                ? "site-chrome__main site-chrome__main--studio-home"
                : isOpportunityBoard
                  ? "w-full bg-[#f7f7f9]"
                : isArtBoardHome
                  ? "mx-auto w-full max-w-[100vw] bg-[#f7f7f9] px-5 pb-0 pt-8 sm:px-8 sm:pb-0 sm:pt-10 lg:px-10 lg:pb-0 lg:pt-12"
                  : "mx-auto w-full max-w-[100vw] px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12 background-[#f7f7f9]"
        }
      >
        {children}
      </main>
      {isNotFoundChrome ? <PaymentComplianceFooter /> : !isArtStudioHome ? <SiteFooter /> : null}
    </div>
  );

  return (
    <SiteChromeContext.Provider value={{ isNotFoundPage, setIsNotFoundPage }}>
      {content}
    </SiteChromeContext.Provider>
  );
}

export function useSiteChrome() {
  return useContext(SiteChromeContext);
}

function openArtBoardLinkInNewTab(event: ReactMouseEvent<HTMLDivElement>, pathname: string) {
  if (!(event.target instanceof Element)) {
    return;
  }

  const anchor = event.target.closest("a[href]");
  const href = anchor?.getAttribute("href");

  if (!(anchor instanceof HTMLAnchorElement) || !href || !shouldOpenArtBoardInNewTab(pathname, href)) {
    return;
  }

  anchor.target = "_blank";
  anchor.rel = Array.from(new Set(`${anchor.rel} noopener noreferrer`.trim().split(/\s+/))).join(" ");
}
