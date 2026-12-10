"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Maximize2, Moon, Pause, Play, RotateCcw, Sun, X } from "lucide-react";
import { CollageLoaderScene as ArtLoaderScene, collageConcepts as concepts } from "./loader-collage-scenes";
import { FallingCollageLoader } from "./loader-falling-collage";
import { MosaicLoader } from "./loader-mosaic";
import styles from "./loader-gallery.module.css";

const numbered = (index: number) => String(index + 1).padStart(2, "0");
function ConceptMark({ kind, large = false }: { kind: typeof concepts[number]["kind"]; large?: boolean }) {
  return <ArtLoaderScene kind={kind} full={large} />;
}

export function LoaderGallery() {
  const [dark, setDark] = useState(false);
  const [paused, setPaused] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [favorite, setFavorite] = useState<number | null>(null);
  const [previewRun, setPreviewRun] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const preview = new URLSearchParams(window.location.search).get("preview");
    if (preview === "falling") setActive(-1);
    if (preview === "mosaic") setActive(-2);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) (entry.target as HTMLElement).dataset.visible = String(entry.isIntersecting);
    }, { rootMargin: "80px" });
    root.current?.querySelectorAll("[data-loader-preview]").forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (active === null || !dialog.current) return;
    const node = dialog.current;
    previousFocus.current = document.activeElement as HTMLElement;
    node.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus.current?.isConnected) previousFocus.current.focus({ preventScroll: true });
    };
    // Keep the same dialog open while browsing concepts.
  }, [active === null]);

  function move(direction: number) { setActive(index => index === null || index < 0 ? index : (index + direction + concepts.length) % concepts.length); }
  const selected = active === null || active < 0 ? null : concepts[active];

  return <div ref={root} className={`${styles.root} ${paused ? styles.paused : ""}`} data-loader-gallery="" data-theme={dark ? "dark" : "light"}>
    <header className={styles.toolbar}>
      <a href="#loader-concepts" className={styles.brand}><span className={styles.brandDots}><i /><i /><i /></span>ArtBoard <span className={styles.labLabel}>Motion lab</span></a>
      <div className={styles.controls}>
        <button type="button" onClick={() => setPaused(!paused)} aria-pressed={paused}>{paused ? <Play size={15} /> : <Pause size={15} />}<span>{paused ? "Pokreni" : "Pauziraj"}</span></button>
        <div className={styles.themeSwitch} aria-label="Pozadina pregleda">
          <button type="button" aria-label="Svijetli prikaz" aria-pressed={!dark} onClick={() => setDark(false)}><Sun size={17} /></button>
          <button type="button" aria-label="Tamni prikaz" aria-pressed={dark} onClick={() => setDark(true)}><Moon size={17} /></button>
        </div>
      </div>
    </header>

    <section className={styles.intro}>
      <div className={styles.introCopy}><span className={styles.eyebrow}>NOVI PRAVAC · PAPIRNI KOLAŽ</span><h1>Papir. Boja.<br /><span>Malo nesavršenosti.</span></h1><p>Krupni oblici, tekstura štampe i pokret poput stop-motion animacije. Šest novih umjetničkih scena oko naše iste komete.</p></div>
      <div className={styles.introNote}><span className={styles.noteLine} /><span>Izrezani papir umjesto crteža.<br />Aktivni loader se još ne mijenja.</span>{favorite !== null && <strong><Check size={15} />Tvoj favorit: {numbered(favorite)}</strong>}</div>
    </section>

    <section className={styles.fallingFeature} aria-label="Mozaik preko stranice">
      <div><span className={styles.eyebrow}>NOVI PREGLED · KERAMIČKI MOZAIK</span><h2>Jedna cjelina, lagano u pokretu.</h2><p>Mekši komadi, mat tekstura i jedan veliki ArtBoard motiv. Kometa je utkana u sliku, dok se pločice polako odvajaju od ivica.</p></div>
      <button type="button" onClick={() => { setPreviewRun(n => n + 1); setActive(-2); }} data-open-mosaic="">Pogledaj mozaik <Maximize2 size={18} /></button>
    </section>

    <section className={styles.fallingFeature} aria-label="Kolaž preko stranice">
      <div><span className={styles.eyebrow}>NOVI PREGLED · PREKO CIJELOG EKRANA</span><h2>Kolaž koji polako pada.</h2><p>Odvojeni papirni djelovi lebde preko stranice. Stranica ostaje vidljiva iza njih, a naša kometa je u mirnom prostoru u sredini.</p></div>
      <button type="button" onClick={() => setActive(-1)} data-open-falling-collage="">Pogledaj preko stranice <Maximize2 size={18} /></button>
    </section>

    <section id="loader-concepts" className={styles.grid} aria-label="Šest papirnih kolaža oko iste komete">
      {concepts.map((concept, index) => <article className={styles.card} key={concept.kind} data-concept={index + 1} data-favorite={favorite === index}>
        <div className={styles.preview} data-loader-preview="" data-visible="false">
          <span className={styles.number}>{numbered(index)}</span><span className={styles.previewTag}>{concept.tag}</span>
          <ConceptMark kind={concept.kind} />
          <button className={styles.expand} type="button" aria-label={`Uvećaj dizajn ${index + 1}`} onClick={() => setActive(index)}><Maximize2 size={16} /></button>
        </div>
        <div className={styles.cardCopy}><div><h2>{concept.name}</h2><button className={styles.favorite} type="button" aria-pressed={favorite === index} aria-label={`Izaberi dizajn ${index + 1} kao favorita`} onClick={() => setFavorite(favorite === index ? null : index)}>{favorite === index && <Check size={13} />}</button></div><p>{concept.description}</p><button type="button" className={styles.open} onClick={() => setActive(index)}>Pogledaj animaciju <ArrowRight size={15} /></button></div>
      </article>)}
    </section>
    <footer className={styles.footer}><span>Kako ti se sviđa ovaj pravac?</span><strong>Šest scena. Jedan potpuno novi stil.</strong><small>Kometa ostaje ista. Mijenjamo samo svijet oko nje.</small></footer>

    {(selected || active === -1 || active === -2) && active !== null && <dialog ref={dialog} className={`${styles.dialog} ${active < 0 ? styles.fallingDialog : ""} ${paused ? styles.paused : ""}`} aria-labelledby="loader-concept-title" data-theme={dark ? "dark" : "light"} onCancel={event => { event.preventDefault(); setActive(null); }} onKeyDown={event => { if (event.key === "ArrowRight") { event.preventDefault(); move(1); } if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); } }}>
      {active < 0 ? <>
        {active === -2 ? <MosaicLoader key={previewRun} /> : <FallingCollageLoader />}
        <div className={styles.fallingControls}>{active === -2 && <button type="button" aria-label="Ponovi mozaik" onClick={() => { setPaused(false); setPreviewRun(n => n + 1); }}><RotateCcw size={18} /></button>}<button type="button" aria-label={paused ? "Pokreni kolaž" : "Pauziraj kolaž"} onClick={() => setPaused(!paused)}>{paused ? <Play size={18} /> : <Pause size={18} />}</button><button type="button" aria-label="Zatvori pregled" onClick={() => setActive(null)}><X size={22} /></button></div>
      </> : selected && <>
      <div className={styles.dialogTop}><span>ARTBOARD MOTION LAB <b> / {numbered(active)}</b></span><button type="button" aria-label="Zatvori pregled" onClick={() => setActive(null)}><X size={22} /></button></div>
      <div className={styles.fullPreview}><div className={styles.fullMark} key={selected.kind}><ConceptMark kind={selected.kind} large /></div><span className={styles.eyebrow}>OKRUŽENJE {numbered(active)} · {selected.name}</span></div>
      <div className={styles.dialogBottom}><button type="button" className={styles.round} aria-label="Prethodni dizajn" onClick={() => move(-1)}><ArrowLeft size={20} /></button><div><strong>{numbered(active)} <span>/ {numbered(concepts.length - 1)}</span></strong><button type="button" className={styles.choose} onClick={() => setFavorite(active)}>{favorite === active ? <><Check size={15} />Označen kao favorit</> : "Ovaj mi se sviđa"}</button></div><button type="button" className={styles.round} aria-label="Sljedeći dizajn" onClick={() => move(1)}><ArrowRight size={20} /></button></div>
      </>}
    </dialog>}
  </div>;
}
