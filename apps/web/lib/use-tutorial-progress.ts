"use client";

import { useCallback, useEffect, useState } from 'react';
import { ARTIST_TUTORIALS, readWatchedTutorials, type ArtistTutorialId } from './artist-tutorials';

// Functional viewing preferences only, scoped to this artist and browser.
// No analytics event or account mutation is sent when a tutorial is watched.
export function useTutorialProgress(artistId: string) {
  const key = `artboard:tutorials:v1:${artistId}`;
  const [progress, setProgress] = useState<{ key: string; ids: ArtistTutorialId[] } | null>(null);
  const [storageAvailable, setStorageAvailable] = useState(true);
  useEffect(() => {
    let ids: ArtistTutorialId[] = [];
    try {
      ids = readWatchedTutorials(localStorage.getItem(key));
      setStorageAvailable(true);
    } catch {
      setStorageAvailable(false);
    }
    setProgress({ key, ids });
    const sync = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === key || event.key === null)) {
        setProgress({ key, ids: readWatchedTutorials(event.newValue) });
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key]);

  const ready = progress?.key === key;
  const watched = ready ? progress.ids : [];
  const markWatched = useCallback((id: ArtistTutorialId, value = true) => {
    if (!ARTIST_TUTORIALS.some(tutorial => tutorial.id === id)) return;
    setProgress(previous => {
      const current = previous?.key === key ? previous.ids : [];
      const ids = ARTIST_TUTORIALS.filter(tutorial => tutorial.id === id ? value : current.includes(tutorial.id)).map(tutorial => tutorial.id);
      return { key, ids };
    });
  }, [key]);

  useEffect(() => {
    if (progress?.key !== key) return;
    try {
      localStorage.setItem(key, JSON.stringify(progress.ids));
    } catch {
      setStorageAvailable(false);
    }
  }, [key, progress]);

  return { ready, watched, markWatched, storageAvailable, remaining: ARTIST_TUTORIALS.length - watched.length };
}
