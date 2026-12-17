"use client";

import { ArrowUpRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import Link from "@/components/ui-link";
import styles from "./art-studio-home.module.css";

/** The current Studio homepage header is shared by every Studio page. */
export function ArtStudioSiteHeader() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [hidden, setHidden] = useState(false);

  useLayoutEffect(() => {
    setHidden(false);
    let previous = window.scrollY;
    let directionStart = previous;
    let direction = 0;
    const onScroll = () => {
      const current = window.scrollY;
      const nextDirection = Math.sign(current - previous);
      if (current <= 140) {
        setHidden(false);
        directionStart = current;
        direction = 0;
      } else if (nextDirection !== 0) {
        if (nextDirection !== direction) {
          direction = nextDirection;
          directionStart = previous;
        }
        if (direction > 0 && current - directionStart > 6) setHidden(true);
        if (direction < 0 && directionStart - current > 6) setHidden(false);
      }
      previous = current;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  return <header className={`${styles.header} ${hidden ? styles.headerHidden : ""}`} data-studio-header="" onFocusCapture={() => setHidden(false)}>
    <Link className={styles.brand} href={isHome ? "#top" : "/"} aria-label="Art Studio 360 početna stranica">
      <span className={styles.brandDots} aria-hidden="true"><i/><i/><i/></span><strong>Art Studio 360</strong>
    </Link>
    <nav aria-label="Glavna navigacija" className={styles.headerNav}>
      <Link className={styles.secondaryButton} href={isHome ? "#kontakt" : "/kontakt"} aria-current={pathname === "/kontakt" ? "page" : undefined}>Kontakt</Link>
      <a className={styles.primaryButton} href="/artboard" target="_blank" rel="noreferrer">Istraži ArtBoard <ArrowUpRight aria-hidden="true" size={15}/></a>
    </nav>
  </header>;
}
