"use client";

import { useLayoutEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import { ArtBoardIntroLogo } from "./artboard-intro-logo";
import styles from "./artboard-intro-overlay.module.css";

type IntroGeometry = { style: CSSProperties; canFly: boolean };

export function ArtBoardIntroOverlay() {
  const [geometry, setGeometry] = useState<IntroGeometry | null>(null);

  useLayoutEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.dataset.artboardIntroActive = "true";

    const measure = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const logoWidth = width <= 640 ? Math.min(300, width * 0.8) : Math.min(560, Math.max(330, width * 0.46));
      const logoHeight = 160 * logoWidth / 737.24;
      const target = document.querySelector<HTMLElement>("header .artboard-logo__lockup-image");
      const rect = target?.getBoundingClientRect();
      const canFly = Boolean(rect && rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < height);

      setGeometry({
        canFly,
        style: {
          "--W": `${logoWidth}px`,
          "--H": `${logoHeight}px`,
          "--tx": `${canFly && rect ? rect.left + rect.width / 2 - width / 2 : 0}px`,
          "--ty": `${canFly && rect ? rect.top + rect.height / 2 - height / 2 : 0}px`,
          "--s": canFly && rect ? String(rect.width / logoWidth) : "1",
        } as CSSProperties,
      });
    };

    measure();
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      document.body.style.overflow = previousOverflow;
      delete document.documentElement.dataset.artboardIntroActive;
    };
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`${styles.root} ${geometry && !geometry.canFly ? styles.noFly : ""}`}
      role="status"
      aria-label="Dobro došli na ArtBoard"
      data-artboard-intro=""
      style={geometry?.style}
    >
      <div className={styles.background} />
      {geometry ? <>
        <div className={styles.lockup} aria-hidden="true">
          <div className={styles.shift}><ArtBoardIntroLogo /></div>
        </div>
        <div className={styles.words} aria-hidden="true">
          {["Vidljivost", "Alati", "Prilike"].map((word, index) => (
            <span key={word} style={{ "--i": index } as CSSProperties}>{word}</span>
          ))}
        </div>
      </> : null}
    </div>,
    document.body,
  );
}
