import { ArtBoardFaqSection } from "@/components/artboard-faq-section";
import { ArtBoardCommunitySection } from "@/components/artboard-community-section";
import { ArtBoardDisciplinesSection } from "@/components/artboard-disciplines-section";
import { ArtBoardMotionGuard } from "@/components/artboard-motion-guard";
import { ArtBoardJourneySection } from "@/components/artboard-journey-section";
import { ArtBoardOpportunitiesSection } from "@/components/artboard-opportunities-section";
import { ArtBoardPricingSection } from "@/components/artboard-pricing-section";
import { ArtBoardPlatformHero, type HeroArtworkPreview } from "@/components/artboard-platform-hero";
import { ArtBoardProofStrip } from "@/components/artboard-proof-strip";
import { ArtBoardToolsSection } from "@/components/artboard-tools-section";
import { ArtBoardTestimonialsSection } from "@/components/artboard-testimonials-section";
import { ArtBoardVerificationSection } from "@/components/artboard-verification-section";
import { ArtBoardWhySection } from "@/components/artboard-why-section";
import { artBoardTestimonialOrder } from "@/components/artboard-testimonial-authors";
import { getArtists } from "@/services/artists";
import { getArtBoardStats } from "@/services/stats";
import type { Artist } from "@/types/api";
import "./artboard-home.css";

// This page intentionally uses live API data and random artist previews.
// Forcing dynamic rendering prevents Next from freezing the same random artists
// and old stats into a cached/static page during production builds.
export const dynamic = "force-dynamic";

const artBoardFaqs = [
  {
    question: "Šta uključuje besplatna prijava na ArtBoard?",
    answer:
      "Besplatna prijava uključuje kreiranje profila, prisustvo u ArtBoard pretraživaču, uređivanje profila jednom mjesečno, prvi Portfolio Builder export, ograničen broj promotivnih materijala i pregled oglasne table.",
  },
  {
    question: "Ko može da se prijavi?",
    answer:
      "ArtBoard je namijenjen vizuelnim umjetnicima različitih disciplina i nivoa iskustva. Svaka prijava prolazi kroz pregled prije objavljivanja profila.",
  },
  {
    question: "Koliko često mogu da mijenjam profil?",
    answer:
      "Besplatni korisnici mogu da ažuriraju profil jednom mjesečno, dok Premium korisnici imaju mogućnost neograničenog uređivanja.",
  },
  {
    question: "Mogu li da koristim Portfolio Builder bez ArtBoard profila?",
    answer:
      "Da. Portfolio Builder možeš koristiti i bez objavljenog profila. Potreban ti je samo nalog kako bi sačuvao projekat i nastavio rad kasnije.",
  },
  {
    question: "Da li je Portfolio Builder besplatan?",
    answer:
      "Alat možeš isprobati besplatno, a prvi export je uključen. Nakon toga možeš kupiti pojedinačni export ili koristiti neograničene exporte kroz Premium članstvo.",
  },
  {
    question: "Kako funkcioniše fleksibilna Premium cijena?",
    answer:
      "Sam biraš iznos između 5€ i 30€. Bez obzira na izabrani iznos, dobijaš pristup istim Premium funkcionalnostima.",
  },
  {
    question: "Mogu li da promijenim ili otkažem Premium članstvo?",
    answer:
      "Da. Iznos članstva možeš promijeniti, a članstvo otkazati kroz svoj korisnički nalog.",
  },
  {
    question: "Ko može da objavi oglas?",
    answer:
      "Oglase mogu besplatno objavljivati kompanije, kulturne organizacije, galerije, institucije i drugi pojedinci ili timovi koji traže umjetnike i kreativne saradnike.",
  },
  {
    question: "Kako funkcioniše prijava na oglas jednim klikom?",
    answer:
      "Premium korisnici mogu izabrati podatke sa profila, CV i portfolio koje žele da pošalju, a ArtBoard od tih materijala automatski formira prijavu.",
  },
  {
    question: "Da li zadržavam prava na svoje radove?",
    answer:
      "Da. Umjetnik zadržava autorska prava nad svojim radovima. ArtBoard ih prikazuje i koristi samo u skladu sa dozvolama i uslovima koje korisnik prihvati.",
  },
  {
    question: "Kako mogu da dobijem podršku?",
    answer:
      "Za pitanja u vezi sa prijavom, profilom, alatima ili članstvom možeš nam pisati putem kontakt forme ili na info@artstudio360.me.",
  },
];

async function getArtBoardData() {
  const [artistResult, statsResult] = await Promise.allSettled([
    getArtists({ page: 1, pageSize: 100 }),
    getArtBoardStats(),
  ]);

  return {
    artistData: artistResult.status === "fulfilled" ? artistResult.value : null,
    stats: statsResult.status === "fulfilled" ? statsResult.value : null,
  };
}

function getRandomArtists(artists: Artist[], count: number) {
  // Marketing preview should feel alive, so we shuffle server-side on each render.
  // This does not change the real catalog order on /umjetnici.
  return [...artists].sort(() => Math.random() - 0.5).slice(0, count);
}

function getRandomHeroArtworks(artists: Artist[], count: number): HeroArtworkPreview[] {
  const seenUrls = new Set<string>();
  const artworks = artists.flatMap((artist) =>
    artist.artworks.flatMap((artwork) => {
      if (!artwork.imageUrl || seenUrls.has(artwork.imageUrl)) return [];

      seenUrls.add(artwork.imageUrl);

      return [{
        id: artwork.id,
        imageUrl: artwork.imageUrl,
      }];
    }),
  );

  for (let index = artworks.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    const currentArtwork = artworks[index]!;
    artworks[index] = artworks[randomIndex]!;
    artworks[randomIndex] = currentArtwork;
  }

  return artworks.slice(0, count);
}

export default async function ArtBoardPage() {
  const artBoardData = await getArtBoardData();
  const artistData = artBoardData?.artistData ?? null;
  const stats = artBoardData?.stats ?? null;
  const artists = artistData?.items ?? [];
  const artworkCount = artists.reduce(
    (total, artist) => total + (artist.counts?.artworks ?? artist.artworks.length),
    0,
  );

  // Artist count is intentionally taken from the same endpoint as the public
  // catalog first, so the homepage number stays aligned with /umjetnici.
  const artistCount = stats?.artists ?? artistData?.meta.total;
  const resolvedArtworkCount = stats?.artworks ?? (artworkCount > 0 ? artworkCount : null);
  const resolvedDisciplineCount = 25;
  const proofItems = [
    { label: "Objavljenih umjetnika", value: artistCount ?? null, suffix: "+", tone: "blue" as const },
    {
      label: "Objavljenih radova",
      value: resolvedArtworkCount,
      suffix: "+",
      tone: "pink" as const,
    },
    {
      label: "Umjetničkih disciplina",
      value: resolvedDisciplineCount,
      suffix: "",
      tone: "red" as const,
    },
  ];
  const communityArtists = getRandomArtists(artists, artists.length).flatMap((artist) => {
    const seenArtworkUrls = new Set<string>();
    const artworks = [...artist.artworks.filter((item) => item.isFeatured), ...artist.artworks]
      .filter((item) => {
        if (!item.imageUrl || seenArtworkUrls.has(item.imageUrl)) return false;
        seenArtworkUrls.add(item.imageUrl);
        return true;
      })
      .slice(0, 6)
      .map((item) => ({
        url: item.imageUrl,
        alt: item.altText || item.title || `Rad umjetnika ${artist.name}`,
      }));

    if (artworks.length === 0) return [];

    return [{
      id: artist.id,
      name: artist.name,
      slug: artist.slug,
      artworks,
      avatarUrl: artist.profileThumbnailUrl || artist.profileImageUrl || null,
      disciplines: artist.disciplines.map((discipline) => discipline.name),
    }];
  }).sort((left, right) => Number(right.artworks.length > 1) - Number(left.artworks.length > 1));
  const heroArtworks = getRandomHeroArtworks(artists, 18);
  const verificationArtworks = getRandomHeroArtworks(artists, 8);
  const testimonialAuthors = new Set(artBoardTestimonialOrder.map((name) => name.trim().toLocaleLowerCase()));
  const testimonialArtistAvatars = artists.filter((artist) => testimonialAuthors.has(artist.name.trim().toLocaleLowerCase())).flatMap((artist) => {
    const avatarUrl = artist.profileThumbnailUrl || artist.profileImageUrl;
    return avatarUrl ? [{ name: artist.name, avatarUrl }] : [];
  });

  return (
    <main className="artboard-platform-page relative isolate -mx-5 -mt-8 overflow-x-clip pb-0 pt-[73px] text-[#252933] sm:-mx-8 sm:-mt-10 lg:-mx-10 lg:-mt-12 xl:pt-[77px]">
      <ArtBoardMotionGuard />
      <div
        className="artboard-platform-gradient-bg pointer-events-none absolute inset-0 -z-10 opacity-95"
      />
      <div className="pointer-events-none absolute left-[-18vw] top-[420px] -z-10 h-[56vw] w-[56vw] rounded-full border border-[#dce5f1]" />
      <div className="pointer-events-none absolute right-[-16vw] top-[860px] -z-10 h-[42vw] w-[42vw] rounded-full border border-[#dce5f1]" />
      <div className="artboard-hero-proof-stage">
        <ArtBoardPlatformHero artworks={heroArtworks} />
        <ArtBoardProofStrip metrics={proofItems} />
      </div>

      <ArtBoardWhySection />

      <ArtBoardToolsSection />

      <ArtBoardCommunitySection artists={communityArtists} />

      <ArtBoardJourneySection />

      <ArtBoardVerificationSection artworks={verificationArtworks} />

      <ArtBoardTestimonialsSection artistAvatars={testimonialArtistAvatars} />

      <ArtBoardOpportunitiesSection />

      <ArtBoardPricingSection />

      <ArtBoardDisciplinesSection />

      <div className="artboard-disciplines-to-faq" aria-hidden="true" />

      <ArtBoardFaqSection items={artBoardFaqs} />

      {/* <div className="relative z-[1] h-20 bg-white" aria-hidden="true" /> */}

    </main>
  );
}
