"use client";

import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { siteRoutes } from "@/lib/site-routes";
import type { Artist } from "@/types/api";

import styles from "./artists-page.module.css";

interface ArtistCardProps {
  artist: Artist;
}

export function ArtistCard({ artist }: ArtistCardProps) {
  const cardRef = useRef<HTMLAnchorElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const isActive = hovered || focused;
  const galleryImages = useMemo(() => {
    const sources = [
      ...artist.artworks.filter((artwork) => artwork.isFeatured),
      ...artist.artworks,
    ].map((artwork) => artwork.imageUrl);
    const fallback = getArtistVisual(artist);
    if (fallback) sources.push(fallback);
    return [...new Set(sources)].filter((url) => url && !failedImages.includes(url)).slice(0, 3);
  }, [artist, failedImages]);
  const imageUrl = galleryImages[0];
  const avatarUrl =
    artist.profileThumbnailUrl || artist.profileImageUrl || artist.thumbnailUrl;
  const location = getArtistLocation(artist);
  const isNew = isRecentlyAdded(artist.createdAt);
  const [firstName, ...remainingName] = artist.name.trim().split(/\s+/);
  const lastName = remainingName.join(" ");

  useEffect(() => {
    if (!isActive || galleryImages.length <= 1) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let interval: number | undefined;
    let visible = true;

    const stop = () => {
      window.clearInterval(interval);
      interval = undefined;
    };
    const updatePlayback = () => {
      stop();
      if (document.hidden || !visible || reducedMotion.matches) return;
      interval = window.setInterval(() => {
        setActiveSlide((current) => (current + 1) % galleryImages.length);
      }, 900);
    };
    const observer = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([entry]) => {
          visible = Boolean(entry?.isIntersecting);
          updatePlayback();
        })
      : null;

    setActiveSlide(0);
    if (cardRef.current) observer?.observe(cardRef.current);
    updatePlayback();
    document.addEventListener("visibilitychange", updatePlayback);
    reducedMotion.addEventListener("change", updatePlayback);
    return () => {
      stop();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", updatePlayback);
      reducedMotion.removeEventListener("change", updatePlayback);
    };
  }, [galleryImages.length, isActive]);

  function skipFailedImage(url: string) {
    setFailedImages((current) => current.includes(url) ? current : [...current, url]);
    setActiveSlide(0);
  }

  return (
    <article className={styles.artistCard}>
      <Link
        aria-label={`Otvori profil: ${artist.name}`}
        className={styles.artistCardLink}
        href={`${siteRoutes.artistProfileBase}/${artist.slug}`}
        onBlur={() => setFocused(false)}
        onFocus={() => setFocused(true)}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
        onPointerLeave={() => setHovered(false)}
        ref={cardRef}
      >
        <div className={styles.artistImageWrap}>
          {imageUrl ? (
            <img
              alt={artist.artworks[0]?.altText || `Rad umjetnika ${artist.name}`}
              className={styles.artistImage}
              decoding="async"
              loading="lazy"
              onError={() => skipFailedImage(imageUrl)}
              src={imageUrl}
            />
          ) : (
            <div className={styles.artistImageFallback} aria-hidden="true">
              {getInitials(artist.name)}
            </div>
          )}

          {isActive && galleryImages.length > 1 ? (
            <>
              {galleryImages.map((url, index) => (
                <img alt="" className={styles.artistSlide} data-active={activeSlide === index} decoding="async" key={url} onError={() => skipFailedImage(url)} src={url} />
              ))}
              <span aria-hidden="true" className={styles.artistProgress}>
                {galleryImages.map((url, index) => <i data-state={activeSlide === index ? "active" : index < activeSlide ? "done" : "pending"} key={url} />)}
              </span>
            </>
          ) : null}
          {isNew ? <span className={styles.newBadge}>Novo</span> : null}
        </div>

        <div className={styles.artistInfo}>
          <div className={styles.artistIdentity}>
            <h2 title={artist.name}>
              <span>{firstName || artist.name}</span>
              <span>{lastName}<BadgeCheck aria-label="Verifikovan profil" size={16} strokeWidth={2.5} /></span>
            </h2>
            <span className={styles.avatar}>
              {avatarUrl && !avatarFailed ? <img alt="" decoding="async" loading="lazy" onError={() => setAvatarFailed(true)} src={avatarUrl} /> : getInitials(artist.name)}
            </span>
          </div>

          <span className={styles.cardRule} aria-hidden="true" />
          <p className={styles.disciplines}>
            {artist.disciplines.length > 0
              ? artist.disciplines
                  .map((item) => formatDiscipline(item.name))
                  .join(" · ")
              : "Umjetnost"}
          </p>

          <div className={styles.artistMeta}>
            <span>{location}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function getArtistVisual(artist: Artist) {
  return (
    artist.artworks.find((artwork) => artwork.isFeatured)?.imageUrl ||
    artist.artworks[0]?.imageUrl ||
    artist.thumbnailUrl ||
    artist.coverImageUrl ||
    artist.profileImageUrl ||
    null
  );
}

export function getArtistLocation(artist: Artist) {
  const searchableText = `${artist.bio || ""} ${artist.quote || ""}`;
  const cities = [
    "Podgorica",
    "Cetinje",
    "Nikšić",
    "Kotor",
    "Tivat",
    "Budva",
    "Bar",
    "Ulcinj",
    "Danilovgrad",
    "Herceg Novi",
    "Bijelo Polje",
    "Berane",
  ];

  return (
    cities.find((city) =>
      searchableText.toLocaleLowerCase("sr").includes(city.toLocaleLowerCase("sr")),
    ) || "Crna Gora"
  );
}

export function formatDiscipline(value: string) {
  return value
    .replaceAll("-", " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase("sr") + part.slice(1))
    .join(" ");
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("sr"))
    .join("");
}

function isRecentlyAdded(createdAt: string) {
  const created = new Date(createdAt).getTime();
  const age = Date.now() - created;
  return Number.isFinite(created) && age >= 0 && age < 1000 * 60 * 60 * 24 * 120;
}
