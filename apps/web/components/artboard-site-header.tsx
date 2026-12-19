"use client";

import { Menu, X } from "lucide-react";
import Link from "@/components/ui-link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";

import { ArtBoardLogo } from "@/components/artboard-logo";
import { ArtBoardAccountMenu } from "@/components/artboard-account-menu";
import { siteRoutes } from "@/lib/site-routes";

import styles from "./artboard-site-header.module.css";

const navigationItems = [
  { color: "#2680ff", href: siteRoutes.artists, label: "Umjetnici", tone: "blue" },
  { color: "#ff3860", href: siteRoutes.portfolioBuilder, label: "Portfolio Builder", tone: "red" },
  { color: "#ffc526", href: siteRoutes.opportunities, label: "Oglasi", tone: "yellow" },
  { color: "#2680ff", href: siteRoutes.pricing, label: "Paketi", tone: "blue" },
  { color: "#ff3860", href: `${siteRoutes.artboard}#faq`, label: "FAQ", tone: "red" },
  { color: "#ffc526", href: siteRoutes.artboardContact, label: "Kontakt", tone: "yellow" },
] as const;

type ArtBoardSiteHeaderProps = {
  session?: {
    kind?: "artist" | "admin";
    name: string;
    avatarUrl?: string | null;
    primaryHref: string;
    publicProfileHref?: string;
  } | null;
};

export function ArtBoardSiteHeader({ session = null }: ArtBoardSiteHeaderProps) {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [currentHash, setCurrentHash] = useState("");
  const isDashboard = pathname === "/artist/dashboard";
  const isPortfolioBuilderLanding = pathname === siteRoutes.portfolioBuilder;
  const isOpportunitySubmission = pathname === siteRoutes.opportunitySubmit;
  const isOpportunityBoard = pathname === siteRoutes.opportunities;
  const isOpportunitySurface = isOpportunitySubmission || isOpportunityBoard;
  const opportunityHref = isOpportunitySubmission ? "#forma" : siteRoutes.opportunitySubmit;

  useEffect(() => {
    setIsMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    function updateCurrentHash() {
      setCurrentHash(window.location.hash);
    }

    updateCurrentHash();
    window.addEventListener("hashchange", updateCurrentHash);

    return () => window.removeEventListener("hashchange", updateCurrentHash);
  }, [pathname]);

  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }

    const previousDocumentOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    }

    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.documentElement.style.overflow = previousDocumentOverflow;
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  return (
    <div className={`site-header-root ${styles.frame} ${isOpportunitySurface ? styles.submissionFrame : ""} ${isPortfolioBuilderLanding ? styles.portfolioFrame : ""} ${isMenuOpen ? styles.frameMenuOpen : ""}`}>
      <header className={`${styles.shell} ${isOpportunitySurface ? styles.submissionShell : ""} ${isDashboard ? "xl:!w-[min(94vw,1660px)] xl:!grid-cols-[360px_minmax(0,1fr)_160px]" : ""}`}>
        <Link className={styles.brand} href={siteRoutes.artboard} aria-label="ArtBoard početna stranica">
          <ArtBoardLogo className={styles.logo} tone="dark" />
        </Link>
        {isDashboard && session ? (
          <div className="pointer-events-none absolute left-[150px] hidden min-w-0 border-l border-[#d9dce4] pl-5 xl:block">
            <p className="truncate text-[16px] font-extrabold leading-tight text-[#111318]">Artist Dashboard</p>
            <p className="mt-1 truncate text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#6b7184]">{session.name}</p>
          </div>
        ) : null}

        <nav className={styles.navigation} aria-label="ArtBoard navigacija">
          {navigationItems.map((item) => {
            const isActive = isCurrentRoute(pathname, item.href, currentHash);

            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={`${styles.navigationLink} ${isActive ? styles.active : ""}`}
                data-tone={item.tone}
                href={item.href}
                key={item.label}
                style={{ "--link-color": item.color } as CSSProperties}
              >
                <span className={styles.navigationDot} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={`${styles.actions} ${session ? styles.sessionActions : ""}`}>
          {session ? (
            <ArtBoardAccountMenu session={session} onOpen={() => setIsMenuOpen(false)} closeWhen={isMenuOpen} />
          ) : (
            <>
              <Link className={styles.loginLink} href={siteRoutes.login}>Uloguj se</Link>
              <Link className={`${styles.signupLink} ${isOpportunitySurface ? styles.submitOpportunityLink : ""}`} href={isOpportunitySurface ? opportunityHref : siteRoutes.artistApplication}>
                {isOpportunitySurface ? "Objavi oglas besplatno" : "Prijavi se"}
              </Link>
            </>
          )}
        </div>

        {isPortfolioBuilderLanding && !session ? (
          <Link className={styles.portfolioMobileAction} href={siteRoutes.artistApplication}>
            Prijavi se
          </Link>
        ) : null}

        <button
          aria-controls="artboard-mobile-menu"
          className={styles.menuButton}
          type="button"
          aria-expanded={isMenuOpen}
          aria-label={isMenuOpen ? "Zatvori navigaciju" : "Otvori navigaciju"}
          title={isMenuOpen ? "Zatvori navigaciju" : "Otvori navigaciju"}
          onClick={() => setIsMenuOpen((current) => !current)}
        >
          {isMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </header>

      <div
        className={`${styles.mobileMenu} ${isMenuOpen ? styles.mobileMenuOpen : ""}`}
        aria-hidden={!isMenuOpen}
        id="artboard-mobile-menu"
      >
        <nav className={styles.mobileNavigation} aria-label="ArtBoard mobilna navigacija">
          {navigationItems.map((item) => {
            const isActive = isCurrentRoute(pathname, item.href, currentHash);

            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={`${styles.mobileLink} ${isActive ? styles.mobileActive : ""}`}
                data-tone={item.tone}
                href={item.href}
                key={item.label}
                onClick={() => setIsMenuOpen(false)}
                style={{ "--link-color": item.color } as CSSProperties}
                tabIndex={isMenuOpen ? 0 : -1}
              >
                <span className={styles.navigationDot} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={styles.mobileActions}>
          {session ? (
            <Link
              className={styles.mobileAccountLink}
              href={session.primaryHref}
              onClick={() => setIsMenuOpen(false)}
              tabIndex={isMenuOpen ? 0 : -1}
            >
              {session.name}
            </Link>
          ) : (
            <>
              <Link className={styles.mobileLoginLink} href={siteRoutes.login} onClick={() => setIsMenuOpen(false)} tabIndex={isMenuOpen ? 0 : -1}>Uloguj se</Link>
              <Link className={styles.mobileSignupLink} href={isOpportunitySurface ? opportunityHref : siteRoutes.artistApplication} onClick={() => setIsMenuOpen(false)} tabIndex={isMenuOpen ? 0 : -1}>
                {isOpportunitySurface ? "Objavi oglas besplatno" : "Prijavi se"}
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function isCurrentRoute(pathname: string, href: string, currentHash: string) {
  const [route = "", hash] = href.split("#");

  if (hash) {
    return pathname === route && currentHash === `#${hash}`;
  }

  if (route === siteRoutes.artboard) {
    return false;
  }

  if (
    route === siteRoutes.artists &&
    (pathname.startsWith(siteRoutes.artistProfileBase) || pathname.startsWith("/artboard/umjetnik/") || pathname.startsWith("/artists"))
  ) {
    return true;
  }

  if (
    route === siteRoutes.pricing &&
    (pathname.startsWith(siteRoutes.subscription) || pathname.startsWith("/artist/subscription"))
  ) {
    return true;
  }

  return pathname === route || pathname.startsWith(`${route}/`);
}
