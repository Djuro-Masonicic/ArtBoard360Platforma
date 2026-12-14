"use client";

import Link from "@/components/ui-link";
import type { CSSProperties } from "react";
import { useEffect, useRef } from "react";

import { siteRoutes } from "@/lib/site-routes";
import { ArtBoardVerificationSideOrbits } from "./artboard-verification-side-orbits";

import { artboardDisciplines as disciplines, DisciplineIcon } from "./artboard-discipline-icons";
import disciplineStyles from "./artboard-discipline-chip.module.css";

// A stable shuffled order prevents hydration shifts while keeping the reveal visually random.
const disciplineRevealOrder = [14, 2, 21, 7, 18, 0, 11, 23, 5, 16, 9, 3, 20, 13, 24, 6, 17, 1, 22, 10, 4, 19, 8, 15, 12];

export function ArtBoardDisciplinesSection({ artworks = [] }: { artworks?: { id: string; imageUrl: string }[] }) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (typeof IntersectionObserver === "undefined") {
      section.classList.add("artboard-disciplines--visible");
      return;
    }

    const pauseObserver = new IntersectionObserver(
      ([entry]) => section.classList.toggle("artboard-disciplines--paused", !entry?.isIntersecting),
      { rootMargin: "240px 0px" },
    );
    const revealObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        section.classList.add("artboard-disciplines--visible");
        revealObserver.disconnect();
      },
      { threshold: 0, rootMargin: "120px 0px" },
    );

    pauseObserver.observe(section);
    revealObserver.observe(section);
    return () => {
      pauseObserver.disconnect();
      revealObserver.disconnect();
    };
  }, []);

  return (
    <section ref={sectionRef} className="artboard-disciplines" id="discipline" aria-labelledby="artboard-disciplines-title">
      <div className="artboard-disciplines__decorations" aria-hidden="true">
        <ArtBoardVerificationSideOrbits artworks={artworks} />
      </div>
      <div className="artboard-disciplines__inner">
        <p
          className="artboard-disciplines__eyebrow"
          data-disciplines-reveal
          style={{ "--disciplines-delay": "0ms" } as CSSProperties}
        >Umjetničke discipline</p>
        <h2
          className="artboard-disciplines__title"
          id="artboard-disciplines-title"
          data-disciplines-reveal
          style={{ "--disciplines-delay": "40ms" } as CSSProperties}
        >
          Različiti izrazi. <span>Zajednički prostor za umjetnost.</span>
        </h2>
        <p
          className="artboard-disciplines__intro"
          data-disciplines-reveal
          style={{ "--disciplines-delay": "80ms" } as CSSProperties}
        >
          Bez obzira na medij, tehniku ili fazu karijere, ArtBoard ti pruža prostor da predstaviš svoj rad i postaneš dio zajednice koja raste.
        </p>

        <ul className="artboard-disciplines__list">
          {disciplines.map(({ label, icon, tone }, index) => (
            <li
              className={`${disciplineStyles.chip} artboard-disciplines__item artboard-disciplines__item--${tone}`}
              data-tone={tone}
              data-discipline-item
              key={label}
              style={{ "--discipline-delay": `${100 + (disciplineRevealOrder[index] ?? index) * 12}ms` } as CSSProperties}
            >
              <DisciplineIcon>{icon}</DisciplineIcon>
              <span>{label}</span>
            </li>
          ))}
        </ul>

        <Link
          className="artboard-disciplines__action ab-cta-primary"
          data-disciplines-reveal
          href={siteRoutes.artistApplication}
          style={{ "--disciplines-delay": "160ms" } as CSSProperties}
        ><span>Prijavi se besplatno</span></Link>
      </div>
    </section>
  );
}
