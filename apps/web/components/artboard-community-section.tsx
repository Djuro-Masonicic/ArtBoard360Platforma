"use client";

import Link from "@/components/ui-link";
import { EyeOff, ImageOff, Search } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

export type CommunityArtist = {
  id: string;
  name: string;
  slug: string;
  artworks: { url: string; alt: string }[];
  avatarUrl: string | null;
  disciplines: string[];
  isNsfw?: boolean;
};

type CommunityColumn = {
  key: string;
  kind: "large" | "small";
  artists: CommunityArtist[];
};

const MAX_SHOWCASE_ARTISTS = 25;
const AUTO_SCROLL_SPEED = 0.035;

function buildCommunityColumns(artists: CommunityArtist[], layout: "mosaic" | "row") {
  const showcaseArtists = artists.slice(0, MAX_SHOWCASE_ARTISTS);
  if (layout === "row") return showcaseArtists.map((artist) => ({ key: artist.id, kind: "large" as const, artists: [artist] }));
  const columns: CommunityColumn[] = [];
  let artistIndex = 0;

  while (artistIndex < showcaseArtists.length) {
    const cycle = Math.floor(artistIndex / 5);
    const largeArtist = showcaseArtists[artistIndex++];
    if (!largeArtist) break;
    columns.push({ key: `${cycle}-large-${largeArtist.id}`, kind: "large", artists: [largeArtist] });

    for (const pairName of ["a", "b"]) {
      const pair = showcaseArtists.slice(artistIndex, artistIndex + 2);
      artistIndex += pair.length;
      if (pair.length > 0) columns.push({ key: `${cycle}-small-${pairName}-${pair[0]!.id}`, kind: "small", artists: pair });
    }
  }

  return columns;
}

export const CommunityArtistCard = memo(function CommunityArtistCard({
  artist,
  isClone,
  kind,
  touchKey,
  isTouchActive,
  standalone = false,
  revealOnScroll = true,
}: {
  artist: CommunityArtist;
  isClone: boolean;
  kind: CommunityColumn["kind"];
  touchKey: string;
  isTouchActive: boolean;
  standalone?: boolean;
  revealOnScroll?: boolean;
}) {
  const [isActive, setIsActive] = useState(false);
  const [activeSlide, setActiveSlide] = useState<number | null>(null);
  const [failedImageUrls, setFailedImageUrls] = useState<string[]>([]);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [galleryReady, setGalleryReady] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const cardVisible = useRef(false);
  const galleryPlayback = useRef<() => void>(() => {});
  const galleryImages = artist.isNsfw ? [] : artist.artworks.filter((artwork) => !failedImageUrls.includes(artwork.url)).slice(0, 3);
  const baseArtwork = galleryImages[0];
  const galleryActive = isActive || isTouchActive;
  // A failed remote image can shrink the gallery even while the tab is paused.
  const visibleSlide = activeSlide === null ? null : activeSlide % Math.max(1, galleryImages.length);

  useEffect(() => {
    if (isTouchActive) {
      setGalleryReady(true);
      setActiveSlide(0);
    } else if (!isActive) setActiveSlide(null);
  }, [isTouchActive, isActive]);

  useEffect(() => {
    if (!cardRef.current || typeof IntersectionObserver === "undefined") {
      cardVisible.current = true;
      setGalleryReady(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      cardVisible.current = Boolean(entry?.isIntersecting);
      if (cardVisible.current) setGalleryReady(true);
      galleryPlayback.current();
    }, { rootMargin: "200px 0px" });
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!galleryActive || galleryImages.length <= 1) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let interval: number | undefined;
    const stop = () => window.clearInterval(interval);
    const updatePlayback = () => {
      stop();
      if (document.hidden || !cardVisible.current || reducedMotion.matches) return;
      interval = window.setInterval(() => {
        setActiveSlide((current) => ((current ?? 0) + 1) % galleryImages.length);
      }, 900);
    };
    galleryPlayback.current = updatePlayback;
    updatePlayback();
    document.addEventListener("visibilitychange", updatePlayback);
    reducedMotion.addEventListener("change", updatePlayback);
    return () => {
      stop();
      galleryPlayback.current = () => {};
      document.removeEventListener("visibilitychange", updatePlayback);
      reducedMotion.removeEventListener("change", updatePlayback);
    };
  }, [galleryImages.length, galleryActive]);

  function startGallery() {
    setGalleryReady(true);
    setActiveSlide(0);
    setIsActive(true);
  }

  function stopGallery() {
    setIsActive(false);
    setActiveSlide(null);
  }

  const [firstName, ...remainingName] = artist.name.trim().split(/\s+/);
  const lastName = remainingName.join(" ");
  const Name = standalone ? "h2" : "strong";

  return (
    <article className={`artboard-community__card artboard-community__card--${kind}`} data-ab-artist="" data-community-reveal={standalone || !revealOnScroll ? undefined : ""} data-reveal={standalone || !revealOnScroll ? undefined : ""} data-touch-key={touchKey} data-touch-active={isTouchActive || undefined} onMouseEnter={() => { if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) startGallery(); }} onMouseLeave={stopGallery} onContextMenu={standalone ? event => event.preventDefault() : undefined} onPointerDown={standalone ? event => { if (event.pointerType === "touch") startGallery(); } : undefined} onPointerUp={standalone ? stopGallery : undefined} onPointerCancel={standalone ? stopGallery : undefined} ref={cardRef}>
      <Link aria-label={`${artist.name}, umjetnički profil`} className="artboard-community__card-link" href={`/umjetnik/${artist.slug}`} onBlur={stopGallery} onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) startGallery(); }} tabIndex={isClone ? -1 : undefined} />
      <div className="artboard-community__image-wrap">
        {baseArtwork ? (
          <img alt={baseArtwork.alt} className="artboard-community__base-image" decoding="async" loading="lazy" onError={() => setFailedImageUrls((current) => current.includes(baseArtwork.url) ? current : [...current, baseArtwork.url])} src={baseArtwork.url} />
        ) : artist.isNsfw ? (
          <span className="artboard-community__image-fallback artboard-community__restricted">
            <EyeOff size={26} strokeWidth={1.5} aria-hidden="true" />
            <strong>18+</strong><span>Radovi su dostupni na profilu</span>
          </span>
        ) : (
          <span className="artboard-community__image-fallback"><ImageOff size={22} strokeWidth={1.5} aria-hidden="true" />Rad trenutno nije dostupan</span>
        )}
        {galleryReady && (!standalone || galleryActive) ? galleryImages.map((artwork, index) => (
          <img alt="" className={`ab-cv${visibleSlide === index ? " on" : ""}`} decoding="async" key={artwork.url} loading="lazy" onError={() => setFailedImageUrls((current) => current.includes(artwork.url) ? current : [...current, artwork.url])} src={artwork.url} />
        )) : null}
        {galleryImages.length > 1 ? (
          <span className="ab-cbars" aria-hidden="true">
            {galleryImages.map((artwork, index) => <i className={visibleSlide === index ? "run" : visibleSlide !== null && index < visibleSlide ? "done" : ""} key={artwork.url} />)}
          </span>
        ) : null}
      </div>
      <div className="artboard-community__card-info">
        <div className="artboard-community__card-top">
          <Name title={artist.name}><span>{firstName || artist.name}</span>{lastName ? <><br />{lastName}</> : null}</Name>
          <span className="artboard-community__avatar" aria-hidden="true">{!artist.isNsfw && artist.avatarUrl && !avatarFailed ? <img alt="" decoding="async" loading="lazy" onError={() => setAvatarFailed(true)} src={artist.avatarUrl} /> : null}</span>
        </div>
        <span className="artboard-community__line" aria-hidden="true" />
        <span className="artboard-community__disciplines" title={artist.disciplines.join(" · ")}>{artist.disciplines.length > 0 ? artist.disciplines.slice(0, 2).join(" · ") : "Umjetnost"}</span>
      </div>
    </article>
  );
});

type ArtistRailOptions = {
  artists: CommunityArtist[];
  direction?: "left" | "right";
  layout?: "mosaic" | "row";
  catalogId?: string;
  revealOnScroll?: boolean;
  /** Pixels per millisecond. Other community rails keep the default speed. */
  autoScrollSpeed?: number;
};

export function ArtBoardArtistRail(props: ArtistRailOptions) {
  return <ArtBoardCommunitySection {...props} railOnly />;
}

export function ArtBoardCommunitySection({ artists, railOnly = false, direction = "left", layout = "mosaic", catalogId = "ab-catalog", revealOnScroll = true, autoScrollSpeed = AUTO_SCROLL_SPEED }: ArtistRailOptions & { railOnly?: boolean }) {
  const sectionRef = useRef<HTMLElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const settleScrollRef = useRef<() => void>(() => {});
  const [searchTerm, setSearchTerm] = useState("");
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
  const filteredArtists = useMemo(
    () => artists.filter((artist) => normalizedSearch.length === 0 || artist.name.toLocaleLowerCase().includes(normalizedSearch) || artist.disciplines.some((discipline) => discipline.toLocaleLowerCase().includes(normalizedSearch))),
    [artists, normalizedSearch],
  );
  const columns = useMemo(() => buildCommunityColumns(filteredArtists, layout), [filteredArtists, layout]);
  const shouldLoop = columns.length > 1;
  const renderedColumns = useMemo(
    () => shouldLoop ? [...columns.map((column) => ({ ...column, isClone: false })), ...columns.map((column) => ({ ...column, isClone: true }))] : columns.map((column) => ({ ...column, isClone: false })),
    [columns, shouldLoop],
  );
  const pauseUntilRef = useRef(0);
  const playbackRef = useRef<() => void>(() => {});
  const touchActiveRef = useRef(false);
  const [heldCard, setHeldCard] = useState<string | null>(null);

  useEffect(() => {
    const catalog = catalogRef.current;
    if (!catalog) return;
    let touchInteraction = false;
    let suppressClickUntil = 0;
    let gesture: { id: number; x: number; y: number; scrollLeft: number; started: number; axis: "x" | "y" | null } | null = null;

    const finish = () => {
      if (!gesture) return;
      const current = gesture;
      gesture = null;
      if (current.axis || performance.now() - current.started >= 350) suppressClickUntil = performance.now() + 800;
      if (catalog.hasPointerCapture(current.id)) catalog.releasePointerCapture(current.id);
      touchActiveRef.current = false;
      pauseUntilRef.current = 0;
      setHeldCard(null);
      playbackRef.current();
    };
    const start = (event: PointerEvent) => {
      touchInteraction = event.pointerType !== "mouse";
      if (!touchInteraction) return;
      if (!event.isPrimary || gesture) { finish(); return; }
      settleScrollRef.current();
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, scrollLeft: catalog.scrollLeft, started: performance.now(), axis: null };
      suppressClickUntil = 0;
      touchActiveRef.current = true;
      const card = (event.target as Element).closest<HTMLElement>("[data-touch-key]");
      setHeldCard(card?.dataset.touchKey ?? null);
      playbackRef.current();
    };
    const move = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
        gesture.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        setHeldCard(null);
        if (gesture.axis === "x") catalog.setPointerCapture(event.pointerId);
      }
      if (gesture.axis !== "x") return;
      if (event.cancelable) event.preventDefault();
      const desired = gesture.scrollLeft - dx;
      const midpoint = getLoopWidth(catalog);
      catalog.scrollLeft = shouldLoop && midpoint > 0
        ? Math.max(1, ((desired % midpoint) + midpoint) % midpoint)
        : desired;
    };
    const end = (event: PointerEvent) => { if (event.pointerId === gesture?.id) finish(); };
    const contextMenu = (event: MouseEvent) => {
      if (touchInteraction || window.matchMedia("(hover: none)").matches) event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      if (event.detail !== 0 && performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const visibility = () => { if (document.hidden) finish(); };
    catalog.addEventListener("pointerdown", start);
    catalog.addEventListener("pointermove", move, { passive: false });
    catalog.addEventListener("contextmenu", contextMenu);
    catalog.addEventListener("click", click, true);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", finish);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      catalog.removeEventListener("pointerdown", start);
      catalog.removeEventListener("pointermove", move);
      catalog.removeEventListener("contextmenu", contextMenu);
      catalog.removeEventListener("click", click, true);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", finish);
      document.removeEventListener("visibilitychange", visibility);
      touchActiveRef.current = false;
      setHeldCard(null);
    };
  }, [renderedColumns, shouldLoop]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !revealOnScroll || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const elements = section.querySelectorAll<HTMLElement>("[data-community-reveal]");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -12% 0px" });

    elements.forEach((element) => {
      const siblings = element.parentElement ? Array.from(element.parentElement.children) : [];
      element.style.setProperty("--community-delay", `${(Math.max(0, siblings.indexOf(element)) % 6) * 0.07}s`);
      observer.observe(element);
    });
    return () => observer.disconnect();
  }, [renderedColumns, revealOnScroll]);

  useEffect(() => {
    const catalog = catalogRef.current;
    const track = trackRef.current;
    if (!catalog || !track || !shouldLoop || typeof IntersectionObserver === "undefined") return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hoverPointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    // Keep hover state local to this catalog instance. Some pointer exit events
    // omit pointerType; movement outside the strip also releases the pause.
    let pointerInside = hoverPointer.matches && Boolean(catalog.matches(":hover") || catalog.querySelector(":hover"));
    let frame = 0;
    let wakeTimeout = 0;
    let lastTime: number | null = null;
    let offset = 0;
    let isVisible = false;
    let midpoint = getLoopWidth(catalog);
    const wrap = (value: number) => midpoint > 0 ? ((value % midpoint) + midpoint) % midpoint : value;
    const paint = () => { track.style.transform = `translate3d(${-offset}px, 0, 0)`; };
    // Hand the same visible position to native scrolling before touch, wheel
    // or keyboard interaction. Preserve subpixel precision on rounded scrollers.
    const settleScroll = () => {
      const position = wrap(catalog.scrollLeft + offset);
      track.style.transform = "none";
      catalog.scrollLeft = position;
      offset = position - catalog.scrollLeft;
      paint();
    };
    settleScrollRef.current = settleScroll;
    const measure = () => {
      settleScroll();
      midpoint = getLoopWidth(catalog);
      if (direction === "right" && catalog.scrollLeft < 1) catalog.scrollLeft = midpoint;
    };
    const normalizeScroll = () => {
      if (midpoint <= 0) return;
      if (catalog.scrollLeft >= midpoint) catalog.scrollLeft -= midpoint;
      else if (catalog.scrollLeft < 0) catalog.scrollLeft += midpoint;
    };
    const updatePlayback = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(wakeTimeout);
      lastTime = null;
      settleScroll();
      track.style.willChange = "auto";
      if (!isVisible || document.hidden || reducedMotion.matches || pointerInside || touchActiveRef.current) return;
      const delay = pauseUntilRef.current - performance.now();
      if (delay > 0) {
        wakeTimeout = window.setTimeout(updatePlayback, delay);
        return;
      }
      track.style.willChange = "transform";
      frame = window.requestAnimationFrame(tick);
    };
    const tick = (time: number) => {
      if (!isVisible || document.hidden || reducedMotion.matches || pointerInside || touchActiveRef.current || time < pauseUntilRef.current) {
        updatePlayback();
        return;
      }
      if (lastTime === null) lastTime = time;
      const delta = Math.min(time - lastTime, 48);
      lastTime = time;
      if (isVisible && !pointerInside && time >= pauseUntilRef.current) {
        // One compositor transform per frame; no integer stepping, native scroll
        // events or layout measurements during autoplay (also smooth at 120Hz).
        const position = wrap(catalog.scrollLeft + offset + delta * autoScrollSpeed * (direction === "right" ? -1 : 1));
        offset = position - catalog.scrollLeft;
        paint();
      }
      frame = window.requestAnimationFrame(tick);
    };

    const syncPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const inside = event.target instanceof Node && catalog.contains(event.target);
      if (inside === pointerInside) return;
      pointerInside = inside;
      if (!inside) pauseUntilRef.current = 0;
      updatePlayback();
    };
    const releasePointer = () => {
      pointerInside = false;
      pauseUntilRef.current = 0;
      updatePlayback();
    };
    const syncVisibility = () => {
      pointerInside = !document.hidden && hoverPointer.matches && Boolean(catalog.matches(":hover") || catalog.querySelector(":hover"));
      updatePlayback();
    };
    const observer = new IntersectionObserver(([entry]) => {
      // Start as soon as the strip enters the viewport, even when only the top
      // of its tall cards is visible. Keep offscreen playback paused.
      isVisible = Boolean(entry?.isIntersecting);
      updatePlayback();
    }, { threshold: 0 });
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    playbackRef.current = updatePlayback;
    measure();
    catalog.addEventListener("scroll", normalizeScroll, { passive: true });
    catalog.addEventListener("pointerenter", syncPointer);
    catalog.addEventListener("pointerleave", releasePointer);
    window.addEventListener("pointermove", syncPointer, { passive: true });
    window.addEventListener("blur", releasePointer);
    document.addEventListener("visibilitychange", syncVisibility);
    reducedMotion.addEventListener("change", updatePlayback);
    observer.observe(catalog);
    resizeObserver?.observe(catalog);
    return () => {
      playbackRef.current = () => {};
      settleScrollRef.current = () => {};
      track.style.transform = "";
      track.style.willChange = "";
      catalog.removeEventListener("scroll", normalizeScroll);
      catalog.removeEventListener("pointerenter", syncPointer);
      catalog.removeEventListener("pointerleave", releasePointer);
      window.removeEventListener("pointermove", syncPointer);
      window.removeEventListener("blur", releasePointer);
      document.removeEventListener("visibilitychange", syncVisibility);
      reducedMotion.removeEventListener("change", updatePlayback);
      observer.disconnect();
      resizeObserver?.disconnect();
      window.cancelAnimationFrame(frame);
      window.clearTimeout(wakeTimeout);
    };
  }, [renderedColumns, shouldLoop, direction, autoScrollSpeed]);

  function pauseFor(milliseconds: number) {
    pauseUntilRef.current = Math.max(pauseUntilRef.current, performance.now() + milliseconds);
    settleScrollRef.current();
    playbackRef.current();
  }

  return (
    <section className={`artboard-community${railOnly ? " artboard-artist-rail" : ""}`} id={railOnly ? undefined : "umjetnici"} ref={sectionRef} aria-label={railOnly ? "Radovi umjetnika" : undefined} aria-labelledby={railOnly ? undefined : "artboard-community-title"} data-layout={layout} data-direction={direction}>
      <div className="artboard-community__inner">
        {!railOnly && <><header className="artboard-community__header">
          <p className="artboard-community__eyebrow" data-community-reveal="" data-reveal="">ArtBoard zajednica</p>
          <h2 className="artboard-community__title" data-community-reveal="" data-reveal="" id="artboard-community-title"><span>Zajednica umjetnika</span> koja svakodnevno raste.</h2>
          <p className="artboard-community__intro" data-community-reveal="" data-reveal="">Istraži autore i otkrij radove koji oblikuju umjetničku scenu Crne Gore i regiona.</p>
        </header>

        <label className="artboard-community__search" data-community-reveal="" data-reveal="">
          <Search aria-hidden="true" />
          <span className="sr-only">Pretraži umjetnike po imenu, disciplini ili lokaciji</span>
          <input onChange={(event) => setSearchTerm(event.target.value)} placeholder="Pretraži umjetnike po imenu, disciplini ili lokaciji" type="search" value={searchTerm} />
        </label></>}

        {renderedColumns.length > 0 ? (
          <div className="artboard-community__gallery-shell">
            <div className="artboard-community__gallery-viewport" data-loop="" id={catalogId} onFocusCapture={(event) => { if (event.target.matches(":focus-visible")) pauseFor(4000); }} onPointerDown={(event) => { if (event.pointerType === "mouse") pauseFor(4000); }} onWheel={() => pauseFor(4000)} ref={catalogRef}>
              <div className="artboard-community__gallery-track" ref={trackRef}>
                {renderedColumns.map((column, columnIndex) => (
                  <div aria-hidden={column.isClone ? "true" : undefined} data-community-clone={column.isClone ? "true" : undefined} className={`artboard-community__gallery-column artboard-community__gallery-column--${column.kind}`} key={`${column.isClone ? "clone" : "source"}-${column.key}-${columnIndex}`}>
                    {column.artists.map((artist) => {
                      const touchKey = `${column.isClone ? "clone" : "source"}-${column.key}-${artist.id}`;
                      return <CommunityArtistCard artist={artist} isClone={column.isClone} key={touchKey} kind={column.kind} touchKey={touchKey} isTouchActive={heldCard === touchKey} revealOnScroll={revealOnScroll} />;
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : <p className="artboard-community__empty">{searchTerm.trim() ? "Nema umjetnika za ovu pretragu." : "Radovi umjetnika trenutno nisu dostupni."}</p>}

        {!railOnly && <div className="artboard-community__actions" data-community-reveal="" data-reveal="">
          <Link className="artboard-community__button artboard-community__button--primary ab-cta-primary" href="/umjetnici">Pogledaj sve umjetnike</Link>
          <Link className="artboard-community__button artboard-community__button--secondary ab-cta-secondary" href="/prijava">Prijavi se besplatno</Link>
        </div>}
      </div>
    </section>
  );
}

function getLoopWidth(catalog: HTMLElement) {
  const source = catalog.querySelector(".artboard-community__gallery-track")?.firstElementChild as HTMLElement | null;
  const clone = catalog.querySelector<HTMLElement>("[data-community-clone]");
  return source && clone ? clone.getBoundingClientRect().left - source.getBoundingClientRect().left : catalog.scrollWidth / 2;
}
