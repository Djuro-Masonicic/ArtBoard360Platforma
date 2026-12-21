"use client";

import {
  ChevronDown,
  Grid2X2,
  Image as ImageIcon,
  Search,
  UserRound,
} from "lucide-react";
import Link from "@/components/ui-link";
import { FormEvent, useMemo, useState } from "react";

import { siteRoutes } from "@/lib/site-routes";
import type { Artist } from "@/types/api";

import { artboardDisciplines, ArtBoardDisciplineIcon } from "./artboard-discipline-icons";
import { ArtBoardAnimatedStat } from "./artboard-animated-stat";
import { ArtBoardArtistRail } from "./artboard-community-section";
import { toCommunityArtists, type CommunityAvatar } from "@/lib/community-artists";
import {
  ArtistCard,
  formatDiscipline,
  getArtistLocation,
} from "./artist-card";
import styles from "./artists-page.module.css";

interface ArtistsBrowserProps {
  artists: Artist[];
  totalArtists: number;
  communityAvatars: CommunityAvatar[];
}

const PAGE_SIZE = 12;


export function ArtistsBrowser({ artists, totalArtists, communityAvatars }: ArtistsBrowserProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDiscipline, setSelectedDiscipline] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedContent, setSelectedContent] = useState("all");
  const [sortValue, setSortValue] = useState("name-asc");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const showcaseArtists = useMemo(() => toCommunityArtists(artists), [artists]);

  const disciplines = useMemo(() => getDisciplineOptions(artists), [artists]);
  const cities = useMemo(() => getCityOptions(artists), [artists]);
  const filteredArtists = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("sr");

    return [...artists]
      .filter((artist) => {
        const location = getArtistLocation(artist);
        const matchesSearch =
          !query ||
          artist.name.toLocaleLowerCase("sr").includes(query) ||
          location.toLocaleLowerCase("sr").includes(query) ||
          artist.disciplines.some((discipline) =>
            formatDiscipline(discipline.name).toLocaleLowerCase("sr").includes(query),
          );
        const matchesDiscipline =
          !selectedDiscipline ||
          artist.disciplines.some((discipline) => discipline.slug === selectedDiscipline);
        const matchesCity = !selectedCity || location === selectedCity;
        const matchesContent = selectedContent === "all" || (selectedContent === "adult" ? artist.isNsfw : !artist.isNsfw);

        return matchesSearch && matchesDiscipline && matchesCity && matchesContent;
      })
      .sort((left, right) => compareArtists(left, right, sortValue));
  }, [artists, searchTerm, selectedCity, selectedDiscipline, selectedContent, sortValue]);

  const visibleArtists = filteredArtists.slice(0, visibleCount);
  const pageCount = Math.max(1, Math.ceil(filteredArtists.length / PAGE_SIZE));
  const activePage = Math.min(pageCount, Math.ceil(visibleArtists.length / PAGE_SIZE));
  const canLoadMore = visibleArtists.length < filteredArtists.length;

  function handleHeroSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVisibleCount(PAGE_SIZE);
    document
      .getElementById("pretrazivac")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function chooseDiscipline(slug: string) {
    setSelectedDiscipline((current) => (current === slug ? "" : slug));
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <>
      <section className={styles.hero}>
        <div className={styles.wrap}>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>
                <span />Pretraživač umjetnika
              </p>
              <h1>
                Upoznaj <span>umjetnike</span><br />ArtBoard platforme.
              </h1>
              <p className={styles.lead}>
                Oni stvaraju, a mi im pomažemo da budu viđeni. Upoznaj umjetnike koji su nam
                ukazali povjerenje i otkrij njihove umjetničke priče predstavljene kroz ArtBoard
                profile.
              </p>

              <div className={styles.stats} id="stats">
                <div className={styles.communityAvatars} aria-label="ArtBoard umjetnici">
                  {communityAvatars.map((artist) => (
                    <Link className={styles.communityAvatar} href={`/umjetnik/${artist.slug}`} key={artist.id} aria-label={artist.name} aria-describedby={`community-artist-${artist.id}`}>
                      <img src={artist.avatarUrl!} alt="" width="64" height="64" decoding="async" />
                      <span className={styles.communityTooltip} id={`community-artist-${artist.id}`} role="tooltip">{artist.name}</span>
                    </Link>
                  ))}
                </div>
                <div className={styles.stat}>
                  <ArtBoardAnimatedStat value={totalArtists} suffix="" />
                  <span>Aktivnih ArtBoard umjetnika</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ArtBoardArtistRail artists={showcaseArtists} layout="row" direction="right" catalogId="artists-showcase-catalog" revealOnScroll={false} />

      <section className={styles.browser} id="pretrazivac">
        <div className={styles.wrap}>
            <div className={styles.heroSearchRow}>
              <form
                className={styles.heroSearch}
                id="hform"
                onSubmit={handleHeroSearch}
                role="search"
              >
                <Search aria-hidden="true" size={20} />
                <label className={styles.srOnly} htmlFor="hq">
                  Pretraži umjetnike
                </label>
                <input
                  id="hq"
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  placeholder="Ime, disciplina ili grad"
                  type="search"
                  value={searchTerm}
                />
                <button type="submit">Pretraži</button>
              </form>
            </div>
          <div
            className={styles.disciplineFilters}
            aria-label="Filtriraj po disciplini"
            role="group"
          >
            <button
              aria-pressed={!selectedDiscipline}
              className={styles.chip}
              onClick={() => chooseDiscipline("")}
              type="button"
            >
              <Grid2X2 aria-hidden="true" size={15} /> Sve discipline{" "}
              <em>{disciplines.length}</em>
            </button>
            {disciplines.map((discipline) => (
              <button
                aria-pressed={selectedDiscipline === discipline.slug}
                className={styles.chip}
                data-tone={artboardDisciplines.find(({ slug }) => slug === discipline.slug)?.tone || "blue"}
                key={discipline.slug}
                onClick={() => chooseDiscipline(discipline.slug)}
                type="button"
              >
                <ArtBoardDisciplineIcon slug={discipline.slug} /> {discipline.name}
              </button>
            ))}
          </div>

          <div className={styles.browserToolbar}>
            <p>
              Prikazano <strong>{visibleArtists.length}</strong> od{" "}
              <strong>{filteredArtists.length}</strong> umjetnika
            </p>
            <div className={styles.selects}>
              <label>
                <span>Sadržaj</span>
                <select aria-label="Sadržaj profila" value={selectedContent} onChange={(event) => { setSelectedContent(event.target.value); setVisibleCount(PAGE_SIZE); }}>
                  <option value="all">Svi umjetnici</option>
                  <option value="general">Bez sadržaja 18+</option>
                  <option value="adult">Sa sadržajem 18+</option>
                </select>
                <ChevronDown aria-hidden="true" size={17} />
              </label>
              <label>
                <span>Grad</span>
                <select
                  onChange={(event) => {
                    setSelectedCity(event.target.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  value={selectedCity}
                >
                  <option value="">Svi gradovi</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true" size={17} />
              </label>
              <label>
                <span>Sortiraj</span>
                <select onChange={(event) => setSortValue(event.target.value)} value={sortValue}>
                  <option value="name-asc">Ime (A–Ž)</option>
                  <option value="name-desc">Ime (Ž–A)</option>
                  <option value="artworks-desc">Najviše radova</option>
                  <option value="newest">Najnoviji</option>
                </select>
                <ChevronDown aria-hidden="true" size={17} />
              </label>
            </div>
          </div>

          {visibleArtists.length > 0 ? (
            <div className={`${styles.artistGrid} artboard-artist-catalog`}>
              {visibleArtists.map((artist) => (
                <ArtistCard artist={artist} key={artist.id} />
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <Search aria-hidden="true" size={28} />
              <strong>Nema rezultata za izabrane filtere.</strong>
              <button
                onClick={() => {
                  setSearchTerm("");
                  setSelectedDiscipline("");
                  setSelectedCity("");
                  setSelectedContent("all");
                  setVisibleCount(PAGE_SIZE);
                }}
                type="button"
              >
                Poništi filtere
              </button>
            </div>
          )}

          {filteredArtists.length > 0 ? (
            <div className={styles.paginationBlock}>
              {canLoadMore ? (
                <button
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  type="button"
                >
                  Prikaži još
                </button>
              ) : null}
              <span className={styles.progressTrack}>
                <i style={{ width: `${(activePage / pageCount) * 100}%` }} />
              </span>
              <small>{activePage} / {pageCount}</small>
            </div>
          ) : null}
        </div>
      </section>

      <section className={styles.ctaSection} id="pridruzi">
        <div className={styles.ctaPanel}>
          <div className={styles.ctaInner}>
            <div className={styles.ctaCopy}>
              <p className={styles.ctaEyebrow}>
                Postani dio ArtBoard zajednice
              </p>
              <h2 data-ab-type="section-title">
                Tvoj profil može biti <span>sljedeći</span> u pretraživaču.
              </h2>
              <p>
                Kreiraj besplatan umjetnički profil, dodaj radove i biografiju, a mi ćemo ga
                predstaviti publici, kustosima, galerijama i poslodavcima.
              </p>
              <div className={styles.ctaActions}>
                <Link className={styles.primaryAction} href={siteRoutes.application}>
                  Prijavi se besplatno
                </Link>
              </div>
              <p className={styles.ctaNote}>
                Proces verifikacije i uslove objave profila možeš pročitati u{" "}
                <Link href="/uslovi-koriscenja">Uslovima korišćenja</Link> i{" "}
                <Link href="/uslovi-koriscenja#privatnost">Politici privatnosti</Link>.
              </p>
            </div>

            <ol className={styles.ctaSteps}>
              <Step
                icon={<UserRound />}
                tone="blue"
                title="Prijavi se i popuni profil"
                text="Biografija, discipline, lokacija i kontakt na jednom mjestu."
              />
              <Step
                icon={<ImageIcon />}
                tone="red"
                title="Dodaj svoje radove"
                text="Predstavi radove u kvalitetu koji zaslužuju."
              />
              <Step
                icon={<CheckCircleIcon />}
                tone="yellow"
                title="Verifikacija i objava"
                text="Nakon pregleda tvoj profil postaje vidljiv u pretraživaču."
              />
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}

function Step({
  icon,
  text,
  title,
  tone,
}: {
  icon: React.ReactNode;
  text: string;
  title: string;
  tone: "blue" | "red" | "yellow";
}) {
  const toneClass = `stepIcon${tone.charAt(0).toUpperCase()}${tone.slice(1)}`;

  return (
    <li className="ab-ui-icon-trigger">
      <span className={`${styles.stepIcon} ${styles[toneClass]}`}>{icon}</span>
      <span>
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
    </li>
  );
}

function CheckCircleIcon() {
  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="8.6" />
      <polyline points="8.4,12.2 11,14.6 15.8,9.8" />
    </svg>
  );
}

function getDisciplineOptions(artists: Artist[]) {
  const options = new Map<string, { name: string; slug: string }>();
  artists.forEach((artist) =>
    artist.disciplines.forEach((discipline) => options.set(discipline.slug, discipline)),
  );
  const reference = artboardDisciplines.map(({ label, slug }) => ({ name: label, slug }));
  const referenceSlugs = new Set<string>(reference.map(({ slug }) => slug));
  const additional = Array.from(options.values())
    .filter(({ slug }) => !referenceSlugs.has(slug))
    .map((discipline) => ({ ...discipline, name: formatDiscipline(discipline.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, "sr"));
  return [...reference, ...additional];
}

function getCityOptions(artists: Artist[]) {
  return Array.from(
    new Set(artists.map(getArtistLocation).filter((city) => city !== "Crna Gora")),
  ).sort((a, b) => a.localeCompare(b, "sr"));
}

function compareArtists(left: Artist, right: Artist, sort: string) {
  if (sort === "name-desc") return right.name.localeCompare(left.name, "sr");
  if (sort === "artworks-desc") {
    return (
      (right.counts?.artworks ?? right.artworks.length) -
      (left.counts?.artworks ?? left.artworks.length)
    );
  }
  if (sort === "newest") {
    return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
  }
  return left.name.localeCompare(right.name, "sr");
}
