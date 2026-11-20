"use client";

import Link from "next/link";
import { ImageOff, Search } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

export type CommunityArtist = {
  id: string;
  name: string;
  slug: string;
  artworks: { url: string; alt: string }[];
  avatarUrl: string | null;
  disciplines: string[];
};

type CommunityColumn = {
  key: string;
  kind: "large" | "small";
  artists: CommunityArtist[];
};

const MAX_SHOWCASE_ARTISTS = 25;
const AUTO_SCROLL_SPEED = 0.035;

function buildCommunityColumns(artists: CommunityArtist[]) {
  const showcaseArtists = artists.slice(0, MAX_SHOWCASE_ARTISTS);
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

const CommunityArtistCard = memo(function CommunityArtistCard({
  artist,
  isClone,
  kind,
  touchKey,
  isTouchActive,
}: {
  artist: CommunityArtist;
  isClone: boolean;
  kind: CommunityColumn["kind"];
  touchKey: string;
  isTouchActive: boolean;
}) {
  const [isActive, setIsActive] = useState(false);
  const [activeSlide, setActiveSlide] = useState<number | null>(null);
  const [failedImageUrls, setFailedImageUrls] = useState<string[]>([]);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [galleryReady, setGalleryReady] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const cardVisible = useRef(false);
  const galleryPlayback = useRef<() => void>(() => {});
  const galleryImages = artist.artworks.filter((artwork) => !failedImageUrls.includes(artwork.url)).slice(0, 3);
  const baseArtwork = galleryImages[0];
  const galleryActive = isActive || isTouchActive;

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

  return (
    <article className={`artboard-community__card artboard-community__card--${kind}`} data-ab-artist="" data-community-reveal="" data-reveal="" data-touch-key={touchKey} data-touch-active={isTouchActive || undefined} onMouseEnter={() => { if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) startGallery(); }} onMouseLeave={stopGallery} ref={cardRef}>
      <Link aria-label={`${artist.name}, umjetnički profil`} className="artboard-community__card-link" href={`/umjetnik/${artist.slug}`} onBlur={stopGallery} onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) startGallery(); }} tabIndex={isClone ? -1 : undefined} />
      <div className="artboard-community__image-wrap">
        {baseArtwork ? (
          <img alt={baseArtwork.alt} className="artboard-community__base-image" decoding="async" loading="lazy" onError={() => setFailedImageUrls((current) => current.includes(baseArtwork.url) ? current : [...current, baseArtwork.url])} src={baseArtwork.url} />
        ) : (
          <span className="artboard-community__image-fallback"><ImageOff size={22} strokeWidth={1.5} aria-hidden="true" />Rad trenutno nije dostupan</span>
        )}
        {galleryReady ? galleryImages.map((artwork, index) => (
          <img alt="" className={`ab-cv${activeSlide === index ? " on" : ""}`} decoding="async" key={artwork.url} loading="lazy" onError={() => setFailedImageUrls((current) => current.includes(artwork.url) ? current : [...current, artwork.url])} src={artwork.url} />
        )) : null}
        {galleryImages.length > 1 ? (
          <span className="ab-cbars" aria-hidden="true">
            {galleryImages.map((artwork, index) => <i className={activeSlide === index ? "run" : activeSlide !== null && index < activeSlide ? "done" : ""} key={artwork.url} />)}
          </span>
        ) : null}
      </div>
      <div className="artboard-community__card-info">
        <div className="artboard-community__card-top">
          <strong><span>{firstName || artist.name}</span>{lastName ? <><br />{lastName}</> : null}</strong>
          <span className="artboard-community__avatar" aria-hidden="true">{artist.avatarUrl && !avatarFailed ? <img alt="" decoding="async" loading="lazy" onError={() => setAvatarFailed(true)} src={artist.avatarUrl} /> : null}</span>
        </div>
        <span className="artboard-community__line" aria-hidden="true" />
        <span className="artboard-community__disciplines">{artist.disciplines.length > 0 ? artist.disciplines.slice(0, 2).join(" · ") : "Umjetnost"}</span>
      </div>
    </article>
  );
});

export function ArtBoardCommunitySection({ artists }: { artists: CommunityArtist[] }) {
  const sectionRef = useRef<HTMLElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
  const filteredArtists = useMemo(
    () => artists.filter((artist) => normalizedSearch.length === 0 || artist.name.toLocaleLowerCase().includes(normalizedSearch) || artist.disciplines.some((discipline) => discipline.toLocaleLowerCase().includes(normalizedSearch))),
    [artists, normalizedSearch],
  );
  const columns = useMemo(() => buildCommunityColumns(filteredArtists), [filteredArtists]);
  const shouldLoop = columns.length > 1;
  const renderedColumns = useMemo(
    () => shouldLoop ? [...columns.map((column) => ({ ...column, isClone: false })), ...columns.map((column) => ({ ...column, isClone: true }))] : columns.map((column) => ({ ...column, isClone: false })),
    [columns, shouldLoop],
  );
  const pointerInsideRef = useRef(false);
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
      const midpoint = catalog.scrollWidth / 2;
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
    if (!section || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
  }, [renderedColumns]);

  useEffect(() => {
    const catalog = catalogRef.current;
    if (!catalog || !shouldLoop || typeof IntersectionObserver === "undefined") return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let wakeTimeout = 0;
    let lastTime: number | null = null;
    let remainder = 0;
    let isVisible = false;
    let midpoint = catalog.scrollWidth / 2;
    const measure = () => { midpoint = catalog.scrollWidth / 2; };
    const normalizeScroll = () => {
      if (midpoint <= 0) return;
      if (catalog.scrollLeft >= midpoint) catalog.scrollLeft -= midpoint;
      else if (catalog.scrollLeft <= 0) catalog.scrollLeft += midpoint;
    };
    const updatePlayback = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(wakeTimeout);
      lastTime = null;
      if (!isVisible || document.hidden || reducedMotion.matches || pointerInsideRef.current || touchActiveRef.current) return;
      const delay = pauseUntilRef.current - performance.now();
      if (delay > 0) {
        wakeTimeout = window.setTimeout(updatePlayback, delay);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    const tick = (time: number) => {
      if (!isVisible || document.hidden || reducedMotion.matches || pointerInsideRef.current || touchActiveRef.current || time < pauseUntilRef.current) {
        updatePlayback();
        return;
      }
      if (lastTime === null) lastTime = time;
      const delta = Math.min(time - lastTime, 48);
      lastTime = time;
      if (isVisible && !pointerInsideRef.current && time >= pauseUntilRef.current) {
        remainder += delta * AUTO_SCROLL_SPEED;
        const pixels = Math.floor(remainder);
        if (pixels >= 1) {
          remainder -= pixels;
          catalog.scrollLeft += pixels;
        }
      }
      frame = window.requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(([entry]) => {
      isVisible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.3);
      updatePlayback();
    }, { threshold: 0.3 });
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    playbackRef.current = updatePlayback;
    catalog.addEventListener("scroll", normalizeScroll, { passive: true });
    document.addEventListener("visibilitychange", updatePlayback);
    reducedMotion.addEventListener("change", updatePlayback);
    observer.observe(catalog);
    resizeObserver?.observe(catalog);
    return () => {
      playbackRef.current = () => {};
      catalog.removeEventListener("scroll", normalizeScroll);
      document.removeEventListener("visibilitychange", updatePlayback);
      reducedMotion.removeEventListener("change", updatePlayback);
      observer.disconnect();
      resizeObserver?.disconnect();
      window.cancelAnimationFrame(frame);
      window.clearTimeout(wakeTimeout);
    };
  }, [renderedColumns, shouldLoop]);

  function pauseFor(milliseconds: number) {
    pauseUntilRef.current = Math.max(pauseUntilRef.current, performance.now() + milliseconds);
    playbackRef.current();
  }

  return (
    <section className="artboard-community" id="umjetnici" ref={sectionRef} aria-labelledby="artboard-community-title">
      <div className="artboard-community__inner">
        <header className="artboard-community__header">
          <p className="artboard-community__eyebrow" data-community-reveal="" data-reveal="">ArtBoard zajednica</p>
          <h2 className="artboard-community__title" data-community-reveal="" data-reveal="" id="artboard-community-title"><span>Zajednica umjetnika</span> koja svakodnevno raste.</h2>
          <p className="artboard-community__intro" data-community-reveal="" data-reveal="">Istraži autore i otkrij radove koji oblikuju umjetničku scenu Crne Gore i regiona.</p>
        </header>

        <label className="artboard-community__search" data-community-reveal="" data-reveal="">
          <Search aria-hidden="true" />
          <span className="sr-only">Pretraži umjetnike po imenu, disciplini ili lokaciji</span>
          <input onChange={(event) => setSearchTerm(event.target.value)} placeholder="Pretraži umjetnike po imenu, disciplini ili lokaciji" type="search" value={searchTerm} />
        </label>

        {renderedColumns.length > 0 ? (
          <div className="artboard-community__gallery-shell">
            <div className="artboard-community__gallery-viewport" data-loop="" id="ab-catalog" onFocusCapture={(event) => { if (event.target.matches(":focus-visible")) pauseFor(4000); }} onPointerDown={(event) => { if (event.pointerType === "mouse") pauseFor(4000); }} onPointerEnter={(event) => { if (event.pointerType === "mouse") { pointerInsideRef.current = true; playbackRef.current(); } }} onPointerLeave={(event) => { if (event.pointerType !== "mouse") return; pointerInsideRef.current = false; pauseFor(1200); }} onWheel={() => pauseFor(4000)} ref={catalogRef}>
              {renderedColumns.map((column, columnIndex) => (
                <div aria-hidden={column.isClone ? "true" : undefined} className={`artboard-community__gallery-column artboard-community__gallery-column--${column.kind}`} key={`${column.isClone ? "clone" : "source"}-${column.key}-${columnIndex}`}>
                  {column.artists.map((artist) => {
                    const touchKey = `${column.isClone ? "clone" : "source"}-${column.key}-${artist.id}`;
                    return <CommunityArtistCard artist={artist} isClone={column.isClone} key={touchKey} kind={column.kind} touchKey={touchKey} isTouchActive={heldCard === touchKey} />;
                  })}
                </div>
              ))}
            </div>
          </div>
        ) : <p className="artboard-community__empty">{searchTerm.trim() ? "Nema umjetnika za ovu pretragu." : "Radovi umjetnika trenutno nisu dostupni."}</p>}

        <div className="artboard-community__actions" data-community-reveal="" data-reveal="">
          <Link className="artboard-community__button artboard-community__button--primary" href="/umjetnici">Pogledaj sve umjetnike</Link>
          <Link className="artboard-community__button artboard-community__button--secondary" href="/prijava">Prijavi se besplatno</Link>
        </div>
      </div>
    </section>
  );
}
