"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  GraduationCap,
  Layers3,
  Palette,
  PenTool,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type { Artist } from "@/types/api";
import type { ArtBoardStats } from "@/services/stats";

import { ArtBoardArtistRail, type CommunityArtist } from "./artboard-community-section";
import { toCommunityArtists } from "@/lib/community-artists";
import { artStudioProjects as projects } from "@/lib/artstudio-projects";
import { artStudioTestimonials as testimonials } from "@/lib/artstudio-testimonials";
import styles from "./art-studio-home.module.css";
import { FooterPaymentInfo } from "./footer-payment-info";

const asset = (id: string, extension = "jpg") => `/artstudio-home/${id}.${extension}`;

const heroImages = [
  "hero-kartica-02-foto-039",
  "hero-kartica-04-foto-018",
  "hero-kartica-05-foto-030",
  "hero-kartica-07-foto-015",
  "hero-kartica-10-foto-035",
  "hero-kartica-12-foto-009",
  "hero-kartica-13-foto-082",
  "hero-kartica-15-foto-008",
].map((id) => asset(`hero/${id}`, "webp"));

type HeroRailCard =
  | { imageIndex: number }
  | { poster: "posterCircleYellow" | "posterDome" | "posterSquareBlue" | "posterRing" | "posterQuarter" | "posterPills" | "posterCircleRed" | "posterSquareYellow" };

const heroRailCards: Record<"left" | "right", HeroRailCard[][]> = {
  left: [
    [{ poster: "posterCircleYellow" }, { imageIndex: 0 }, { poster: "posterDome" }, { imageIndex: 1 }],
    [{ imageIndex: 2 }, { poster: "posterSquareBlue" }, { imageIndex: 3 }, { poster: "posterRing" }],
  ],
  right: [
    [{ poster: "posterQuarter" }, { imageIndex: 0 }, { poster: "posterPills" }, { imageIndex: 1 }],
    [{ imageIndex: 2 }, { poster: "posterCircleRed" }, { imageIndex: 3 }, { poster: "posterSquareYellow" }],
  ],
};

const serviceAreas = [
  {
    accent: "blue",
    description:
      "Kreiramo dizajnerska rješenja, pružamo usluge digitalnog marketinga i stvaramo multimedijalni sadržaj za kompanije i pojedince.",
    href: "#kontakt",
    icon: Palette,
    image: asset("5a0e3f10-0401-4c1e-9a11-a5360a5e0401"),
    imageAlt: "Usluge - fotoaparat i pregled radova na laptopu",
    label: "Javi nam se",
    title: "Usluge",
  },
  {
    accent: "red",
    description:
      "Razvijamo ArtBoard platformu i umjetničke projekte koji povezuju umjetnike sa publikom, znanjem i novim profesionalnim prilikama.",
    href: "/artboard",
    icon: Layers3,
    image: asset("5a0e3f10-0402-4c1e-9a11-a5360a5e0402"),
    imageAlt: "Projekti - umjetnica nanosi boju valjkom na grafiku",
    label: "Istraži ArtBoard",
    title: "Projekti",
  },
  {
    accent: "yellow",
    description:
      "Gradimo praktične alate koji olakšavaju promociju rada, kako bi umjetnici manje vremena trošili na prezentaciju, a više na stvaranje.",
    href: "/portfolio-builder",
    icon: PenTool,
    image: asset("5a0e3f10-0403-4c1e-9a11-a5360a5e0403"),
    imageAlt: "Digitalni alati - rad na laptopu sa galerijom radova",
    label: "Isprobaj alate",
    title: "Digitalni alati",
  },
] as const;

const platformFeatures = [
  {
    accent: "blue",
    ariaLabel: "Umjetničke kartice u pretraživaču",
    description: "Umjetnički profil, portfolio i prostor za predstavljanje umjetničkog rada.",
    href: "https://art-board.me/prijava",
    images: ["placeholders/predstavi-1__predstavi-1", "placeholders/predstavi-2__predstavi-2", "placeholders/predstavi-3__predstavi-3"],
    label: "Prijavi se besplatno",
    title: "Predstavi svoj rad",
  },
  {
    accent: "red",
    ariaLabel: "Portfolio i promotivni materijali",
    description: "Digitalni alati za prezentaciju, promociju i razvoj karijere.",
    href: "https://art-board.me/portfolio-builder",
    images: ["placeholders/alati-1__ig-04-gallery-v2-kolekcija", "placeholders/alati-2__pb-kartice-naslovna-g", "placeholders/alati-3__ig-01-artist-card-v1-svijetla"],
    label: "Isprobaj Portfolio Builder",
    title: "Koristi praktične alate",
  },
  {
    accent: "yellow",
    ariaLabel: "Oglasna tabla",
    description: "Konkursi, poslovi, saradnje i druge prilike za karijerni razvoj i zaradu.",
    href: "https://art-board.me/oglasi",
    images: ["placeholders/prilike-1__prilike-1-kratko", "placeholders/prilike-2__prilike-2-kratko", "placeholders/prilike-3__prilike-3-kratko"],
    label: "Pogledaj oglase",
    title: "Pronađi nove prilike",
  },
] as const;

const toolGroups = [
  {
    accent: "blue",
    color: "#2556e8",
    title: "Profil",
    tools: [
      { description: "Predstavi svoju biografiju, iskustvo, radove, izložbe i kontakt informacije.", href: "https://art-board.me/prijava", icon: "user", preview: { images: ["placeholders/profil-besplatan__ekran-profil-1"], type: "single" }, title: "Besplatan umjetnički profil" },
      { description: "Dodaj nove radove i ažuriraj podatke bez ponovnog slanja cijele prijave.", href: "https://art-board.me/login", icon: "sliders", preview: { images: ["placeholders/profil-upravljanje__ekran-dashboard-1"], type: "single" }, title: "Upravljanje profilom" },
      { description: "Postani dio kataloga kroz koji publika, kustosi, institucije i poslodavci mogu pronaći tvoj rad.", href: "https://art-board.me/umjetnici", icon: "search", preview: { images: ["placeholders/profil-pretrazivac__ekran-pretrazivac-1"], type: "single" }, title: "Pretraživač umjetnika" },
    ],
  },
  {
    accent: "red",
    color: "#e63743",
    title: "Alati",
    tools: [
      { description: "Kreiraj vizuale za društvene mreže i promociju koristeći svoje podatke i radove.", href: "https://art-board.me/nalog/alati/promo", icon: "instagram", preview: { images: ["placeholders/generator-a__ig-01-artist-card-v1-svijetla", "placeholders/generator-b__ig-04-gallery-v2-kolekcija", "placeholders/generator-c__ig-04-gallery-v1-svijetla"], type: "vertical" }, title: "Generator promotivnih materijala" },
      { description: "Pretvori podatke i radove sa svog profila u profesionalno dizajniran portfolio i CV.", href: "https://art-board.me/portfolio-builder", icon: "document", preview: { images: ["placeholders/portfolio-a__pb-kartice-naslovna-d", "placeholders/portfolio-b__pb-editorijal-profil", "placeholders/portfolio-c__pb-editorijal-izdvojeni"], type: "vertical" }, title: "Portfolio Builder" },
      { description: "Podijeli profil, portfolio i kontakt putem personalizovane kartice sa QR kodom.", href: "https://art-board.me/nalog/alati/vizit-karta", icon: "card", preview: { images: ["placeholders/qr-a__qr-basic-svijetla-prednja", "placeholders/qr-b__qr-basic-svijetla-zadnja"], type: "horizontal" }, title: "QR vizit karta" },
    ],
  },
  {
    accent: "yellow",
    color: "#ffc531",
    title: "Prilike",
    tools: [
      { description: "Pronađi pozive, poslove, konkurse, rezidencije i druge profesionalne prilike.", href: "https://art-board.me/oglasi", icon: "briefcase", preview: { images: ["placeholders/prilike-oglasna__ekran-oglasi-1"], type: "single" }, title: "Oglasna tabla" },
      { badge: "uskoro", description: "Uči kroz praktične kurseve na svom jeziku ili kreiraj svoje, podijeli znanje i zaradi.", href: null, icon: "education", preview: null, title: "ArtBoard Edu" },
      { description: "Besplatna opcija je uvijek tu, a Premium mogućnosti dobijaš uz iznos koji sam biraš.", href: "https://art-board.me/paketi", icon: "star", preview: { images: ["placeholders/prilike-clanstvo__ekran-paketi-1"], type: "single" }, title: "Fleksibilno članstvo" },
    ],
  },
] as const;

export function ArtStudioHome({ artists, stats }: { artists: Artist[]; stats: ArtBoardStats }) {
  const showcaseArtists = useMemo(() => toCommunityArtists(artists), [artists]);
  const projectRailRef = useRef<HTMLDivElement>(null);

  return (
    <div className={styles.page}>
      <CosmosCanvas />
      <StudioHeader />

      <main className={styles.content}>
        <Hero />
        <WorkAreas />
        <Mission />

        <div className={styles.lightFrame}>
          <ArtBoardIntro />
          <Tools />
          <Community artists={showcaseArtists} />
          <Stats stats={stats} />
        </div>

        <Team />
        <Quote />
        <Projects railRef={projectRailRef} />
        <Testimonials />
        <Contact />
      </main>

      <StudioFooter />
    </div>
  );
}

function StudioHeader() {
  const [hidden, setHidden] = useState(false);

  useLayoutEffect(() => {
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
  }, []);

  return (
    <header className={`${styles.header} ${hidden ? styles.headerHidden : ""}`}>
      <a className={styles.brand} href="#top">
        <BrandDots />
        <strong>Art Studio 360</strong>
      </a>
      <nav aria-label="Glavna navigacija" className={styles.headerNav}>
        <a className={styles.secondaryButton} href="#kontakt">Kontakt</a>
        <a className={styles.primaryButton} href="/artboard" target="_blank" rel="noreferrer">
          Istraži ArtBoard <ArrowUpRight aria-hidden="true" size={15} />
        </a>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className={styles.hero} id="top">
      <HeroRail images={heroImages.slice(0, 4)} side="left" />
      <div className={styles.heroCopy}>
        <p className={styles.eyebrow}>Upoznaj Art Studio 360</p>
        <h1><span>Kreativni studio</span> za dizajn, umjetničke projekte i digitalne alate.</h1>
        <p>
          Kreiramo dizajnerska rješenja za kompanije i pojedince, razvijamo ArtBoard kao naš glavni
          umjetnički projekat i gradimo digitalne alate za umjetnike i kreativce.
        </p>
        <div className={styles.actions}>
          <a className={styles.redButton} href="/artboard" target="_blank" rel="noreferrer">Istraži ArtBoard <ArrowUpRight size={15} /></a>
          <a className={styles.darkOutlineButton} href="#kontakt">Javi nam se</a>
        </div>
      </div>
      <HeroRail images={heroImages.slice(4)} side="right" />
    </section>
  );
}

function HeroRail({ images, side }: { images: string[]; side: "left" | "right" }) {
  return (
    <div aria-hidden="true" className={`${styles.heroRail} ${styles[side]}`}>
      {heroRailCards[side].map((cards, laneIndex) => (
        <div className={`${styles.heroLane} ${laneIndex === 1 ? styles.reverse : ""}`} key={laneIndex}>
          {cards.map((card, cardIndex) => {
            const animationDelay = -(cardIndex * 11 + laneIndex * 5.5);

            if ("imageIndex" in card) {
              return (
                <span className={styles.heroCard} key={`${laneIndex}-${cardIndex}`} style={{ animationDelay: `${animationDelay}s` }}>
                  <img alt="" src={images[card.imageIndex]!} width={600} height={800} decoding="async" draggable={false} />
                </span>
              );
            }

            return (
              <span
                className={`${styles.heroCard} ${styles.poster} ${styles[card.poster]}`}
                key={`${laneIndex}-${cardIndex}`}
                style={{ animationDelay: `${animationDelay}s` }}
              >
                <i />
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function WorkAreas() {
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const grid = gridRef.current;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!grid || reduceMotion || !("IntersectionObserver" in window)) {
      if (grid) grid.dataset.intro = "done";
      return;
    }

    let animationStarted = false;
    let introReady = false;
    let doneTimer: ReturnType<typeof setTimeout> | undefined;
    let measureFrame = 0;

    const measureIcons = () => {
      if (animationStarted) return;

      const icons = Array.from(grid.querySelectorAll<HTMLElement>("[data-service-icon]"));
      if (icons.length !== 3) {
        grid.dataset.intro = "done";
        introReady = false;
        return;
      }

      const iconRects = icons.map((icon) => icon.getBoundingClientRect());
      const shareOneRow = Math.abs(iconRects[0]!.top - iconRects[2]!.top) <= 4;

      if (!shareOneRow) {
        grid.dataset.intro = "done";
        introReady = false;
        return;
      }

      const gridRect = grid.getBoundingClientRect();
      const gridCenter = gridRect.left + gridRect.width / 2;

      icons.forEach((icon, index) => {
        const iconRect = iconRects[index]!;
        const iconCenter = iconRect.left + iconRect.width / 2;
        icon.style.setProperty("--service-icon-x", `${gridCenter + (index - 1) * 30 - iconCenter}px`);
      });

      grid.dataset.intro = "pre";
      introReady = true;
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(measureFrame);
      measureFrame = requestAnimationFrame(measureIcons);
    };

    measureIcons();

    const introObserver = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || !introReady) return;

        animationStarted = true;
        introObserver.disconnect();
        resizeObserver.disconnect();
        grid.dataset.intro = "go";
        doneTimer = setTimeout(() => {
          grid.dataset.intro = "done";
        }, 2400);
      },
      { threshold: 0.35 },
    );

    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(grid);
    introObserver.observe(grid);
    document.fonts.ready.then(scheduleMeasure);

    return () => {
      cancelAnimationFrame(measureFrame);
      introObserver.disconnect();
      resizeObserver.disconnect();
      if (doneTimer) clearTimeout(doneTimer);
    };
  }, []);

  return (
    <section className={styles.darkSection}>
      <div className={styles.sectionInner}>
        <header className={styles.areaHeading} data-reveal="">
          <h2 className={styles.centerTitle}>Tri oblasti, jedan studio<span>.</span></h2>
        </header>
        <div className={styles.areaGrid} data-intro="done" ref={gridRef}>
          {serviceAreas.map((area) => {
            const Icon = area.icon;
            return (
              <article className={`${styles.areaCard} ${styles.reveal}`} data-accent={area.accent} data-reveal="" key={area.title}>
                <div className={styles.areaMedia} data-service-media="">
                  <img alt={area.imageAlt} loading="lazy" src={area.image} />
                </div>
                <span className={styles.roundIcon} data-service-icon="">
                  <Icon aria-hidden="true" size={24} strokeWidth={2} />
                </span>
                <div className={styles.areaBody} data-service-body="">
                  <div className={styles.areaTitle}><h3>{area.title}</h3></div>
                  <p>{area.description}</p>
                  <a href={area.href} target={area.href.startsWith("/") ? "_blank" : undefined}>{area.label} <ArrowRight aria-hidden="true" size={15} strokeWidth={2.6} /></a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const missionOrbits = [
  {
    radius: "clamp(494px, 57.2vmin, 702px)", duration: "96s", direction: "normal",
    items: [
      { angle: 180, size: "clamp(78px, 9.6vmin, 118px)", image: "5a0e3f10-0505-4c1e-9a11-a5360a5e0505" },
      { angle: 0, size: "22px", color: "#2556e8" },
      { angle: 72, size: "clamp(83px, 10.4vmin, 125px)", image: "5a0e3f10-0500-4c1e-9a11-a5360a5e0500" },
      { angle: 144, size: "14px", color: "#ffc531" },
      { angle: 216, size: "30px", color: "#d92632" },
      { angle: 288, size: "clamp(75px, 9.1vmin, 112px)", image: "5a0e3f10-0503-4c1e-9a11-a5360a5e0503" },
    ],
  },
  {
    radius: "clamp(676px, 78vmin, 962px)", duration: "132s", direction: "reverse",
    items: [
      { angle: 132, size: "clamp(86px, 10.6vmin, 130px)", image: "5a0e3f10-0506-4c1e-9a11-a5360a5e0506" },
      { angle: 24, size: "clamp(94px, 11.7vmin, 143px)", image: "5a0e3f10-0502-4c1e-9a11-a5360a5e0502" },
      { angle: 96, size: "26px", color: "#ffc531" },
      { angle: 168, size: "18px", color: "#2556e8" },
      { angle: 228, size: "clamp(83px, 10.4vmin, 127px)", image: "28714a35-0345-46be-a33c-bca9ec5a4063" },
      { angle: 300, size: "34px", color: "#d92632" },
    ],
  },
  {
    radius: "clamp(858px, 98.8vmin, 1209px)", duration: "170s", direction: "normal",
    items: [
      { angle: 186, size: "clamp(84px, 10.4vmin, 128px)", image: "5a0e3f10-0507-4c1e-9a11-a5360a5e0507" },
      { angle: 12, size: "30px", color: "#2556e8" },
      { angle: 84, size: "clamp(99px, 12.3vmin, 151px)", image: "5a0e3f10-0504-4c1e-9a11-a5360a5e0504" },
      { angle: 156, size: "20px", color: "#ffc531" },
      { angle: 204, size: "16px", color: "#d92632" },
      { angle: 264, size: "clamp(88px, 11.1vmin, 135px)", image: "5a0e3f10-0501-4c1e-9a11-a5360a5e0501" },
      { angle: 324, size: "26px", color: "#ffc531" },
    ],
  },
] as const;

function Mission() {
  return (
    <section className={styles.mission} id="misija">
      <div className={styles.orbitField} aria-hidden="true">
        {missionOrbits.map((orbit, orbitIndex) => (
          <div
            className={styles.orbit}
            key={orbit.radius}
            style={{
              "--orbit-radius": orbit.radius,
              "--orbit-duration": orbit.duration,
              "--orbit-direction": orbit.direction,
            } as React.CSSProperties}
          >
            {orbit.items.map((item) => (
              <div
                className={styles.orbitAnchor}
                key={`${orbitIndex}-${item.angle}`}
                style={{ "--orbit-angle": `${item.angle}deg` } as React.CSSProperties}
              >
                <div className={styles.orbitUpright}>
                  <div className={styles.orbitCounter}>
                    <span
                      className={"image" in item ? styles.orbitImage : styles.orbitDot}
                      style={{
                        "--orbit-item-size": item.size,
                        "--orbit-item-color": "color" in item ? item.color : undefined,
                      } as React.CSSProperties}
                    >
                      {"image" in item ? <img alt="" loading="lazy" src={asset(item.image)} /> : null}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className={styles.missionCopy}>
        <p className={`${styles.eyebrow} ${styles.reveal}`} data-reveal="">Naša misija</p>
        <h2 className={styles.reveal} data-reveal="">
          Gradimo svijet u kojem umjetnost, <span className={styles.missionNoWrap}>zajednica i inovacije</span>{" "}
          <span className={styles.missionAccent}>rastu zajedno</span>.
        </h2>
        <p className={styles.reveal} data-reveal="">
          Kroz umjetnost i tehnologiju razvijamo projekte, platforme i alate koji stvaraju infrastrukturu za povezivanje,
          vidljivost i dugoročni razvoj kreativne zajednice.
        </p>
        <ul className={styles.reveal} data-reveal=""><li>Umjetnost</li><li>Zajednica</li><li>Inovacije</li></ul>
      </div>
    </section>
  );
}

function PlatformFeatureIcon({ accent }: { accent: (typeof platformFeatures)[number]["accent"] }) {
  const common = {
    "aria-hidden": true,
    fill: "none",
    height: 21,
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
    width: 21,
  };

  if (accent === "blue") {
    return <svg {...common}><circle cx="12" cy="8.2" r="3.4" /><path d="M4.8 20c1.1-3.6 3.9-5.4 7.2-5.4S18.1 16.4 19.2 20" /></svg>;
  }

  if (accent === "red") {
    return <svg {...common}><path d="M4 20.2c2.6.6 4.6-.6 5.4-2.6" /><path d="M8.4 15.4l8.8-9.6a2 2 0 013 2.7l-9.2 8.8z" /><path d="M6.2 17.2a2.6 2.6 0 013 3" /></svg>;
  }

  return <svg {...common}><rect x="3.4" y="7.4" width="17.2" height="12.4" rx="2.4" /><path d="M9 7.4V6a2 2 0 012-2h2a2 2 0 012 2v1.4" /><line x1="3.4" y1="12.6" x2="20.6" y2="12.6" /></svg>;
}

function ArtBoardIntro() {
  return (
    <section className={styles.artboardIntro} id="artboard">
      <div className={styles.artboardContainer}>
        <div className={styles.artboardHero}>
          <div className={`${styles.artboardHeroCopy} ${styles.reveal}`} data-reveal="">
          <p className={styles.lightEyebrow}>Created by Art Studio 360</p>
          <h2><span className={styles.artboardGradient}>ArtBoard.</span> Tvoj prostor <span className={styles.keepTogether}>za umjetnost.</span></h2>
          <p>Kreiraj profesionalni profil, predstavi svoje radove, generiši portfolio i koristi praktične alate za promociju, učenje i razvoj umjetničke karijere.</p>
          <div className={styles.artboardActions}>
            <a className={styles.artboardPrimary} href="https://art-board.me" target="_blank" rel="noopener">Istraži ArtBoard ↗</a>
            <a className={styles.artboardSecondary} href="https://art-board.me/prijava" target="_blank" rel="noopener">Prijavi se besplatno ↗</a>
          </div>
        </div>
          <div className={`${styles.logoStage} ${styles.reveal}`} data-reveal="">
            <div><img alt="ArtBoard logo mark" src="/artboard-logo/ArtBoard-Gradient.svg" /></div>
          </div>
        </div>
        <div className={styles.platformGrid}>
          {platformFeatures.map((feature) => (
            <article className={`${styles.platformFeature} ${styles.reveal}`} data-accent={feature.accent} data-reveal="" key={feature.title}>
              <div className={styles.cardFan} role="img" aria-label={feature.ariaLabel}>
                {feature.images.map((image, index) => (
                  <img alt="" className={styles[`fan${index + 1}` as keyof typeof styles]} key={image} loading="lazy" src={asset(image)} />
                ))}
              </div>
              <div className={styles.featureBody}>
                <div className={styles.featureTitle}><span><PlatformFeatureIcon accent={feature.accent} /></span><h3>{feature.title}</h3></div>
                <p>{feature.description}</p>
                <a className={styles.featureLink} href={feature.href} target="_blank" rel="noopener">{feature.label} ↗</a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ToolItemIcon({ name }: { name: string }) {
  const common = {
    "aria-hidden": true,
    fill: "none",
    height: 24,
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
    width: 24,
  };

  switch (name) {
    case "user":
      return <svg {...common}><circle cx="12" cy="8.2" r="3.4" /><path d="M4.8 20c1.1-3.6 3.9-5.4 7.2-5.4S18.1 16.4 19.2 20" /></svg>;
    case "sliders":
      return <svg {...common}><path d="M4 6.6h9.4" /><path d="M17.8 6.6H20" /><path d="M4 12h2.6" /><path d="M11 12h9" /><path d="M4 17.4h9.4" /><path d="M17.8 17.4H20" /><circle cx="15.6" cy="6.6" r="2.2" /><circle cx="8.8" cy="12" r="2.2" /><circle cx="15.6" cy="17.4" r="2.2" /></svg>;
    case "search":
      return <svg {...common}><circle cx="10.6" cy="10.6" r="6.2" /><line x1="15.3" y1="15.3" x2="20.5" y2="20.5" /></svg>;
    case "instagram":
      return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r=".6" fill="currentColor" /></svg>;
    case "document":
      return <svg {...common}><path d="M6 3.4h7.6L18.6 8.4V20.6H6z" /><path d="M13.4 3.4v5.2h5.2" /><line x1="9" y1="13" x2="15.4" y2="13" /><line x1="9" y1="16.6" x2="13.6" y2="16.6" /></svg>;
    case "card":
      return <svg {...common}><rect x="2.8" y="5.4" width="18.4" height="13.2" rx="2.6" /><circle cx="8.4" cy="10.6" r="2.1" /><path d="M5.4 15.8c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2" /><line x1="14.2" y1="10" x2="18" y2="10" /><line x1="14.2" y1="13.4" x2="16.6" y2="13.4" /></svg>;
    case "briefcase":
      return <svg {...common}><rect x="2.8" y="7" width="18.4" height="13" rx="2.2" /><path d="M8.8 7V5.6a2 2 0 012-2h2.4a2 2 0 012 2V7" /><path d="M2.8 12.6c3 1.4 6 2.1 9.2 2.1s6.2-.7 9.2-2.1" /></svg>;
    case "education":
      return <svg {...common}><path d="M12 4.2L21 8.2l-9 4-9-4 9-4z" /><path d="M6.6 10.6v4.8c0 1.7 2.4 3 5.4 3s5.4-1.3 5.4-3v-4.8" /><line x1="21" y1="8.2" x2="21" y2="14" /></svg>;
    default:
      return <svg {...common}><path d="M12 3.6l2.6 5.3 5.8.85-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.85L12 3.6z" /></svg>;
  }
}

function ToolPreview({ preview }: { preview: { images: readonly string[]; type: "horizontal" | "single" | "vertical" } }) {
  const typeClass = preview.type === "vertical" ? styles.toolPreviewVertical : preview.type === "horizontal" ? styles.toolPreviewHorizontal : styles.toolPreviewSingle;
  const imageClasses = [styles.toolPreviewA, styles.toolPreviewB, styles.toolPreviewC];

  return (
    <span aria-hidden="true" className={`${styles.toolPreview} ${typeClass}`}>
      {preview.images.map((image, index) => (
        <img alt="" className={preview.type === "single" ? styles.toolPreviewD : imageClasses[index]} key={image} loading="lazy" src={asset(image)} />
      ))}
    </span>
  );
}

function Tools() {
  return (
    <section className={styles.tools} id="alati">
      <div className={styles.toolsContainer}>
        <header className={`${styles.toolsIntro} ${styles.reveal}`} data-reveal="">
          <p className={styles.toolsEyebrow}>ArtBoard alati</p>
          <h2><span className={styles.toolsGradient}>Sve što je umjetnicima potrebno,</span><br />na jednom mjestu.</h2>
          <p>ArtBoard alati ti pomažu u različitim fazama razvoja umjetničke karijere, bilo da uređuješ profil, kreiraš portfolio ili tražiš nove prilike.</p>
        </header>

        <div className={styles.toolsGrid}>
          {toolGroups.map((group) => (
            <section
              className={`${styles.toolColumn} ${styles.reveal}`}
              data-accent={group.accent}
              data-reveal=""
              key={group.title}
              style={{ "--tool-color": group.color } as CSSProperties}
            >
              <header className={styles.toolColumnHeader}><i aria-hidden="true" /><h3>{group.title}</h3></header>
              {group.tools.map((tool) => {
                const body = (
                  <>
                    <span className={styles.toolIcon}><ToolItemIcon name={tool.icon} /></span>
                    <span className={styles.toolCopy}>
                      <span className={styles.toolTitleRow}>
                        <strong>{tool.title}{tool.href ? <><span>&nbsp;</span><span aria-hidden="true" className={styles.toolArrow}>↗</span></> : null}</strong>
                        {"badge" in tool ? <span className={styles.toolBadge}>{tool.badge}</span> : null}
                      </span>
                      <span className={styles.toolDescription}>{tool.description}</span>
                    </span>
                    {tool.preview ? <ToolPreview preview={tool.preview} /> : null}
                  </>
                );

                return tool.href ? (
                  <a className={styles.toolLink} href={tool.href} key={tool.title} target="_blank" rel="noopener">{body}</a>
                ) : (
                  <div className={`${styles.toolLink} ${styles.toolStatic}`} key={tool.title}>{body}</div>
                );
              })}
            </section>
          ))}
        </div>

        <div className={`${styles.toolsCtaRow} ${styles.reveal}`} data-reveal="">
          <a className={styles.toolsCta} href="https://art-board.me/#alati" target="_blank" rel="noopener">Pogledaj sve alate ↗</a>
        </div>
      </div>
    </section>
  );
}

function Community({ artists }: { artists: CommunityArtist[] }) {
  return (
    <section className={styles.community} id="zajednica">
      <header className={styles.lightHeading}>
        <p className={styles.lightEyebrow}>ArtBoard zajednica</p>
        <h2><span className={styles.gradientText}>Zajednica umjetnika</span><br />koja svakodnevno raste.</h2>
        <div>Istraži autore i otkrij radove koji oblikuju umjetničku scenu Crne Gore i regiona.</div>
      </header>
      <ArtBoardArtistRail artists={artists} catalogId="studio-community-catalog" />
      <div className={styles.actionsCenter}>
        <a className={styles.blackButton} href="/umjetnici" target="_blank" rel="noreferrer">Pogledaj sve umjetnike <ArrowUpRight size={15} /></a>
        <a className={styles.lightOutlineButton} href="/prijava" target="_blank" rel="noreferrer">Prijavi se besplatno <ArrowUpRight size={15} /></a>
      </div>
    </section>
  );
}

function Stats({ stats }: { stats: ArtBoardStats }) {
  return (
    <section className={styles.stats}>
      <div className={styles.statNumbers}>
        <Stat value={Math.max(stats.artists, 70)} suffix="+" label="Objavljenih umjetnika" />
        <Stat value={Math.max(stats.artworks, 1013)} suffix="+" label="Predstavljenih radova" />
        <Stat value={Math.max(stats.disciplines, 26)} label="Umjetničkih disciplina" />
      </div>
      <div className={styles.supporter}><span>Podržano od strane</span><img alt="Ministarstvo kulture i medija Crne Gore" src={asset("5a0e3f10-0601-4c1e-9a11-a5360a5e0601", "png")} /></div>
    </section>
  );
}

function Stat({ label, suffix = "", value }: { label: string; suffix?: string; value: number }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      const started = performance.now();
      const tick = (time: number) => {
        const progress = Math.min(1, (time - started) / 1400);
        setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 4))));
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [value]);
  return <div className={styles.stat} ref={ref}><strong>{display.toLocaleString("sr-Latn").replace(/,/g, ".")}{suffix}</strong><span>{label}</span></div>;
}

function Team() {
  const members = [
    {
      accent: "blue",
      image: "/artstudio-team/ivona-medenica.webp",
      name: "Ivona Medenica",
      role: "Izvršna direktorica",
      description: "Izvršna direktorica Art Studija 360, dizajnerka i projektna koordinatorka ArtBoard platforme. Kao diplomirana ekonomistkinja sa dugogodišnjim iskustvom u dizajnu, kreativnost i ekonomiju spojila je kroz marketing i tako osmislila ArtBoard. U njegovom razvoju pronašla je strast prema kreiranju kompleksnih i inovativnih sistema za kreativce.",
      email: "info@artstudio360.me",
      socials: {
        behance: "https://www.behance.net/ivonamedenica",
        instagram: "https://www.instagram.com/ivonamedenica/",
        linkedin: "https://www.linkedin.com/in/ivonamedenica",
      },
    },
    {
      accent: "red",
      image: "/artstudio-team/djuro-masonicic.webp",
      name: "Đuro Masoničić",
      role: "Software inženjer",
      description: "Software inženjer sa višegodišnjim iskustvom u razvoju, integraciji i optimizaciji kompleksnih softverskih sistema. Fokusiran je na moderne, pouzdane i skalabilne digitalne proizvode. Kroz razvoj ArtBoard platforme spaja tehnologiju i umjetnost i gradi digitalni prostor za umjetnike i njihovo stvaralaštvo.",
      email: "djuromas@gmail.com",
      socials: {
        behance: "https://www.behance.net/artstudio360",
        instagram: "https://www.instagram.com/artstudio.360",
        linkedin: "https://www.linkedin.com/",
      },
    },
  ];
  return (
    <section className={styles.team} id="o-nama">
      <header className={styles.teamHeading}><p className={styles.eyebrow}>O nama</p><h2>Mali tim, velike ideje<br />i <span>rad iz srca.</span></h2><p>Okupljamo kreativce sa različitim znanjima i iskustvima, koje povezuju radoznalost, posvećenost i ljubav prema onome što stvaraju.</p></header>
      <div className={styles.teamGrid} data-team="">
        {members.map((member) => (
          <article className={`${styles.teamCard} ${styles.reveal}`} data-accent={member.accent} data-reveal="" data-team-card="" key={member.name}>
            <div className={styles.teamPhoto} data-team-photo="">
              <img alt={member.name} loading="lazy" src={member.image} />
            </div>
            <div className={styles.teamCardCopy}>
              <span className={styles.teamRole} data-team-role="">{member.role}</span>
              <h3>{member.name}</h3>
              <p className={styles.teamBody} data-team-body="">{member.description}</p>
              <div className={styles.teamFooter}>
                <div className={styles.teamSocials}>
                  <a data-team-social="" href={member.socials.behance} target="_blank" rel="noopener" aria-label="Behance">Bē</a>
                  <a data-team-social="" href={member.socials.instagram} target="_blank" rel="noopener" aria-label="Instagram">
                    <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="17.2" cy="6.8" r="1" fill="currentColor" /></svg>
                  </a>
                  <a data-team-social="" href={member.socials.linkedin} target="_blank" rel="noopener" aria-label="LinkedIn">in</a>
                </div>
                <a className={styles.teamMail} data-team-mail="" href={`mailto:${member.email}`}>{member.email} ↗</a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Quote() {
  return <section className={styles.quote}><span>“</span><blockquote>ArtBoard je nastao iz potrebe,<br />ali raste iz ljubavi prema<br />umjetnosti, autentičnosti<br />i ljudima koji stvaraju.</blockquote><span>”</span><p>Ivona Medenica<small>Osnivačica Art Studija 360</small></p></section>;
}

function Projects({ railRef }: { railRef: React.RefObject<HTMLDivElement | null> }) {
  const scroll = (direction: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const card = rail.querySelector<HTMLElement>("article");
    const gap = Number.parseFloat(window.getComputedStyle(rail).columnGap) || 20;
    const step = card ? card.offsetWidth + gap : rail.clientWidth;
    const max = rail.scrollWidth - rail.clientWidth;
    if (direction > 0 && rail.scrollLeft >= max - 4) rail.scrollTo({ left: 0, behavior: "smooth" });
    else if (direction < 0 && rail.scrollLeft <= 4) rail.scrollTo({ left: max, behavior: "smooth" });
    else rail.scrollBy({ left: direction * step, behavior: "smooth" });
  };
  return (
    <section className={styles.projects} id="radovi">
      <header className={styles.projectsHeading}><div><p className={styles.eyebrow}>Naš rad</p><h2><span>Ideje</span> koje smo<br />pretvorili u<br />stvarnost.</h2></div><p>Izdvajamo nekoliko projekata koji najbolje pokazuju različite oblasti našeg rada, od vizuelnih identiteta i digitalnih kampanja do web dizajna.</p></header>
      <div className={styles.projectRail} data-works="" ref={railRef}>
        {projects.map((project) => (
          <article className={styles.projectCard} data-acc={project.accent} data-work-card="" key={project.href}>
            <div className={styles.projectMedia} data-work-media=""><img alt={project.title} loading="lazy" decoding="async" width={808} height={632} src={project.image} /></div>
            <div className={styles.projectBody} data-work-body="">
              <div className={styles.projectTag} data-work-tag="">{project.tag}</div>
              <h3>{project.title}</h3>
              <p>{project.description}</p>
              <a data-work-link="" href={project.href} target="_blank" rel="noopener noreferrer">Pogledaj projekat ↗</a>
            </div>
          </article>
        ))}
      </div>
      <div className={`${styles.projectActions} ${styles.reveal}`} data-reveal="">
        <a className={styles.projectsCta} data-works-cta="" href="https://www.behance.net/artstudio360" target="_blank" rel="noopener noreferrer">Pogledaj sve projekte ↗</a>
        <div className={styles.projectButtons}>
          <button type="button" aria-label="Prethodni projekti" onClick={() => scroll(-1)}><ArrowLeft size={20} strokeWidth={2.2} /></button>
          <button type="button" aria-label="Sljedeći projekti" onClick={() => scroll(1)}><ArrowRight size={20} strokeWidth={2.2} /></button>
        </div>
      </div>
    </section>
  );
}

function Testimonials() {
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const card = rail.querySelector<HTMLElement>("figure");
    const gap = Number.parseFloat(window.getComputedStyle(rail).columnGap) || 20;
    const step = card ? card.offsetWidth + gap : rail.clientWidth;
    const max = rail.scrollWidth - rail.clientWidth;
    if (direction > 0 && rail.scrollLeft >= max - 4) rail.scrollTo({ left: 0, behavior: "smooth" });
    else if (direction < 0 && rail.scrollLeft <= 4) rail.scrollTo({ left: max, behavior: "smooth" });
    else rail.scrollBy({ left: direction * step, behavior: "smooth" });
  };
  return (
    <section className={styles.testimonials} id="utisci" aria-labelledby="studio-testimonials-title">
      <header className={styles.reveal} data-reveal=""><p className={styles.eyebrow}>Utisci</p><h2 id="studio-testimonials-title">Cijenjeni od strane ljudi kojima je <span>stalo do kvaliteta.</span></h2></header>
      <div className={styles.testimonialStage}>
        <div className={styles.testimonialRailWrap}>
          <button className={styles.testimonialPrevious} type="button" aria-label="Prethodni utisci" onClick={() => scroll(-1)}><span aria-hidden="true">‹</span></button>
          <button className={styles.testimonialNext} type="button" aria-label="Sljedeći utisci" onClick={() => scroll(1)}><span aria-hidden="true">›</span></button>
          <div className={styles.testimonialRail} data-testi="" ref={railRef}>
            {testimonials.map(({ author, company, content }, index) => (
              <figure className={styles.testimonialCard} data-testi-card="" key={author}>
                <blockquote>„{content}“</blockquote>
                <figcaption>
                  <span className={styles.testimonialAvatar} data-tone={index % 3} aria-hidden="true"><UserRound size={22} strokeWidth={1.8} /></span>
                  <span className={styles.testimonialIdentity}><strong>{author}</strong><span>{company}</span></span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Contact() {
  const [topic, setTopic] = useState("Usluge");
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = `Ime i prezime: ${data.get("name")}\nEmail: ${data.get("email")}\nTema: ${topic}\n\n${data.get("message")}`;
    window.location.href = `mailto:info@artstudio360.me?subject=${encodeURIComponent(`[${topic}] Upit sa sajta`)}&body=${encodeURIComponent(body)}`;
  };
  return (
    <section className={styles.contact} id="kontakt">
      <div className={styles.contactInner}>
        <div className={styles.contactIntro}>
          <p className={styles.eyebrow}>Javi nam se</p>
          <h2>Imaš ideju ili pitanje?<br /><span>Piši nam.</span></h2>
          <p>Bilo da tražiš kreativnog partnera za novi projekat ili ti je potrebna podrška vezana za ArtBoard platformu, javi nam se putem kontakt forme ili nam piši na email.</p>
          <div className={styles.contactOptions}>
            <a className={styles.contactOption} data-topic="services" href="#kontakt-forma" onClick={() => setTopic("Usluge")}>
              <span className={styles.contactOptionIcon}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="7" width="18" height="13" rx="2" />
                  <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
                  <path d="M3 12h18" />
                </svg>
              </span>
              <span className={styles.contactOptionCopy}><small>Usluge i saradnje</small><strong>Projekat na kojem želiš da radimo zajedno</strong></span>
              <ArrowRight aria-hidden="true" className={styles.contactOptionArrow} size={16} />
            </a>
            <a className={styles.contactOption} data-topic="support" href="#kontakt-forma" onClick={() => setTopic("Podrška")}>
              <span className={styles.contactOptionIcon}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6" />
                  <path d="M12 17h.01" />
                </svg>
              </span>
              <span className={styles.contactOptionCopy}><small>ArtBoard podrška</small><strong>Pitanje o profilu, alatima ili platformi</strong></span>
              <ArrowRight aria-hidden="true" className={styles.contactOptionArrow} size={16} />
            </a>
          </div>
          <div className={styles.contactDirect}><small>Ili direktno</small><a href="mailto:info@artstudio360.me">info@artstudio360.me</a></div>
        </div>
        <div className={styles.contactFormPanel} id="kontakt-forma">
          <form className={styles.contactForm} onSubmit={onSubmit}>
            <p className={styles.eyebrow}>Kontakt forma</p>
            <label className={styles.contactField}>Ime i prezime<input autoComplete="name" name="name" placeholder="Tvoje ime" required /></label>
            <label className={styles.contactField}>Email<input autoComplete="email" name="email" placeholder="ime@email.com" required type="email" /></label>
            <fieldset className={styles.contactTopics}>
              <legend>Tema</legend>
              <div className={styles.contactTopicOptions}>
                {["Usluge", "Podrška", "Ostalo"].map((value, index) => (
                  <label className={styles.contactTopic} data-tone={index} key={value}>
                    <input checked={topic === value} name="topic" onChange={() => setTopic(value)} type="radio" value={value} />
                    <span><i aria-hidden="true" />{value}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={styles.contactField}>Poruka<textarea name="message" placeholder="Ukratko o ideji, projektu ili pitanju..." required /></label>
            <button className={styles.submitButton} type="submit">Pošalji poruku <ArrowRight aria-hidden="true" size={16} /></button>
            <small>Odgovaramo direktno na e-mail koji ostaviš u formi.</small>
          </form>
        </div>
      </div>
    </section>
  );
}

function StudioFooter() {
  return <footer className={styles.footer}><a className={styles.brand} href="#top"><BrandDots /><strong>Art Studio 360</strong></a><nav><a href="#o-nama">O nama</a><a href="#radovi">Naš rad</a><a href="#kontakt">Kontakt</a><a href="/artboard" target="_blank" rel="noreferrer">ArtBoard <ArrowUpRight size={13} /></a></nav><p>© 2026 Art Studio 360 · Podgorica, Crna Gora</p><FooterPaymentInfo dark /></footer>;
}

function BrandDots() {
  return <span className={styles.brandDots} aria-hidden="true"><i /><i /><i /></span>;
}

function CosmosCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    let frame = 0;
    let width = 0;
    let height = 0;
    const colors = ["#2556e8", "#d92632", "#ffc531", "#ffffff"];
    let stars: Array<{ a: number; color: string; phase: number; radius: number; speed: number; x: number; y: number }> = [];
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = Array.from({ length: Math.round(width / 8) }, () => ({ a: Math.random() * 0.55 + 0.12, color: colors[Math.floor(Math.random() * colors.length)] ?? "#fff", phase: Math.random() * Math.PI * 2, radius: Math.random() * 1.2 + 0.35, speed: Math.random() * 0.015 + 0.004, x: Math.random() * width, y: Math.random() * height }));
    };
    const draw = () => {
      context.clearRect(0, 0, width, height);
      stars.forEach((star) => { star.phase += star.speed; star.y -= 0.025; if (star.y < -2) star.y = height + 2; context.globalAlpha = star.a * (0.65 + Math.sin(star.phase) * 0.35); context.fillStyle = star.color; context.beginPath(); context.arc(star.x, star.y, star.radius, 0, Math.PI * 2); context.fill(); });
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    resize();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) draw(); else { context.fillStyle = "rgba(255,255,255,.35)"; stars.forEach((star) => context.fillRect(star.x, star.y, 1, 1)); }
    window.addEventListener("resize", resize);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas aria-hidden="true" className={styles.cosmos} ref={ref} />;
}
