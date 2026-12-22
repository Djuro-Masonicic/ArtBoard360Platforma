"use client";

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CirclePlay } from 'lucide-react';
import { ARTIST_TUTORIALS, type ArtistTutorialId } from '@/lib/artist-tutorials';
import dashboard from './artist-dashboard.module.css';
import styles from './artist-dashboard-tutorials.module.css';

export function ArtistTutorialPrompt({ remaining, onOpen }: { remaining: number; onOpen: () => void }) {
  return <aside className={styles.prompt} aria-label="Video pomoć za ArtBoard">
    <span className={styles.promptIcon} aria-hidden="true"><CirclePlay size={23} strokeWidth={1.8}/></span>
    <div className={styles.promptCopy}><strong>Upoznaj ArtBoard kroz kratke video tutorijale</strong><p>Profil, radovi, portfolio i objave — korak po korak, na demo nalogu.</p></div>
    <button className={dashboard.outline} type="button" onClick={onOpen}>Pogledaj tutorijale <span className={styles.count} aria-label={`${remaining} nepogledanih tutorijala`}>{remaining}</span><ArrowRight size={16} aria-hidden="true"/></button>
  </aside>;
}

type Props = {
  watched: ArtistTutorialId[];
  markWatched: (id: ArtistTutorialId, value?: boolean) => void;
  storageAvailable: boolean;
};

export function ArtistDashboardTutorials({ watched, markWatched, storageAvailable }: Props) {
  const [selected, setSelected] = useState<ArtistTutorialId>(ARTIST_TUTORIALS.find(tutorial => !watched.includes(tutorial.id))?.id ?? ARTIST_TUTORIALS[0].id);
  const [playRequested, setPlayRequested] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const player = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null);
  const tutorial = ARTIST_TUTORIALS.find(item => item.id === selected)!;
  const isWatched = watched.includes(selected);

  useEffect(() => {
    const element = video.current;
    return () => {
      // Release media requests when leaving the tab or selecting another video.
      if (element) element.pause();
    };
  }, [selected, attempt]);

  function open(id: ArtistTutorialId) {
    setFailed(false);
    setPlayRequested(true);
    if (id === selected) void video.current?.play().catch(() => {});
    else setSelected(id);
    player.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    player.current?.focus({ preventScroll: true });
  }

  return <div className={styles.root}>
    <div className={styles.progress} role="status"><span><strong>{watched.length} od {ARTIST_TUTORIALS.length}</strong> pogledano</span><div className={styles.progressTrack} aria-hidden="true"><span style={{ width: `${watched.length / ARTIST_TUTORIALS.length * 100}%` }}/></div>{watched.length === ARTIST_TUTORIALS.length ? <span className={styles.completed}><Check size={17} aria-hidden="true"/> Svi tutorijali su pogledani</span> : <span>Kreni redom ili izaberi temu koja ti treba.</span>}</div>
    <section ref={player} tabIndex={-1} className={styles.player} aria-labelledby="tutorial-player-title">
      <div className={styles.playerHead}><div><span className={styles.eyebrow}>Video tutorijal · {tutorial.duration}</span><h2 id="tutorial-player-title">{tutorial.title}</h2></div><span className={styles.viewed} data-watched={isWatched}>{isWatched ? <><Check size={15} aria-hidden="true"/> Pogledano</> : 'Nije pogledano'}</span></div>
      <video ref={video} key={`${selected}-${attempt}`} className={styles.video} src={tutorial.video} poster={tutorial.poster} controls playsInline preload="none" autoPlay={playRequested} aria-label={`Video tutorijal: ${tutorial.title}`} onEnded={() => markWatched(selected)} onError={() => setFailed(true)}/>
      {failed ? <div className={styles.error} role="alert"><p>Video trenutno nije moguće učitati. Pokušaj ponovo.</p><button className={dashboard.outline} type="button" onClick={() => { setFailed(false); setAttempt(value => value + 1); setPlayRequested(true); }}>Pokušaj ponovo</button></div> : null}
      <div className={styles.playerFoot}><p>Bez glasa, uz tekstualna uputstva i tihu muziku. Jačinu zvuka podešavaš u plejeru.</p><button className={styles.mark} type="button" aria-pressed={isWatched} onClick={() => markWatched(selected, !isWatched)}><Check size={17} aria-hidden="true"/>{isWatched ? 'Označi kao nepogledano' : 'Označi kao pogledano'}</button></div>
    </section>
    <div className={styles.grid} aria-label="Svi video tutorijali">
      {ARTIST_TUTORIALS.map((item, index) => <button key={item.id} className={styles.card} type="button" aria-pressed={item.id === selected} aria-label={`Pogledaj tutorijal: ${item.title}`} onClick={() => open(item.id)}>
        <div className={styles.thumbnail}><img src={item.poster} alt="" loading="lazy" width={1600} height={1000}/><span className={styles.playIcon}><CirclePlay size={32} strokeWidth={1.6}/></span><span className={styles.duration}>{item.duration}</span></div>
        <div className={styles.cardBody}><div className={styles.cardTop}><span className={styles.eyebrow}>{String(index + 1).padStart(2, '0')}</span><span className={styles.viewed} data-watched={watched.includes(item.id)}>{watched.includes(item.id) ? <><Check size={14} aria-hidden="true"/> Pogledano</> : 'Nije pogledano'}</span></div><h3>{item.title}</h3><p>{item.description}</p></div>
      </button>)}
    </div>
    <p className={styles.storageNote}>{storageAvailable ? 'Oznake pogledanih videa pamte se za tvoj nalog u ovom pregledaču.' : 'Pregledač trenutno ne dozvoljava čuvanje oznaka. Videe možeš gledati, ali oznake neće ostati nakon ponovnog otvaranja.'}</p>
  </div>;
}
