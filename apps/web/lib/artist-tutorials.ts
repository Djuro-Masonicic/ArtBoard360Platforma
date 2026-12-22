export const ARTIST_TUTORIALS = [
  {
    id: 'profile-v1',
    title: 'Profil, radovi i kolekcije',
    description: 'Uredi podatke, dodaj rad i poveži radove u kolekciju.',
    duration: '1:17',
    video: '/tutorials/v1/profil-radovi-kolekcije.mp4',
    poster: '/tutorials/v1/profil-radovi-kolekcije.jpg',
  },
  {
    id: 'portfolio-start-v1',
    title: 'Portfolio Builder — prvi koraci',
    description: 'Izaberi sadržaj i dizajn svog portfolija.',
    duration: '0:51',
    video: '/tutorials/v1/portfolio-prvi-koraci.mp4',
    poster: '/tutorials/v1/portfolio-prvi-koraci.jpg',
  },
  {
    id: 'portfolio-export-v1',
    title: 'Pregled i preuzimanje PDF-a',
    description: 'Provjeri stranice, izvezi PDF i pronađi sačuvanu verziju.',
    duration: '0:50',
    video: '/tutorials/v1/portfolio-pregled-preuzimanje.mp4',
    poster: '/tutorials/v1/portfolio-pregled-preuzimanje.jpg',
  },
  {
    id: 'generator-v1',
    title: 'Generator promotivnih materijala',
    description: 'Izaberi šablon i radove, prilagodi objavu i preuzmi slajdove.',
    duration: '1:18',
    video: '/tutorials/v1/generator.mp4',
    poster: '/tutorials/v1/generator.jpg',
  },
] as const;

export type ArtistTutorialId = typeof ARTIST_TUTORIALS[number]['id'];

export function readWatchedTutorials(value: string | null): ArtistTutorialId[] {
  if (!value || value.length > 1024) return [];
  try {
    const ids: unknown = JSON.parse(value);
    if (!Array.isArray(ids)) return [];
    return ARTIST_TUTORIALS.filter(tutorial => ids.includes(tutorial.id)).map(tutorial => tutorial.id);
  } catch {
    return [];
  }
}
