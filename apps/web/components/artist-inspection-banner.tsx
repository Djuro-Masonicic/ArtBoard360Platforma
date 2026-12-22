"use client";

import { useLayoutEffect, useRef } from 'react';
import styles from './artist-inspection.module.css';
export function ArtistInspectionBanner({name}:{name:string}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => document.documentElement.style.setProperty('--artist-inspection-banner-height', `${element.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--artist-inspection-banner-height');
    };
  }, []);
  return <aside ref={ref} className={styles.banner} role="note"><span><strong>SUPER ADMIN</strong> — Pregledate nalog umjetnika {name} — <strong>Samo čitanje</strong></span><a href="/admin/artists">Povratak na administraciju</a></aside>;
}
