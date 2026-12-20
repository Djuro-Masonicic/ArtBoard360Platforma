"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Send, Upload } from "lucide-react";
import { getSubmissionRevision, resubmitArtistSubmission, type SubmissionRevisionContext } from "@/services/artist-submissions";
import styles from "./submission-revision-form.module.css";
import { publicEnv } from "@/lib/env";

export function SubmissionRevisionForm() {
  const [token,setToken]=useState(""),[context,setContext]=useState<SubmissionRevisionContext|null>(null),[removed,setRemoved]=useState<string[]>([]);
  const [files,setFiles]=useState<File[]>([]),[reply,setReply]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  const submitting=useRef(false);
  useEffect(()=>{let alive=true;const value=window.location.hash.slice(1);setToken(value);
    if(!/^[a-f0-9]{64}$/.test(value)){setError("Otvori privatni link iz maila koji ti je poslao ArtBoard tim.");setLoading(false);return}
    getSubmissionRevision(value).then(data=>{if(alive){setContext(data);setRemoved(data.artworks.filter(w=>w.flagged).map(w=>w.id))}}).catch(e=>{if(alive)setError(e instanceof Error?e.message:"Link nije dostupan.")}).finally(()=>{if(alive)setLoading(false)});
    return()=>{alive=false};
  },[]);
  const previews=useMemo(()=>files.map(file=>({file,url:URL.createObjectURL(file)})),[files]);
  useEffect(()=>()=>previews.forEach(p=>URL.revokeObjectURL(p.url)),[previews]);
  const count=(context?.artworks.length??0)-removed.length+files.length;
  async function submit() {
    if(submitting.current)return;if(count<6||count>25){setError("Prijava treba da ima od 6 do 25 radova. Dodaj zamjenu ako uklanjanjem ostane manje od šest.");return}
    submitting.current=true;setBusy(true);setError("");
    try {await resubmitArtistSubmission(token,removed,files,reply);setDone(true);setContext(null);setFiles([]);setReply("");setToken("");history.replaceState(null,"",location.pathname)}
    catch(e){setError(e instanceof Error?e.message:"Izmjene nijesu poslate. Pokušaj ponovo.")}
    finally{submitting.current=false;setBusy(false)}
  }
  return <div className={styles.page}>
    <header className={styles.header}><p>ArtBoard · pregled prijave</p><h1>{done?"Izmjene su poslate.":"Ispravi svoju prijavu"}</h1><p>{done?"Hvala! Tim će ponovo pregledati tvoje radove. Ne treba da popunjavaš novu prijavu.":context?`${context.name}, ostali podaci i fotografije ostaju sačuvani. Ovdje ukloni označene radove ili ih zamijeni novim fajlovima.`:"Učitavamo zahtjev za doradu prijave."}</p></header>
    {loading?<div className={styles.skeleton} role="status" aria-label="Učitavanje prijave"/>:null}
    {error?<p className={styles.error} role="alert">{error}</p>:null}
    {done?<section className={styles.card}><Check size={28}/><h2>Prijava je ponovo na pregledu</h2><p>Ovaj link je iskorišćen. O odluci ćemo te obavijestiti mailom.</p></section>:context?<>
      <section className={styles.card}><h2>Poruka ArtBoard tima</h2><div className={styles.message}>{context.message}</div></section>
      <section className={styles.card}><h2>Tvoji radovi</h2><p>Označeni radovi će biti uklonjeni. Dodaj kvalitetniju fotografiju ili drugi rad ako je potrebno.</p><div className={styles.grid}>{context.artworks.map((work,index)=><article className={styles.work} key={work.id} data-flagged={work.flagged} data-removed={removed.includes(work.id)}><RevisionImage url={work.imageUrl} token={token} artworkId={work.id} alt={`Rad ${index+1}`}/><strong title={work.originalFileName}>{index+1}. {work.originalFileName}</strong>{work.flagged?<small>ArtBoard je zatražio izmjenu</small>:null}<label><input type="checkbox" disabled={busy||work.flagged} checked={removed.includes(work.id)} onChange={e=>setRemoved(current=>e.target.checked?[...current,work.id]:current.filter(id=>id!==work.id))}/>{removed.includes(work.id)?"Biće uklonjen":"Ukloni rad"}</label></article>)}</div>
        <label className={styles.upload}><Upload size={19}/>Dodaj zamjenske radove<input type="file" aria-label="Dodaj zamjenske radove" accept="image/jpeg,image/png" multiple disabled={busy} onChange={e=>{
          const picked=Array.from(e.target.files??[]);e.target.value="";
          if(picked.some(f=>!(["image/jpeg","image/png"].includes(f.type)))){setError("Izaberi JPG ili PNG fotografije.");return}
          if(files.length+picked.length>25){setError("Možeš dodati najviše 25 fajlova.");return}setFiles(current=>[...current,...picked]);setError("");
        }}/></label>
        {previews.length?<div className={styles.grid}>{previews.map((p,index)=><article className={styles.work} key={p.url}><img src={p.url} alt={`Novi rad ${index+1}`}/><strong title={p.file.name}>{p.file.name}</strong><button type="button" disabled={busy} onClick={()=>setFiles(current=>current.filter((_,i)=>i!==index))}>Ukloni novi fajl</button></article>)}</div>:null}
        <p>U ispravljenoj prijavi: <strong>{count} radova</strong> · dozvoljeno 6–25.</p>
      </section>
      <section className={styles.card}><label className={styles.reply}>Napomena timu · opciono<textarea value={reply} disabled={busy} maxLength={2000} onChange={e=>setReply(e.target.value)} placeholder="Napiši šta je promijenjeno…"/></label><div className={styles.footer}><p>Slanjem vraćaš istu prijavu na pregled.</p><button type="button" className={styles.submit} disabled={busy||count<6||count>25} onClick={()=>void submit()}><Send size={16}/>{busy?"Šaljemo izmjene…":"Pošalji ispravljenu prijavu"}</button></div></section>
    </>:!loading&&!done?<section className={styles.card}><p>Za novi link obrati se na <a href="mailto:info@artstudio360.me">info@artstudio360.me</a>.</p></section>:null}
  </div>;
}

function RevisionImage({ url, token, artworkId, alt }: { url: string; token: string; artworkId: string; alt: string }) {
  const [source, setSource] = useState<string>();
  const privateFile = /\/api\/admin\/submissions\//.test(url);
  useEffect(() => {
    if (!privateFile) return;
    const abort = new AbortController(); let objectUrl: string | undefined;
    fetch(new URL(`/artist-submissions/revisions/files/${artworkId}`, publicEnv.apiBaseUrl), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), signal: abort.signal, cache: "no-store",
    }).then(async response => { if (!response.ok) return; const blob = await response.blob(); if (abort.signal.aborted) return; objectUrl = URL.createObjectURL(blob); setSource(objectUrl); }).catch(() => {});
    return () => { abort.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [privateFile, artworkId, token]);
  return <img src={privateFile ? source : url} alt={alt} loading="lazy"/>;
}
