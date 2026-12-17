"use client";
import { UiLoader } from "./ui-loader";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { buildPortfolioDocumentPlan } from "@artboard/portfolio-document-plan";
import type { PortfolioCollection, PortfolioProject } from "@/types/api";
import { ApiError } from "@/services/api";
import { commandPortfolioCollections, getPortfolioCatalog, getPortfolioPublishPlan, uploadPortfolioSnapshotCover, type PortfolioCatalog, type PublishPlan } from "@/services/portfolio-collections";
import styles from "./portfolio-collections-workspace.module.css";
import { PortfolioConfirmDialog } from "./portfolio-confirm-dialog";
import { PortfolioFeaturedButton } from "./portfolio-featured-button";

export function CollectionDialog({ title, theme, onClose, children }: { title: string; theme: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const previous = document.body.style.overflow; document.body.style.overflow = "hidden"; ref.current?.showModal(); return () => { ref.current?.close(); document.body.style.overflow = previous; }; }, []);
  return <dialog ref={ref} className={styles.dialog} data-theme={theme} aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className={styles.dialogHeader}><div className={styles.dialogBrand}><img src={`/artboard-logo/ArtBoard-Horizontal-Gradient-Mark-${theme==="dark"?"White":"Black"}-Text.svg`} alt="ArtBoard" width="120" height="26"/><h2>{title}</h2></div><button type="button" className={styles.closeDialog} aria-label="Zatvori" onClick={onClose}>×</button></header>
    <div className={styles.dialogBody}>{children}</div>
  </dialog>;
}

type Dialog = { kind: "create" | "edit" | "picker" | "import" | "publish" | "delete"; id?: string };
export function PortfolioCollectionsWorkspace({ project, onProject, theme, embedded = false, onToggleFeatured, isSaving = false }: { project: PortfolioProject; onProject: (p: PortfolioProject) => void; theme: string; embedded?: boolean; onToggleFeatured?: (id: string) => void; isSaving?: boolean }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const plan = buildPortfolioDocumentPlan(project);
  async function command(payload: Record<string, unknown>) {
    setBusy(true); setError("");
    try { const next = await commandPortfolioCollections(project, payload); onProject(next); return true; }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Izmjena nije sačuvana."); return false; }
    finally { setBusy(false); }
  }
  async function upload(collectionId: string, file: File) {
    setBusy(true); setError("");
    try { onProject(await uploadPortfolioSnapshotCover(project, collectionId, file)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Slika nije sačuvana."); }
    finally { setBusy(false); }
  }
  function order(index: number, direction: number) {
    const ids = (project.collections ?? []).map(c => c.id);
    [ids[index], ids[index + direction]] = [ids[index + direction]!, ids[index]!];
    void command({ action: "reorder", collectionIds: ids });
  }
  const collections = [...(project.collections ?? [])].sort((a, b) => a.orderIndex - b.orderIndex);
  function group(collection: PortfolioCollection | null, index = 0) {
    const works = project.artworks.filter(w => (w.portfolioCollectionId ?? null) === (collection?.id ?? null))
      .sort((a, b) => collection ? (a.collectionOrderIndex ?? a.orderIndex) - (b.collectionOrderIndex ?? b.orderIndex) : a.orderIndex - b.orderIndex);
    const included = collection ? collection.isIncluded : project.includeUncollectedArtworks !== false;
    const selected = works.filter(w => w.isSelected).length;
    const title = collection?.title ?? "Radovi van kolekcija";
    return <section className={styles.card} key={collection?.id ?? "outside"} aria-label={title}>
      <div className={styles.cardHeader}>
        <button className={`${styles.checkbox} ${included ? styles.checked : ""}`} type="button" role="checkbox" aria-checked={included}
          aria-label={`Uključi ${collection ? "kolekciju " : "grupu "}${title} u portfolio`} disabled={busy}
          onClick={() => void command({ action: collection ? "toggle" : "toggleOutside", collectionId: collection?.id, included: !included })}>{included ? <Tick /> : null}</button>
        <div className={styles.copy}><span className={styles.title}>{title}</span>
          {collection?.description ? <CollectionDescription text={collection.description}/> : !collection ? <span className={styles.description}>Radovi koji nisu ni u jednoj kolekciji ovog portfolija.</span> : null}</div>
        <span className={styles.badge}>{included ? `${selected} od ${works.length} u PDF-u` : "Nije u portfoliju"}</span>
        {collection ? <details className={styles.menu}><summary aria-label={`Opcije kolekcije ${title}`}>⋯</summary><div onClick={event => event.currentTarget.parentElement?.removeAttribute("open")}>
          <button disabled={busy} onClick={() => setDialog({ kind: "edit", id: collection.id })}>Uredi kolekciju i radove</button>
          <button disabled={busy || index === 0} onClick={() => order(index, -1)}>Pomjeri kolekciju gore</button>
          <button disabled={busy || index === collections.length - 1} onClick={() => order(index, 1)}>Pomjeri kolekciju dolje</button>
          {!collection.sourceCollectionId ? <button disabled={busy || project.id.startsWith("profile-memory:")} title={project.id.startsWith("profile-memory:") ? "Prvo sačuvaj draft portfolija." : undefined} onClick={() => setDialog({ kind: "publish", id: collection.id })}>Sačuvaj i na profilu</button> : <span className={styles.description}>Povezana sa izvornom kolekcijom</span>}
          <button disabled={busy} onClick={() => setDialog({kind:"delete", id:collection.id})}>Ukloni kolekciju iz portfolija</button>
        </div></details> : null}
      </div>
      {included ? <div className={styles.grid}>{works.map(work => <div className={styles.tileWrap} key={work.id}><button className={`${styles.tile} ${!work.isSelected ? styles.unselected : ""}`} type="button" aria-pressed={work.isSelected}
        aria-label={`${work.isSelected ? "Isključi" : "Izaberi"} rad ${work.title || "Bez naziva"}`} key={work.id} disabled={busy}
        onClick={() => void command({ action: "select", artworkIds: [work.id], selected: !work.isSelected })}>
        <span className={styles.image}><img src={work.imageUrl} alt="" />{work.isSelected ? <span className={styles.selection}><Tick /></span> : null}</span>
        <span className={styles.workTitle}>{work.title || "Bez naziva"}</span>
      </button>{onToggleFeatured && <PortfolioFeaturedButton title={work.title || "Bez naziva"} active={plan.documentSelection.featuredArtworkIds?.includes(work.id) ?? false} disabled={busy || isSaving} onClick={() => onToggleFeatured(work.id)}/>}</div>)}<button className={styles.add} type="button" aria-label="Dodaj radove" disabled={busy} onClick={() => setDialog({ kind: "picker", id: collection?.id })}><span aria-hidden="true">+</span>Dodaj radove</button></div> : null}
    </section>;
  }
  return <div className={styles.workspace}>
    {embedded ? <h2 className={styles.embeddedHeading}>Kolekcije</h2> : <header className={styles.header}><span className={styles.eyebrow}>Korak 2 od 5</span><h1>Izaberi kolekcije i radove</h1>
      <p>Kolekcije povlačimo sa tvog ArtBoard profila. Označi kolekcije i radove koji ulaze u portfolio.</p></header>}
    {error ? <div role="alert" className={styles.error}>{error}{error.includes("promijenjen") ? <p>Osvježi stranicu prije ponovnog pokušaja. Nesačuvane izmjene Podataka prvo sačuvaj ili kopiraj.</p> : null}</div> : null}
    {project.collectionSchemaVersion !== 2 ? <div className={styles.card}><h2>Postojeći draft ostaje sačuvan</h2>
      <p className={styles.description}>Ovaj draft koristi prethodni PDF raspored. Prelazak na Kolekcije kopira njegove sadašnje slike i čuva ručne podatke, izbor i redosljed. Ne osvježava ga sa profila.</p>
      <button className={styles.primary} disabled={busy} onClick={() => {
        void command({ action: "convert", expectedUpdatedAt: project.updatedAt });
      }}>{busy ? "Kopiranje slika…" : "Prebaci ovaj draft na Kolekcije"}</button></div>
      : <><div className={styles.summary}><span>{plan.collectionCount} kolekcije · {plan.artworkCount} radova u PDF-u</span><span className={styles.spacer} />
        <button className={styles.tool} disabled={busy} onClick={() => setDialog({ kind: "create" })}>+ Nova kolekcija</button>
        <button className={styles.tool} disabled={busy} onClick={() => setDialog({ kind: "import" })}>Preuzmi sa profila</button></div>
        {collections.map((c, index) => group(c, index))}{group(null)}</>}
    {dialog?.kind === "delete" ? <PortfolioConfirmDialog title="Ukloni kolekciju iz portfolija?" message="Radovi ostaju u grupi Radovi van kolekcija. Izvorna kolekcija na profilu ostaje sačuvana." confirmLabel="Ukloni kolekciju" busy={busy} onCancel={()=>setDialog(null)} onConfirm={()=>void command({action:"delete",collectionId:dialog.id}).then(ok=>{if(ok)setDialog(null)})} /> : dialog ? <CollectionDialog title={{ create: "Nova portfolio kolekcija", edit: "Uredi portfolio kolekciju", picker: "Dodaj postojeće radove", import: "Preuzmi kolekcije sa profila", publish: "Sačuvaj i na profilu" }[dialog.kind]} theme={theme} onClose={() => { if (!busy) setDialog(null); }}>
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {dialog.kind === "create" || dialog.kind === "edit" ? <CollectionForm key={dialog.id ?? "new"} project={project} collection={collections.find(c => c.id === dialog.id)} busy={busy}
        onSubmit={async payload => { if (await command(payload)) setDialog(null); }} onCommand={command} onUpload={upload} />
        : dialog.kind === "publish" ? <PublishCollection project={project} collectionId={dialog.id!} busy={busy} onSubmit={async payload => { if (await command(payload)) setDialog(null); }} />
        : <ProfilePicker project={project} collectionId={dialog.id ?? null} mode={dialog.kind} busy={busy} onSubmit={async payload => { if (await command(payload)) setDialog(null); }} />}
    </CollectionDialog> : null}
  </div>;
}

function Tick() { return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.2 4.2L19 7" /></svg>; }

function CollectionDescription({text}:{text:string}) {
  const [expanded,setExpanded]=useState(false),id=useId();
  return <button className={styles.descriptionToggle} type="button" aria-expanded={expanded} aria-controls={id} aria-label={expanded?"Skrati opis kolekcije":"Prikaži puni opis kolekcije"} onClick={()=>setExpanded(value=>!value)}><span id={id} className={styles.description} data-expanded={expanded} title={text}>{text}</span></button>;
}

function normalized(value: string) { return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase(); }
function CollectionForm({ project, collection, busy, onSubmit, onCommand, onUpload }: { project: PortfolioProject; collection?: PortfolioCollection; busy: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>; onCommand: (payload: Record<string, unknown>) => Promise<boolean>; onUpload: (id: string, file: File) => Promise<void> }) {
  const [title, setTitle] = useState(collection?.title ?? ""), [description, setDescription] = useState(collection?.description ?? ""), [year, setYear] = useState(collection?.year ?? "");
  const [cover, setCover] = useState("keep"), [destination, setDestination] = useState<Record<string, string>>({});
  const [query, setQuery] = useState(""), [allGroups, setAllGroups] = useState(false);
  const groups = [...(project.collections ?? []).map(c => ({ id: c.id, title: c.title })), { id: null, title: "Radovi van kolekcija" }];
  const currentImage = collection?.coverImageUrl || project.artworks.find(w => w.portfolioCollectionId === collection?.id)?.imageUrl;
  return <form className={styles.dialogForm} onSubmit={event => { event.preventDefault(); void onSubmit({ action: collection ? "update" : "create", collectionId: collection?.id,
      title, description, year, ...(cover === "keep" ? {} : { coverArtworkId: cover === "none" ? null : cover }) }); }}>
    <div className={styles.dialogScroll}><div className={styles.collectionFields}>
      <label className={styles.field}>Naziv kolekcije<input className={styles.input} required maxLength={160} value={title} disabled={busy} onChange={e => setTitle(e.target.value)} /></label>
      <label className={styles.field}>Godina<input className={styles.input} maxLength={40} value={year} disabled={busy} onChange={e => setYear(e.target.value)} /></label>
      <label className={styles.field}>Opis<textarea className={styles.input} maxLength={4000} rows={4} value={description} disabled={busy} onChange={e => setDescription(e.target.value)} /><small aria-hidden="true">{description.length}/4000 znakova</small></label>
    </div>
    {collection ? <><h3>Naslovna slika</h3><div className={styles.coverGallery} role="group" aria-label="Izbor naslovne slike kolekcije">
      <button type="button" aria-pressed={cover === "keep"} disabled={busy} onClick={() => setCover("keep")} className={styles.coverTile}>{currentImage ? <img src={currentImage} alt="" /> : <span>—</span>}<span>Sadašnja slika</span></button>
      <button type="button" aria-pressed={cover === "none"} disabled={busy} onClick={() => setCover("none")} className={styles.coverTile}><span>—</span><span>Bez slike</span></button>
      {project.artworks.map(w => <button key={w.id} type="button" aria-pressed={cover === w.id} disabled={busy} onClick={() => setCover(w.id)} className={styles.coverTile}><img src={w.imageUrl} alt="" loading="lazy" /><span>{w.title || "Bez naziva"}</span></button>)}
    </div><label className={styles.field}>Dodaj novu naslovnu sliku<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp,image/avif" onChange={event => { const input = event.currentTarget; const file = input.files?.[0]; if (file) void onUpload(collection.id, file).then(() => { setCover("keep"); input.value = ""; }); }} /></label>
      <div className={styles.groupToolbar}><h3>Radovi po kolekcijama</h3><label><input type="checkbox" checked={allGroups} onChange={e => setAllGroups(e.target.checked)} /> Prikaži sve kolekcije</label></div>
      <label className={styles.field}>Pretraži radove<input className={styles.input} type="search" placeholder="Naziv rada, tehnika, godina…" value={query} onChange={e => setQuery(e.target.value)} /></label>
      {groups.filter(g => allGroups || g.id === collection.id).map(group => {
        const works = project.artworks.filter(w => (w.portfolioCollectionId ?? null) === group.id).sort((a,b) => (a.collectionOrderIndex ?? a.orderIndex) - (b.collectionOrderIndex ?? b.orderIndex));
        const visible = works.filter(w => normalized([w.title,w.technique,w.year].join(" ")).includes(normalized(query)));
        return <section key={group.id ?? "outside"} aria-label={`Radovi: ${group.title}`}><h4>{group.title} · {visible.length}</h4><ul className={styles.list}>{visible.map(work => {
          const index = works.findIndex(w => w.id === work.id);return <li className={styles.row} key={work.id}>
            <img src={work.imageUrl} alt="" /><span className={styles.rowTitle}>{work.title || "Bez naziva"}</span>
            {[-1, 1].map(direction => <button className={styles.secondary} type="button" key={direction} aria-label={`Pomjeri ${work.title || "rad"} ${direction < 0 ? "gore" : "dolje"}`}
              disabled={busy || index + direction < 0 || index + direction >= works.length} onClick={() => { const ids = works.map(w => w.id); [ids[index], ids[index + direction]] = [ids[index + direction]!, ids[index]!]; void onCommand({ action: "reorderWorks", collectionId: group.id, artworkIds: ids }); }}>{direction < 0 ? "↑" : "↓"}</button>)}
            <select className={styles.input} aria-label={`Odredište rada ${work.title || "Bez naziva"}`} value={destination[work.id] ?? group.id ?? "outside"} disabled={busy} onChange={event => setDestination({ ...destination, [work.id]: event.target.value })}>
              {groups.map(g => <option key={g.id ?? "outside"} value={g.id ?? "outside"}>{g.title}</option>)}</select>
            <button className={styles.secondary} type="button" disabled={busy || !destination[work.id] || destination[work.id] === (group.id ?? "outside")} onClick={() => void onCommand({ action: "move", artworkIds: [work.id], collectionId: destination[work.id] === "outside" ? null : destination[work.id] })}>Premjesti</button>
          </li>;
        })}</ul></section>;
      })}</> : null}
    </div><footer className={styles.dialogFooter}><span>{collection ? "Izmjene važe za ovaj portfolio." : "Nova kolekcija u ovom portfoliju."}</span><button className={styles.primary} type="submit" disabled={busy}>{busy ? "Čuvanje…" : "Sačuvaj kolekciju"}</button></footer>
  </form>;
}

function ProfilePicker({ project, collectionId, mode, busy, onSubmit }: { project: PortfolioProject; collectionId: string | null; mode: "picker" | "import"; busy: boolean; onSubmit: (payload: Record<string, unknown>) => Promise<void> }) {
  const [catalog, setCatalog] = useState<PortfolioCatalog | null>(null), [selected, setSelected] = useState<string[]>([]), [error, setError] = useState(""), [query, setQuery] = useState("");
  useEffect(() => { let active = true; getPortfolioCatalog(project.id).then(data => { if (active) setCatalog(data); }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Izbor nije dostupan."); }); return () => { active = false; }; }, [project.id]);
  if (error) return <p role="alert" className={styles.error}>{error}</p>;
  if (!catalog) return <UiLoader label="Učitavamo radove i kolekcije" />;
  const items = mode === "import" ? catalog.collections : catalog.artworks;
  const originals = mode === "import" ? catalog.collections.filter(c => selected.includes(c.id)).flatMap(c => c.members) : selected;
  const moves = project.artworks.filter(w => w.sourceArtworkId && originals.includes(w.sourceArtworkId) && (mode === "import"
    ? project.collections?.find(c => c.id === w.portfolioCollectionId)?.sourceCollectionId !== catalog.artworks.find(item => item.id === w.sourceArtworkId)?.artistCollectionId
    : (w.portfolioCollectionId ?? null) !== collectionId));
  const target = project.collections?.find(c => c.id === collectionId)?.title ?? "Radovi van kolekcija";
  const groupNames = [{id: null, title: "Radovi van kolekcija"}, ...catalog.collections.map(c => ({id:c.id,title:c.title}))];
  const visible = items.filter(item => normalized(item.title || "Bez naziva").includes(normalized(query)));
  return <form className={styles.dialogForm} onSubmit={event => { event.preventDefault();void onSubmit({ action: mode === "import" ? "import" : "addWorks", collectionId, sourceVersion: catalog.version,
      ...(mode === "import" ? { collectionIds: selected } : { artworkIds: selected }), confirmedMoves: moves.map(w => w.id) }); }}>
    <div className={styles.pickerSearch}><label className={styles.field}>Pretraži {mode === "import" ? "kolekcije" : "radove"}<input autoFocus className={styles.input} type="search" placeholder="Upiši naziv…" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <p className={styles.description}>{mode === "import" ? "Izaberi kolekcije sa svog profila." : `Dodaješ radove u: ${target}. Isključeni rad možeš ponovo dodati.`}</p></div>
    <div className={styles.dialogScroll}>{visible.length === 0 ? <p>Nema rezultata.</p> : null}
    {(mode === "import" ? [{id:null,title:"Kolekcije"}] : groupNames).map(group => {
      const members = visible.filter(item => mode === "import" || ("artistCollectionId" in item && item.artistCollectionId === group.id));if(!members.length)return null;
      return <section className={styles.pickerGroup} key={group.id ?? "outside"} aria-label={group.title}><h3>{group.title}</h3><div className={styles.pickerGrid}>{members.map(item => {
        const existing = project.artworks.find(w => w.sourceArtworkId === item.id);
        const included = existing?.isSelected && (existing.portfolioCollectionId ? project.collections?.some(c => c.id === existing.portfolioCollectionId && c.isIncluded) : project.includeUncollectedArtworks !== false);
        const here = mode === "picker" && included && (existing?.portfolioCollectionId ?? null) === collectionId;
        const image = "imageUrl" in item ? item.imageUrl : catalog.artworks.find(w => "members" in item && item.members.includes(w.id))?.imageUrl;
        return <label className={`${styles.pickerLabel} ${selected.includes(item.id) || here ? styles.pickerSelected : ""}`} key={item.id}>
          <input type="checkbox" disabled={busy || Boolean(here)} checked={Boolean(here) || selected.includes(item.id)} onChange={() => setSelected(selected.includes(item.id) ? selected.filter(id => id !== item.id) : [...selected,item.id])} />
          {image ? <img src={image} alt="" loading="lazy" /> : null}<span><strong>{item.title || "Bez naziva"}</strong><small>{"members" in item ? `${item.members.length} radova` : here ? "U ovoj kolekciji" : included ? `U kolekciji: ${project.collections?.find(c => c.id === existing?.portfolioCollectionId)?.title ?? "Van kolekcija"}` : "Dostupan za dodavanje"}</small></span>
        </label>;
      })}</div></section>;
    })}</div><footer className={styles.dialogFooter}><span>{selected.length} izabrano{moves.length ? ` ? ${moves.length} radova biće premje?teno u „${target}”.` : ""}</span>
      <button className={styles.primary} disabled={busy || !selected.length} type="submit">{busy ? "Dodavanje…" : mode === "import" ? "Preuzmi izabrane kolekcije" : moves.length ? "Dodaj i premjesti izabrane radove" : "Dodaj izabrane radove"}</button></footer>
  </form>;
}

function PublishCollection({ project, collectionId, busy, onSubmit }: { project: PortfolioProject; collectionId: string; busy: boolean; onSubmit: (payload: Record<string, unknown>) => Promise<void> }) {
  const [plan, setPlan] = useState<PublishPlan | null>(null), [confirmed, setConfirmed] = useState(false), [error, setError] = useState("");
  useEffect(() => { let active = true; getPortfolioPublishPlan(project.id, collectionId).then(p => { if (active) setPlan(p); }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Plan nije dostupan."); }); return () => { active = false; }; }, [project.id, collectionId]);
  if (error) return <p role="alert">{error}</p>;
  if (!plan) return <UiLoader label="Provjeravamo profil" detail="Pripremamo pregled kolekcije prije objavljivanja." />;
  return <div className={styles.dialogForm}><p>Na profilu će biti kreirana kolekcija „{plan.title}”. Portfolio ostaje nezavisan. Prenosi se članstvo svih njenih radova, nezavisno od PDF checkboxova.</p>
    {plan.alreadyPublished ? <p>Kolekcija je već povezana sa profilom. Ponovno objavljivanje nije automatska sinhronizacija.</p> : null}
    {plan.unsupported.length ? <div className={styles.error}>Ovi radovi nemaju postojeći izvor na tvom profilu i ne mogu se automatski objaviti:<ul>{plan.unsupported.map(w => <li key={w.id}>{w.title || "Bez naziva"}</li>)}</ul></div> : null}
    {plan.moves.length ? <><ul className={styles.list}>{plan.moves.map(move => <li key={move.artworkId}><strong>{move.title || "Bez naziva"}</strong><br />{move.from} → {move.to}</li>)}</ul>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Potvrđujem sva navedena premještanja na profilu.</label></> : null}
    <button className={styles.primary} disabled={busy || plan.alreadyPublished || Boolean(plan.unsupported.length) || (Boolean(plan.moves.length) && !confirmed)} onClick={() => void onSubmit({ action: "publish", collectionId,
      expectedRevision: plan.revision, sourceVersion: plan.sourceVersion, confirmedMoves: plan.moves.map(move => move.artworkId) })}>Sačuvaj i na profilu</button>
  </div>;
}
