"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import {
  ARTBOARD_TRANSITION_DURATION_MS,
  ARTBOARD_TRANSITION_SESSION_KEY,
  hasSeenArtBoardIntro,
} from "@/components/artboard-transition-link";
import { siteRoutes } from "@/lib/site-routes";

const cardPaths = [
  { x: "-44vw", y: "-34vh", mobileX: "-49vw", mobileY: "-35vh", rotate: "-8deg" },
  { x: "42vw", y: "-32vh", mobileX: "49vw", mobileY: "-30vh", rotate: "6deg" },
  { x: "-39vw", y: "22vh", mobileX: "-48vw", mobileY: "28vh", rotate: "-5deg" },
  { x: "40vw", y: "24vh", mobileX: "49vw", mobileY: "26vh", rotate: "8deg" },
  { x: "-18vw", y: "-42vh", mobileX: "-18vw", mobileY: "-43vh", rotate: "-7deg" },
  { x: "18vw", y: "-40vh", mobileX: "20vw", mobileY: "-42vh", rotate: "5deg" },
  { x: "-50vw", y: "-4vh", mobileX: "-57vw", mobileY: "-2vh", rotate: "-10deg" },
  { x: "50vw", y: "2vh", mobileX: "57vw", mobileY: "3vh", rotate: "9deg" },
  { x: "-22vw", y: "36vh", mobileX: "-24vw", mobileY: "40vh", rotate: "4deg" },
  { x: "24vw", y: "37vh", mobileX: "24vw", mobileY: "39vh", rotate: "-6deg" },
  { x: "-31vw", y: "-24vh", mobileX: "-40vw", mobileY: "-24vh", rotate: "7deg" },
  { x: "33vw", y: "-20vh", mobileX: "40vw", mobileY: "-22vh", rotate: "-4deg" },
  { x: "-43vw", y: "-18vh", mobileX: "-54vw", mobileY: "-16vh", rotate: "5deg" },
  { x: "44vw", y: "-15vh", mobileX: "54vw", mobileY: "-15vh", rotate: "-7deg" },
  { x: "-35vw", y: "38vh", mobileX: "-38vw", mobileY: "38vh", rotate: "-9deg" },
  { x: "37vw", y: "40vh", mobileX: "39vw", mobileY: "40vh", rotate: "6deg" },
  { x: "-6vw", y: "-43vh", mobileX: "-8vw", mobileY: "-45vh", rotate: "-3deg" },
  { x: "7vw", y: "42vh", mobileX: "8vw", mobileY: "44vh", rotate: "4deg" },
] as const;

export type HeroArtworkPreview = {
  id: string;
  imageUrl: string;
};

export function ArtBoardPlatformHero({ artworks }: { artworks: HeroArtworkPreview[] }) {
  const [isReady, setIsReady] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const transitionStartedAt = Number(
      window.sessionStorage.getItem(ARTBOARD_TRANSITION_SESSION_KEY),
    );
    const followedStudioTransition =
      Number.isFinite(transitionStartedAt) &&
      Date.now() - transitionStartedAt < ARTBOARD_TRANSITION_DURATION_MS;
    const revealDelay = followedStudioTransition
      ? 420
      : hasSeenArtBoardIntro()
        ? 0
        : ARTBOARD_TRANSITION_DURATION_MS - 320;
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
          const card = cardPaths[index % cardPaths.length]!;
          const style = {
            "--card-delay": `${index * -(8.4 / cardPaths.length)}s`,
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
          <Link className="artboard-redesign-hero__primary" href={siteRoutes.artistApplication}>
            Prijavi se besplatno
          </Link>
          <Link className="artboard-redesign-hero__secondary" href={siteRoutes.artists}>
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
