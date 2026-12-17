"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Moon, Sun, UserRound } from "lucide-react";
import { buildPortfolioDocumentPlan, getDocumentSelection, getMinimalDesign, MINIMAL_COVERS, parseMinimalDesign, type DocumentSection, type MinimalDesign } from "@artboard/portfolio-document-plan";
import type { PortfolioArtwork, PortfolioProject } from "@/types/api";
import { backendPortfolioEditorAdapter } from "@/lib/portfolio-editor-adapter";
import type { GuestPortfolioMemoryAdapter } from "@/lib/guest-portfolio-memory";
import { editorRequest } from "@/lib/portfolio-profile-memory";
import { guestMemoryLivePreview } from "@/lib/portfolio-guest-transport";
import { getPortfolioPreview, openPortfolioPreview, persistPortfolioPreview, returnPortfolioPreview, type PreviewSession } from "@/lib/portfolio-preview-session";
import { useAccountTheme } from "@/lib/use-account-theme";
import { UiLoader } from "./ui-loader";
import {PortfolioPreviewImage} from "./portfolio-preview-image";
import { PortfolioCoverOption } from "./portfolio-cover-option";
import { PortfolioFeaturedButton } from "./portfolio-featured-button";
import { toggleFeaturedArtwork } from "@/lib/portfolio-featured-artworks";
import {cachedPreview,cachePreview,forgetPreview,parsePreviewDocument,type PreviewDocument} from "@/lib/portfolio-preview-pages";
import styles from "./portfolio-detailed-preview.module.css";
import { portfolioStylePresets, recommendedPortfolioCover } from "@/lib/portfolio-style-presets";

type PrintStyle = NonNullable<MinimalDesign["style"]>;
export const detailedStyles = portfolioStylePresets;
const coverNames = { A: "Velika slika", B: "Ime gore", C: "Centrirano", D: "Portret", E: "Vertikalno", F: "QR kartica", G: "Magazin" };
type Screen = PreviewDocument;
export function withDetailedDesign(project: PortfolioProject, patch: Partial<MinimalDesign>): PortfolioProject {
  const previous = getMinimalDesign(project), changedStyle = patch.style && patch.style !== (previous.style ?? "MINIMAL");
  return { ...project, template: "INSTITUTIONAL_MINIMAL", designConfig: { ...project.designConfig!, mode: "PRESET", pages: Object.fromEntries(["cover","profile","collection","artwork","contact"].map(k=>[k,"INSTITUTIONAL_MINIMAL"])) as any, footer: "MINIMAL", minimal: { ...previous, ...(changedStyle ? { cover: recommendedPortfolioCover(patch.style) } : {}), ...patch } } };
}
export function toggleDetailedWork(project: PortfolioProject, id: string): PortfolioProject {
  const work = project.artworks.find(w => w.id === id); if (!work) return project;
  const group = project.artworks.filter(w => (w.portfolioCollectionId ?? null) === (work.portfolioCollectionId ?? null) && w.id !== id && w.isSelected)
    .sort((a,b)=>(work.portfolioCollectionId ? (a.collectionOrderIndex ?? a.orderIndex)-(b.collectionOrderIndex ?? b.orderIndex) : a.orderIndex-b.orderIndex));
  if (!work.isSelected) group.push(work);
  const ranks = new Map(group.map((w,i)=>[w.id,i]));
  return { ...project, artworks: project.artworks.map(w=>w.id === id || ranks.has(w.id) ? { ...w, isSelected: w.id === id ? !w.isSelected : w.isSelected,
    ...(ranks.has(w.id) ? { orderIndex: work.portfolioCollectionId ? w.orderIndex : ranks.get(w.id)!, collectionOrderIndex: ranks.get(w.id)! } : {}) } : w) };
}
function documentKey(project: PortfolioProject) {
  return JSON.stringify({ ...project, previewAccess: project.access?.reason }, (key,value)=>["access","counts","versions","payments","artistAccount","sourceArtist","revision","updatedAt","createdAt"].includes(key) ? undefined : value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))) : value);
}

export function PortfolioDetailedPreview({ id, project: savedProject, initialTheme = "light", viewerId }: { id: string; project?: PortfolioProject; initialTheme?: "light" | "dark"; viewerId?: string }) {
  const router = useRouter();
  const [entry, setEntry] = useState<PreviewSession | null>(null), [missing, setMissing] = useState(false);
  useEffect(() => {
    let current = getPortfolioPreview(id);
    if (!current && savedProject) { openPortfolioPreview(savedProject, backendPortfolioEditorAdapter, "export", initialTheme); current = getPortfolioPreview(id); }
    if (current && (!viewerId || current.project.artistAccountId === viewerId)) setEntry(current); else setMissing(true);
  }, [id, savedProject, initialTheme, viewerId]);
  if (!entry) return <div className={styles.empty}>{missing ? <><h1>Privremeni pregled nije dostupan</h1><p>Otvori detaljni pregled iz svog Portfolio Buildera.</p><a href={id.startsWith("guest-memory:") ? "/portfolio-builder/new" : id.startsWith("profile-memory:") ? "/portfolio-builder/from-profile" : `/portfolio-builder/${id}`}>Nazad u Builder</a></> : <UiLoader label="Otvaramo detaljni pregled" />}</div>;
  return <DetailedDocument entry={entry} navigate={url=>router.push(url)} />;
}

function DetailedDocument({ entry, navigate }: { entry: PreviewSession; navigate: (url: string)=>void }) {
  const [project, setProject] = useState(()=>withDetailedDesign(entry.project, {style:getMinimalDesign(entry.project).style ?? "MINIMAL"})), [tab, setTab] = useState<"pages" | "styles">("pages"), [qr, setQr] = useState(getMinimalDesign(entry.project).qrUrl ?? entry.project.artboardProfileUrl ?? entry.project.websiteUrl ?? "");
  const [error, setError] = useState(""), [qrError, setQrError] = useState(""), [busy, setBusy] = useState(false), [saving, setSaving] = useState(false), [retry, setRetry] = useState(0);
  const [failedReturn, setFailedReturn] = useState<boolean | null>(null);
  const [saveFailure,setSaveFailure]=useState("");
  const { theme, changeTheme, error: themeError } = useAccountTheme(entry.theme, Boolean(project.artistAccountId));
  const [previews, setPreviews] = useState<Partial<Record<PrintStyle, { key: string; screen: Screen }>>>({});
  const queue = useRef<Promise<void>>(Promise.resolve()), alive = useRef(true), controller = useRef<AbortController | null>(null);
  const latest = useRef(project); latest.current = project;
  useEffect(() => { alive.current = true; return () => { alive.current = false; controller.current?.abort(); }; }, []);
  const minimal = getMinimalDesign(project), style = minimal.style ?? "MINIMAL", selectedStyle = detailedStyles.find(s=>s.id===style)!;
  const key = documentKey(project), plan = buildPortfolioDocumentPlan(project), selection = getDocumentSelection(project);
  const current = previews[style], exact = current?.key === key, screen = current?.screen;
  const marked = screen?.watermarked ?? true;
  const cvCount = exact && screen?.pageKinds ? screen.pageKinds.filter(k=>k==="cv").length : null;
  const count = exact ? screen!.pageCount : null;
  const hasCv = buildPortfolioDocumentPlan({ ...project, includeCv: true, documentSelection: { ...selection, sections: { ...selection.sections, cv: true } } }).pages.some(p=>p.kind==="cv");
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      queue.current = queue.current.catch(()=>{}).then(async () => {
        if (!active || !alive.current) return;
        const requested = tab === "styles" ? [style, ...detailedStyles.map(s=>s.id).filter(s=>s!==style)] : [style];
        setBusy(true); setError("");
        for (const selected of requested) {
          if (!active || !alive.current) break;
          const variant = withDetailedDesign(project, { style: selected }), variantKey = documentKey(variant);
          const cached = cachedPreview(`detail:${variantKey}`);
          if (cached) { setPreviews(v=>({ ...v, [selected]: { key: variantKey, screen: cached } })); continue; }
          try {
            if (!buildPortfolioDocumentPlan(variant).pages.length) throw Error("Izaberi najmanje jednu stranu sa sadržajem.");
            const abort = new AbortController(); controller.current = abort;
            const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(60_000)]);
            const render = () => entry.adapter.kind === "guest-memory" ? guestMemoryLivePreview(variant, {}, entry.adapter as GuestPortfolioMemoryAdapter, signal, true) : editorRequest("detailed-preview", variant, signal);
            let response: Response | undefined;
            for (let attempt=0;attempt<3;attempt++) {
              try { response = await render(); }
              catch (failure) { if (attempt===2 || signal.aborted || !(failure instanceof Error && /previše|trenutno obrađuje/i.test(failure.message))) throw failure; }
              if (response?.ok || (response && ![429,503].includes(response.status))) break;
              if (attempt<2) await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
              signal.throwIfAborted();
            }
            if (!response) throw Error("Pregled se trenutno obrađuje. Pokušaj ponovo.");
            if (!response.ok) { const value = await response.json().catch(()=>null); throw Error(typeof value?.message === "string" ? value.message : "Pregled trenutno nije dostupan."); }
            const raw = await response.text(); if (raw.length > 3_600_000) throw Error("Pregled je prevelik.");
            const result = parsePreviewDocument(JSON.parse(raw));
            if (!alive.current) return;
            cachePreview(`detail:${variantKey}`,result);
            if (active) setPreviews(v=>({ ...v, [selected]: { key: variantKey, screen: result } }));
          } catch (failure) { if (active && alive.current) { setError(failure instanceof Error ? failure.message : "Pregled nije dostupan."); break; } }
        }
        if (active && alive.current) setBusy(false);
      });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  // Serial queue prevents six style renders from competing with each other.
  }, [key, style, tab, retry, entry]);
  function refreshPreview(){forgetPreview();setRetry(n=>n+1);}
  useEffect(()=>{const expires=screen?.expiresAt;if(!expires)return;const timer=setTimeout(()=>{forgetPreview();setRetry(n=>n+1);},Math.max(0,expires-Date.now()-100));return()=>clearTimeout(timer);},[screen?.expiresAt]);

  function design(patch: Partial<MinimalDesign>) { setProject(p=>withDetailedDesign(p,patch)); }
  function qrValue(value: string) {
    setQr(value);
    try { parseMinimalDesign({ ...minimal, qrUrl: value }); setQrError(""); design({ qrUrl: value }); }
    catch { setQrError("Unesi potpun link, npr. https://art-board.me/umjetnik/ime."); }
  }
  function toggleSection(section: DocumentSection) {
    const s=getDocumentSelection(project), enabled=!s.sections[section], sections={ ...s.sections, [section]: enabled };
    if (!Object.values(sections).some(Boolean)) { setError("Uključi najmanje jednu stranu portfolija."); return; }
    setProject(p=>({ ...p, includeCv: section==="cv" ? enabled : p.includeCv, documentSelection: { ...s, scope: "PORTFOLIO", sections } }));
  }
  async function back(exportStep = false) {
    if (saving) return; if (qrError) { setError("Ispravi QR link prije povratka u Builder."); return; }
    setSaving(true);setSaveFailure("");setError("");
    try { const next = await persistPortfolioPreview(entry, latest.current); entry.theme = theme; navigate(returnPortfolioPreview(entry, next, exportStep)); }
    catch (failure) { setSaveFailure(failure instanceof Error ? failure.message : "Izmjene nijesu sačuvane. Pokušaj ponovo."); setSaving(false); setFailedReturn(exportStep); }
  }
  function thumbnails(works: PortfolioArtwork[], group: string) {
    const sorted = [...works].sort((a,b)=>group==="outside" ? a.orderIndex-b.orderIndex : (a.collectionOrderIndex ?? a.orderIndex)-(b.collectionOrderIndex ?? b.orderIndex));
    const chosen = sorted.filter(w=>w.isSelected);
    return <div className={styles.thumbnails}>{works.map((work,index)=><div className={styles.thumbnailTile} key={work.id}><button className={styles.workChoice} type="button" aria-pressed={work.isSelected} aria-label={`${work.isSelected ? "Ukloni" : "Uključi"} rad: ${work.title || `Rad ${index+1}`}`} onClick={()=>setProject(p=>toggleDetailedWork(p,work.id))}>
      <img src={work.imageUrl} alt={work.title || `Rad ${index+1}`} loading="lazy" /><span>{work.isSelected ? chosen.findIndex(w=>w.id===work.id)+1 : ""}</span>
    </button><PortfolioFeaturedButton title={work.title || `Rad ${index+1}`} active={selection.featuredArtworkIds?.includes(work.id) ?? false} disabled={saving} onClick={()=>setProject(p=>({ ...p, documentSelection: toggleFeaturedArtwork(p,work.id) }))}/></div>)}</div>;
  }
  const outside = project.artworks.filter(w=>project.collectionSchemaVersion!==2 || !w.portfolioCollectionId);
  const sections: { key: DocumentSection; label: string }[] = [{key:"profile",label:"Profil"},{key:"featured",label:"Izdvojeni radovi"},{key:"artworks",label:`Radovi pojedinačno (${plan.artworkCount})`},{key:"collections",label:"Kolekcije (uvodna + izabrani radovi)"},{key:"cv",label:`CV${!hasCv ? " (nema unosa)" : cvCount!==null ? ` (${cvCount} ${cvCount>=2&&cvCount<=4 ? "strane" : "strana"})` : ""}`},{key:"contact",label:"Kontakt i QR kod"}];
  return <main className={styles.root} data-theme={theme}>
    <header className={styles.header}>
      <div className={styles.brand}><img src={`/artboard-logo/ArtBoard-Horizontal-Gradient-Mark-${theme==="dark" ? "White" : "Black"}-Text.svg`} alt="ArtBoard" width="120" height="26" /><span /><strong>Detaljni pregled</strong></div>
      <button className={styles.back} onClick={()=>void back()} disabled={saving} type="button"><ArrowLeft size={15} /> Nazad u Builder</button>
      <button className={styles.generate} onClick={()=>void back(true)} disabled={saving} type="button">{saving ? "Čuvamo izmjene…" : "Generiši portfolio PDF"}</button>
      <div className={styles.theme}><button type="button" onClick={()=>changeTheme("light")} aria-label="Svijetla tema" aria-pressed={theme==="light"}><Sun size={17}/></button><button type="button" onClick={()=>changeTheme("dark")} aria-label="Tamna tema" aria-pressed={theme==="dark"}><Moon size={17}/></button></div>
    </header>
    <div className={styles.layout}>
      <aside className={styles.sidebar} aria-label="Podešavanja detaljnog pregleda" data-lenis-prevent>
        <section><h1>Pregled portfolija</h1><p>Ovako izgleda tvoj PDF{screen ? marked ? ", sa ArtBoard vodenim žigom" : ", bez vodenog žiga" : ""}. Ovdje biraš stil, naslovnu stranu, strane i radove, a tekst uređuješ u builderu.</p></section>
        <section><h2>Profil</h2><div className={styles.profile}>{project.profileImageUrl ? <img src={project.profileImageUrl} alt=""/> : <span><UserRound size={24}/></span>}<strong>{project.artistName || "Tvoj portfolio"}</strong></div></section>
        <section><h2>Stil</h2><div className={styles.styleGrid}>{detailedStyles.map(s=><button type="button" key={s.id} aria-pressed={style===s.id} onClick={()=>design({style:s.id})}>{s.label}</button>)}</div></section>
        <section><h2>Naslovna strana</h2><p className={styles.coverHelp}>Naslovna strana {minimal.cover} · {coverNames[minimal.cover]}. Preporuka za stil {selectedStyle.label}: {selectedStyle.recommended}.</p><div className={styles.covers}>{MINIMAL_COVERS.map(cover=><PortfolioCoverOption key={cover} cover={cover} name={coverNames[cover]} selected={minimal.cover===cover} project={project} printStyle={style} onChoose={()=>design({cover})}/>)}</div></section>
        <section><h2>Ime na naslovnoj strani</h2><div className={styles.nameGrid}>{(["BOLD","MIXED"] as const).map(value=><button type="button" key={value} aria-pressed={(minimal.nameStyle ?? (["MINIMAL","EDITORIAL"].includes(style)?"MIXED":"BOLD"))===value} onClick={()=>design({nameStyle:value})}>{value==="BOLD" ? "Podebljano" : "Podebljano + obično"}</button>)}</div></section>
        <section><h2>Strane</h2><div className={styles.checks}>{sections.map(s=><label key={s.key}><span>{s.label}</span><input type="checkbox" checked={selection.scope==="CV" ? s.key==="cv" && project.includeCv : selection.sections[s.key]} onChange={()=>toggleSection(s.key)}/></label>)}</div></section>
        <section><h2>Radovi</h2>{outside.length ? thumbnails(outside,"outside") : <p>{project.artworks.length ? "Radovi su raspoređeni u kolekcije ispod." : "Nema dodatih radova."} Nove radove dodaješ u Builderu.</p>}<p className={styles.helper}>Redoslijed izbora je redoslijed u PDF-u. Zvjezdicom biraš radove za galeriju „Izdvojeni radovi”.</p></section>
        <section><h2>Kolekcije</h2>{(project.collections??[]).length ? [...project.collections!].sort((a,b)=>a.orderIndex-b.orderIndex).map(c=><div className={styles.collection} key={c.id}><h3>{c.title}{!c.isIncluded && " · isključena u Builderu"}</h3>{thumbnails(project.artworks.filter(w=>w.portfolioCollectionId===c.id),c.id)}</div>) : <p>Nema kolekcija u ovom portfoliju.</p>}<p className={styles.helper}>Prva tri rada čine mozaik na uvodnoj strani kolekcije, a svaki izabrani rad dobija svoju stranu. Kolekcije uređuješ u koraku Radovi i kolekcije.</p></section>
        <section><h2><label htmlFor="detailed-qr">QR kod</label></h2><input className={styles.url} id="detailed-qr" type="url" value={qr} onChange={e=>qrValue(e.target.value)} placeholder="https://art-board.me/umjetnik/ime" maxLength={500} aria-invalid={!!qrError} aria-describedby={qrError ? "detailed-qr-error" : undefined}/>{qrError && <p id="detailed-qr-error" className={styles.error}>{qrError}</p>}</section>
        <section className={styles.notes}><p>{screen ? marked ? "Pregled ima ArtBoard vodeni žig. " : "Premium pregled je bez vodenog žiga. " : ""}PDF generišeš u builderu, u koraku Izvoz.</p><p>{entry.adapter.kind==="guest-memory" ? "Izbor ostaje u ovoj privremenoj sesiji. Za trajno čuvanje koristi nalog." : "Izbor stila, naslovne strane, strana i radova čuva se u draftu pri povratku u Builder."}</p></section>
      </aside>
      <div className={styles.preview} data-lenis-prevent>
        <div className={styles.tabs} role="tablist" aria-label="Prikaz portfolija">{(["pages","styles"] as const).map(value=><button type="button" role="tab" id={`detailed-tab-${value}`} aria-controls={`detailed-panel-${value}`} aria-selected={tab===value} tabIndex={tab===value?0:-1} key={value} onClick={()=>setTab(value)} onKeyDown={event=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(event.key)){event.preventDefault();const next=event.key==="Home"?"pages":event.key==="End"?"styles":value==="pages"?"styles":"pages";setTab(next);document.getElementById(`detailed-tab-${next}`)?.focus();}}}>{value==="pages" ? "Strane" : "Svi stilovi"}</button>)}</div>
        <div className={styles.status}><span><i/>{screen ? marked ? "Pregled sa vodenim žigom" : "Pregled bez vodenog žiga" : "PDF pregled"}</span><b>{selectedStyle.label}</b><b>{minimal.cover}</b><b>{project.pageFormat==="US_LETTER"?"Letter":"A4"}</b><b>{count===null ? busy ? "Ažuriramo…" : "Pripremamo…" : `${count} strana`}</b></div>
        <p className={styles.hint}>Izaberi stil i naslovnu stranu. Tekst i podatke uređuješ u builderu.</p>
        {(saveFailure||error||themeError) && <div className={styles.error} role="alert">{saveFailure||error||themeError}<button type="button" onClick={()=>failedReturn!==null ? void back(failedReturn) : setRetry(n=>n+1)}>Pokušaj ponovo</button>{failedReturn!==null && <button type="button" onClick={()=>{entry.saveFailed=true;entry.theme=theme;navigate(returnPortfolioPreview(entry,{...latest.current,revision:entry.baseline.revision},failedReturn));}}>Nazad sa nesačuvanim izmjenama</button>}</div>}
        <p className={styles.progress} aria-live="polite">{busy ? "Osvježavamo PDF pregled…" : saving ? "Čuvamo izmjene…" : ""}</p>
        {tab==="pages" ? <div className={styles.pages} id="detailed-panel-pages" role="tabpanel" aria-labelledby="detailed-tab-pages" aria-busy={busy}>{screen ? screen.pages.map((p,i)=><PortfolioPreviewImage page={p} alt={`PDF strana ${i+1} ${screen.watermarked ? "sa ArtBoard vodenim žigom" : "bez vodenog žiga"}`} key={p.src} onExpired={refreshPreview}/>) : !error && <UiLoader label="Pripremamo stranice portfolija"/>}</div> :
          <div className={styles.allStyles} id="detailed-panel-styles" role="tabpanel" aria-labelledby="detailed-tab-styles" aria-busy={busy}>{detailedStyles.map(s=>{const variantKey=documentKey(withDetailedDesign(project,{style:s.id})), result=previews[s.id];return <section key={s.id}><div className={styles.styleHeading}><div><h2>{s.label}</h2><p>{s.description}</p></div><button type="button" aria-pressed={style===s.id} onClick={()=>design({style:s.id})}>{style===s.id?"Izabran":"Izaberi stil"}</button></div><div className={styles.gallery} aria-label={`PDF galerija: ${s.label}`} tabIndex={0} data-selected={style===s.id} data-lenis-prevent>{result ? result.screen.pages.map((p,i)=><PortfolioPreviewImage key={p.src} page={p} alt={`${s.label} · PDF strana ${i+1} ${result.screen.watermarked ? "sa vodenim žigom" : "bez vodenog žiga"}`} onExpired={refreshPreview}/>) : <p>Pripremamo prikaz stila…</p>}{result && result.key!==variantKey && <span className={styles.galleryUpdating}>Ažuriramo…</span>}</div></section>})}</div>}
      </div>
    </div>
  </main>;
}
