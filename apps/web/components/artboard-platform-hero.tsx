"use client";

import Link from "@/components/ui-link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import {
  ARTBOARD_TRANSITION_DURATION_MS,
  ARTBOARD_TRANSITION_SESSION_KEY,
  hasSeenArtBoardIntro,
  getArtBoardIntroDurationMs,
} from "@/components/artboard-transition-link";
import { siteRoutes } from "@/lib/site-routes";
import { ARTBOARD_HERO_MOBILE_ARTWORK_COUNT, artBoardHeroCardPaths } from "@/lib/artboard-hero";

export type HeroArtworkPreview = {
  id: string;
  imageUrl: string;
};

export function ArtBoardPlatformHero({ artworks }: { artworks: HeroArtworkPreview[] }) {
  const [isReady, setIsReady] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let transitionStartedAt = 0;
    try {
      transitionStartedAt = Number(window.sessionStorage.getItem(ARTBOARD_TRANSITION_SESSION_KEY));
    } catch {
      // Private browsing can disable session storage.
    }
    const followedStudioTransition =
      Number.isFinite(transitionStartedAt) &&
      Date.now() - transitionStartedAt < ARTBOARD_TRANSITION_DURATION_MS;
    const revealDelay = followedStudioTransition
      ? 420
      : hasSeenArtBoardIntro()
        ? 0
        : getArtBoardIntroDurationMs() - 320;
    const timeoutId = window.setTimeout(() => setIsReady(true), revealDelay);

    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        section.classList.toggle("artboard-redesign-hero--paused", !entry?.isIntersecting);
      },
      { rootMargin: "240px 0px" },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="hero"
      className={`artboard-redesign-hero ${isReady ? "artboard-redesign-hero--ready" : ""}`}
    >
      <div className="artboard-redesign-hero__ambient" aria-hidden="true" />

      <div className="artboard-redesign-hero__cards" aria-hidden="true">
        {artworks.map((artwork, index) => {
          const card = artBoardHeroCardPaths[index % artBoardHeroCardPaths.length]!;
          const style = {
            "--card-delay": `${index * -(8.4 / artworks.length)}s`,
            "--card-mobile-delay": `${index * -(8.4 / Math.min(artworks.length, ARTBOARD_HERO_MOBILE_ARTWORK_COUNT))}s`,
            "--path-x": card.x,
            "--path-y": card.y,
            "--path-mobile-x": card.mobileX,
            "--path-mobile-y": card.mobileY,
            "--path-rotate": card.rotate,
          } as CSSProperties;

          return (
          <article
            className="artboard-redesign-hero__card"
            key={artwork.id}
            style={style}
          >
            <img alt="" decoding="async" loading={index < 4 ? "eager" : "lazy"} src={artwork.imageUrl} />
          </article>
          );
        })}
      </div>

      <div className="artboard-redesign-hero__content">
        <p className="artboard-redesign-hero__eyebrow">
          <span aria-hidden="true" />
          Created by Art Studio 360
        </p>

        <h1>
          <span className="artboard-redesign-hero__wordmark" data-text="ArtBoard.">ArtBoard.</span>
          <strong>
            Digitalna platforma za{" "}
            <br />
            vizuelne umjetnike.
          </strong>
        </h1>

        <p className="artboard-redesign-hero__description">
          Kreiraj profesionalni profil, predstavi svoje radove, generiši portfolio i koristi
          praktične alate za promociju, učenje i razvoj umjetničke karijere.
        </p>

        <div className="artboard-redesign-hero__actions">
          <Link className="artboard-redesign-hero__primary ab-cta-primary" href={siteRoutes.artistApplication}>
            Prijavi se besplatno
          </Link>
          <Link className="artboard-redesign-hero__secondary ab-cta-secondary" href={siteRoutes.artists}>
            Istraži umjetnike
          </Link>
        </div>

        <p className="artboard-redesign-hero__tagline">
          Predstavi svoj rad. Kreiraj portfolio. Pronađi nove prilike.
        </p>
      </div>
    </section>
  );
}
