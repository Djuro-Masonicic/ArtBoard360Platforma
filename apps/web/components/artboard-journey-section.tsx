"use client";

import Image from "next/image";
import Link from "@/components/ui-link";
import { FileText, Share2, UserRound } from "lucide-react";
import type { CSSProperties } from "react";
import { useEffect, useRef } from "react";

const steps = [
  {
    number: "01",
    title: "Kreiraj profil",
    description: "Prijavi se besplatno i dodaj biografiju, discipline, radove, kontakte i linkove.",
    icon: UserRound,
    tone: "blue",
    href: "/prijava",
    artwork: "/artboard-how/1-kreiraj-profil.jpg",
    artworkAlt: "ArtBoard prijava umjetnika: unos osnovnih podataka za profil",
  },
  {
    number: "02",
    title: "Pripremi prezentaciju",
    description: "Pretvori podatke sa profila u portfolio, QR vizit kartu i sadržaj za društvene mreže.",
    icon: FileText,
    tone: "red",
    href: "/portfolio-builder",
    artwork: "/artboard-how/2-pripremi-prezentaciju.jpg",
    artworkAlt: "ArtBoard dashboard: upravljanje radovima za profesionalnu prezentaciju",
  },
  {
    number: "03",
    title: "Podijeli i poveži se",
    description: "Povećaj vidljivost kroz ArtBoard pretraživač i koristi materijale za konkurse i saradnje.",
    icon: Share2,
    tone: "yellow",
    href: "/umjetnici",
    artwork: "/artboard-how/3-podijeli-i-povezi-se.jpg",
    artworkAlt: "ArtBoard javni profil umjetnika sa biografijom i izdvojenim radovima",
  },
] as const;

export function ArtBoardJourneySection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (typeof IntersectionObserver === "undefined") {
      section.classList.add("artboard-journey--visible");
      return;
    }

    const pauseObserver = new IntersectionObserver(
      ([entry]) => section.classList.toggle("artboard-journey--paused", !entry?.isIntersecting),
      { rootMargin: "240px 0px" },
    );
    const revealObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        section.classList.add("artboard-journey--visible");
        revealObserver.disconnect();
      },
      { threshold: 0.12 },
    );

    pauseObserver.observe(section);
    revealObserver.observe(section);

    return () => {
      pauseObserver.disconnect();
      revealObserver.disconnect();
    };
  }, []);

  return (
    <section ref={sectionRef} className="artboard-journey" id="kako" aria-labelledby="artboard-journey-title">
      <div className="artboard-journey__inner">
        <p
          className="artboard-journey__eyebrow"
          data-journey-reveal
          style={{ "--journey-delay": "90ms" } as CSSProperties}
        >Kako funkcioniše platforma?</p>
        <h2
          className="artboard-journey__title"
          id="artboard-journey-title"
          data-journey-reveal
          style={{ "--journey-delay": "180ms" } as CSSProperties}
        >
          Tvoj put od prijave do profesionalne prezentacije.
        </h2>

        <div className="artboard-journey__path">
          <span className="artboard-journey__connector artboard-journey__connector--one" aria-hidden="true" />
          <span className="artboard-journey__connector artboard-journey__connector--two" aria-hidden="true" />
          <ol className="artboard-journey__steps">
            {steps.map(({ number, title, description, icon: Icon, tone, href, artwork, artworkAlt }, index) => (
              <li data-journey-reveal key={number} style={{ "--journey-delay": `${300 + index * 120}ms` } as CSSProperties}>
                <Link className={`artboard-journey__step artboard-journey__step--${tone}`} href={href}>
                  <span className="artboard-journey__icon" aria-hidden="true"><Icon size={24} strokeWidth={1.8} /></span>
                  <div className="artboard-journey__copy">
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                  <div className="artboard-journey__artwork">
                    <Image alt={artworkAlt} fill sizes="(max-width: 700px) 100vw, (max-width: 1050px) 33vw, 400px" src={artwork} />
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
