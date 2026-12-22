"use client";
import { useEffect, useRef, useState } from 'react';
import { Camera, CreditCard, FileText, ImageIcon, Layers, LayoutGrid, Link2, QrCode, UserRound } from 'lucide-react';
import type { ArtistInspection, InspectionDraft, InspectionItem } from '@/lib/artist-inspection';
import { ArtistDashboardOverview } from './artist-dashboard-overview';
import { ArtistInspectionBanner } from './artist-inspection-banner';
import { ArtistArtworkGallery } from './artist-artwork-gallery';
import { subscriptionDate, subscriptionMoney } from '@/lib/subscription-overview';
import { dashboardCompletion } from '@/lib/artist-dashboard';
import { UiLoader } from './ui-loader';
import reference from './artist-dashboard-reference.module.css';
import styles from './artist-inspection.module.css';

const tabs=[['overview','Pregled',LayoutGrid],['profile','Profil',UserRound],['links','Linkovi',Link2],['artworks','Radovi',ImageIcon],['collections','Kolekcije',Layers],['portfolio','Portfolio',FileText],['generator','Generator',Camera],['qr','QR vizit karte',QrCode],['subscription','Pretplata',CreditCard]] as const;
type Tab=typeof tabs[number][0];
type ProjectDetail={cv:Array<{title:string;items:string[]}>;design:{style?:string;cover:string};title:string;biography:string|null;artistStatement:string|null;includeCv:boolean;artworks:Array<{id:string;title:string;imageUrl:string;isSelected:boolean;description:string|null}>;collections:Array<{id:string;title:string;description:string|null}>};
/** Separate read-only composition: never mount the editable Dashboard and its effects. */
export function ArtistInspectionDashboard({data}:{data:ArtistInspection}) {
  const [tab,setTab]=useState<Tab>('overview');
  const [detail,setDetail]=useState<ProjectDetail|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const pendingProject=useRef<AbortController|null>(null);
  useEffect(()=>()=>pendingProject.current?.abort(),[]);
  const artist=data.artist, subscription=data.subscription, projects=data.projects, base=`/admin/artists/${artist.id}`;
  useEffect(()=>{const read=()=>{const v=location.hash.slice(1);if(tabs.some(t=>t[0]===v))setTab(v as Tab)};read();addEventListener('hashchange',read);return()=>removeEventListener('hashchange',read)},[]);
  function go(value:string){if(tabs.some(t=>t[0]===value)){setTab(value as Tab);history.replaceState(null,'','#'+value)}}
  const total=projects ? tab==='portfolio'?projects.portfolioTotal:tab==='generator'?projects.generationTotal:tab==='qr'?projects.qrTotal:Math.max(projects.purchaseTotal,projects.invoiceTotal) : 0;
  const maxPage=Math.max(1,Math.ceil(total/(projects?.pageSize??24)));
  async function showProject(id:string){
    pendingProject.current?.abort();
    const controller=new AbortController();pendingProject.current=controller;
    setLoading(true);setError('');setDetail(null);
    try{
      const r=await fetch(`/api/admin/artists/${artist.id}/inspection/portfolio/${id}`,{cache:'no-store',signal:controller.signal});
      if(!r.ok)throw Error('Pregled nije dostupan.');
      const result=await r.json();if(!controller.signal.aborted)setDetail(result);
    }catch(e){if(!controller.signal.aborted)setError((e as Error).message)}
    finally{if(!controller.signal.aborted)setLoading(false)}
  }
  return <div className={`${styles.root} ${reference.root}`} data-theme={data.account?.uiTheme==='dark'?'dark':'light'} data-admin-inspection="">
    <ArtistInspectionBanner name={artist.name}/>
    <div className={styles.layout}><nav className={styles.nav} aria-label="Pregled naloga umjetnika">
      {artist.profileImageUrl?<img src={artist.profileImageUrl} alt=""/>:null}<h2>{artist.name}</h2><p>{subscription?.effectivePlan??'Bez naloga'} · {artist.isArchived?'Arhiviran':artist.isDraft?'Draft':'Objavljen'}</p>
      {tabs.map(([id,label,Icon])=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>go(id)}><span className={styles.navIcon}><Icon size={18}/></span>{label}</button>)}
      <a href={base+'/profile'} target="_blank" rel="noopener noreferrer">Pregledaj kompletan profil ↗</a>
    </nav><main className={styles.content}><h1>{tabs.find(t=>t[0]===tab)?.[1]}</h1>
      {!data.account?<p className={styles.panel}>Ovaj profil nema korisnički nalog. Profil, radovi, kolekcije i linkovi su dostupni za pregled.</p>:!data.account.isActive?<p className={styles.panel}>Korisnički nalog nije aktivan. Ovo ne mijenja njegov status.</p>:null}
      {tab==='overview'?(subscription?<ArtistDashboardOverview artist={artist} subscription={subscription} collectionCount={artist.collections?.length??0} go={go} inspectionBasePath={base+'/view'}/>:<section className={styles.panel}><h2>{artist.name}</h2><p>{artist.artworks.length} radova · {artist.collections?.length??0} kolekcija</p><p>Kompletnost profila: {dashboardCompletion(artist).percent}%</p></section>):null}
      {tab==='profile'?<section className={styles.panel}><h2>Osnovni podaci</h2><dl>{Object.entries({Ime:artist.name,'Kontakt e-mail':artist.email,'Status profila':artist.isArchived?'Arhiviran':artist.isDraft?'Draft':'Objavljen','Nalog aktivan':data.account?.isActive?'Da':'Ne','Posljednja prijava':data.account?.lastLoginAt?subscriptionDate(data.account.lastLoginAt):'Nije evidentirana','Kompletnost':dashboardCompletion(artist).percent+'%'}).map(([k,v])=><div className={styles.pair} key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl><div className={styles.grid}>{[artist.profileImageUrl,artist.coverImageUrl].map((url,i)=>url?<figure className={styles.work} key={i}><img src={url} alt={i?'Naslovna fotografija':'Profilna fotografija'}/><figcaption>{i?'Naslovna fotografija':'Profilna fotografija'}</figcaption></figure>:null)}</div><h2>Discipline</h2><p>{artist.disciplines.map(d=>d.name).join(' · ')}</p><h2>Biografija</h2><p>{artist.bio||'—'}</p><h2>Umjetnički iskaz</h2><p>{artist.artistStatement||'—'}</p><h2>Moto</h2><p>{artist.quote||'—'}</p></section>:null}
      {tab==='links'?<section className={styles.panel}><h2>Društvene mreže</h2>{artist.socialLinks.map(l=><p key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.platform}: {l.url}</a></p>)}{!artist.socialLinks.length?<p>Nema sačuvanih linkova.</p>:null}</section>:null}
      {tab==='artworks'?<section className={styles.panel}><h2>Svi radovi · {artist.artworks.length}</h2><ArtistArtworkGallery artistName={artist.name} artworks={artist.artworks} trackViews={false}/></section>:null}
      {tab==='collections'?<>{artist.collections?.map(c=><section className={styles.panel} key={c.id}><h2>{c.title} {c.year?'· '+c.year:''}</h2><p>{c.description}</p><ArtistArtworkGallery artistName={artist.name} artworks={artist.artworks.filter(w=>w.artistCollectionId===c.id)} trackViews={false}/></section>)}{!artist.collections?.length?<p className={styles.panel}>Nema kolekcija.</p>:null}</>:null}
      {tab==='portfolio'?<section className={styles.panel}><h2>Portfolio projekti i draftovi · {projects?.portfolioTotal??0}</h2>{projects?.portfolios.map(p=><div className={styles.row} key={p.id}><strong>{p.title}</strong><p>{p.status} · {p.template} · {p._count?.artworks} radova · {p._count?.versions} PDF verzija · {subscriptionDate(p.updatedAt??p.createdAt)}</p><button type="button" onClick={()=>void showProject(p.id)}>Pregledaj sadržaj</button></div>)}{loading?<UiLoader variant="inline" label="Učitavamo sadržaj"/>:null}{error?<p role="alert">{error}</p>:null}{detail?<article><h2>{detail.title}</h2><p>{detail.biography}</p><p>{detail.artistStatement}</p><p>Dizajn: {detail.design.style??'MINIMAL'} · Naslovnica {detail.design.cover}</p><p>CV uključen: {detail.includeCv?'Da':'Ne'}</p>{detail.cv.map((block,i)=><section key={i}><h3>{block.title}</h3>{block.items.map((text,j)=><p key={j}>{text}</p>)}</section>)}{detail.collections.map(c=><div key={c.id}><h3>{c.title}</h3><p>{c.description}</p></div>)}<div className={styles.grid}>{detail.artworks.map(w=><figure className={styles.work} key={w.id}><img src={w.imageUrl} alt={w.title||'Rad'}/><figcaption>{w.title} · {w.isSelected?'U PDF-u':'Nije u PDF-u'}<p>{w.description}</p></figcaption></figure>)}</div></article>:null}</section>:null}
      {tab==='generator'?<section className={styles.panel}><h2>Generator · {projects?.generationTotal??0} objava</h2><Draft title="Sačuvani draft Generatora" draft={projects?.promotionDraft}/><Rows items={projects?.generations}/></section>:null}
      {tab==='qr'?<section className={styles.panel}><h2>QR vizit karte · {projects?.qrTotal??0}</h2><Draft title="Sačuvani draft QR kartice" draft={projects?.qrDraft}/><Rows items={projects?.qrCards}/></section>:null}
      {tab==='subscription'?<><section className={styles.panel}><h2>{subscription?.effectivePlan??'Bez pretplate'} · {subscription?.state??'—'}</h2><p>{subscription?.billing.monthlyAmountCents?subscriptionMoney(subscription.billing.monthlyAmountCents)+' mjesečno':''}</p><p>Period do: {subscriptionDate(subscription?.billing.periodEnd??null)}</p><div className={styles.grid}>{subscription?Object.entries(subscription.usage).map(([key,value])=><div key={key}><h3>{key==='portfolio'?'Portfolio Builder':key==='instagram'?'Instagram objave':'QR kartice'}</h3><p>{'used'in value?`${value.used??'—'} od ${'limit'in value?value.limit:'—'} iskorišćeno`:`Dostupno: ${value.available?'Da':'Ne'}`}</p>{'reserved'in value?<p>Rezervisano: {value.reserved??0} · Preostalo: {value.remaining??'—'}</p>:null}{'purchased'in value?<p>Kupljene dopune: {value.purchased??0} preostalo</p>:null}</div>):null}</div></section><section className={styles.panel}><h2>Istorija kupovina · {projects?.purchaseTotal??0}</h2><Rows items={projects?.purchases}/><h2>Premium naplate · {projects?.invoiceTotal??0}</h2><Rows items={projects?.invoices}/></section></>:null}
      {['portfolio','generator','qr','subscription'].includes(tab)&&maxPage>1?<nav className={styles.pager} aria-label="Stranice sačuvanih podataka">{data.page>1?<a href={`?page=${data.page-1}#${tab}`}>Prethodna</a>:null}<span>Stranica {data.page} od {maxPage}</span>{data.page<maxPage?<a href={`?page=${data.page+1}#${tab}`}>Sljedeća</a>:null}</nav>:null}
    </main></div>
  </div>;
}
function Draft({title,draft}:{title:string;draft?:InspectionDraft|null}){return <div className={styles.row}><h3>{title}</h3>{draft?<><p>Revizija {draft.revision} · {subscriptionDate(draft.updatedAt)}</p><Config value={draft.config}/></>:<p>Nema sačuvanog drafta.</p>}</div>}
function Rows({items}:{items?:InspectionItem[]}){return <>{items?.map(p=><div className={styles.row} key={p.id}><strong>{p.title??p.product??(p.versionNumber!==undefined?'Verzija '+p.versionNumber:'Premium naplata')}</strong><p>{p.status} {p.kind?'· '+p.kind:''} {p.amountCents!==undefined?'· '+subscriptionMoney(p.amountCents):''} · {subscriptionDate(p.createdAt)}</p><small className={styles.muted}>{p.id}</small>{p.attempts?.map(a=><p key={a.id}>{a.kind} · {a.status}</p>)}{p.config?<details><summary>Podešavanja projekta</summary><Config value={p.config}/></details>:null}</div>)}{!items?.length?<p>Nema sačuvanih zapisa.</p>:null}</>}

function Config({value}:{value:Record<string,unknown>}){return <dl>{Object.entries(value).map(([k,v])=><div className={styles.pair} key={k}><dt>{k}</dt><dd>{Array.isArray(v)?v.join(", "):String(v??"—")}</dd></div>)}</dl>}
