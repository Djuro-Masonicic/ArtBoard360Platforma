import { PrivateSubmissionImage } from "@/components/private-submission-file";
import { redirect } from "next/navigation";
import { getAdminSessionToken } from "@/lib/admin-session";
import { getArtistSubmissions } from "@/services/artist-submissions";
import { NavigationButton } from "@/components/navigation-button";
import { ARTBOARD_DISCIPLINES } from "@/lib/artboard-disciplines";
import type { ArtistSubmissionStatus } from "@/types/api";
import styles from "@/components/admin-admission-editor.module.css";
const labels={PENDING:"Čeka pregled",APPROVED:"Odobrena",REJECTED:"Odbijena"};
export default async function AdmissionsPage({searchParams}:{searchParams?:Promise<{page?:string;search?:string;status?:string}>}) {
  const token=await getAdminSessionToken();if(!token)redirect("/login");
  const query=await searchParams??{},raw=Number(query.page??1),page=Number.isInteger(raw)&&raw>0?raw:1;
  const status=(query.status&&Object.keys(labels).includes(query.status)?query.status:"") as ArtistSubmissionStatus|"",search=query.search?.trim()??"";
  const response=await getArtistSubmissions({page,pageSize:24,search:search||undefined,status},token);
  function pageLink(next:number){const p=new URLSearchParams({page:String(next)});if(search)p.set("search",search);if(status)p.set("status",status);return `/admin/admissions?${p}`;}
  return <div className={styles.review} style={{paddingBottom:0}}>
    <header className={styles.listHead}><div><h1>Prijave umjetnika</h1><p>Pregledaj materijale, zatraži doradu i pripremi profile za objavu.</p></div><span className={styles.badge}>{response.meta.total} prijava</span></header>
    <form method="GET" className={styles.filters}><label className={styles.field}><span>Pretraga</span><input name="search" defaultValue={search} placeholder="Ime, e-mail ili telefon…"/></label><label className={styles.field}><span>Status</span><select name="status" defaultValue={status}><option value="">Svi statusi</option>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><button type="submit" className={styles.primary}>Primijeni filtere</button></form>
    <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Umjetnik</th><th>Kontakt</th><th>Status</th><th>Primljeno</th><th>Radovi</th><th><span className="sr-only">Akcije</span></th></tr></thead><tbody>
      {!response.items.length?<tr><td colSpan={6}><p>Nema prijava za izabrane filtere.</p></td></tr>:response.items.map(s=>{
        const waiting=s.status==="PENDING"&&s.revisionRequest&&!s.revisionRequest.completedAt;
        return <tr key={s.id}><td><div className={styles.identity}>{s.profilePhotoUrl?<PrivateSubmissionImage className={styles.avatar} src={s.profilePhotoUrl} alt=""/>:<span className={styles.avatar}>{s.fullName.slice(0,1)}</span>}<div><strong>{s.fullName}</strong><small>{s.disciplines.map(d=>ARTBOARD_DISCIPLINES.find(item=>item.slug===d.slug)?.name??d.name).join(" · ")}</small></div></div></td><td>{s.email}<small>{s.phone||"Bez telefona"}</small></td><td><span className={styles.badge} data-status={waiting?"changes":s.status}>{waiting?"Tražene izmjene":labels[s.status]}</span>{s.revisionRequest?.completedAt?<small>Ispravljena prijava</small>:null}</td><td>{new Intl.DateTimeFormat("sr-ME",{dateStyle:"medium",timeZone:"Europe/Podgorica"}).format(new Date(s.createdAt))}</td><td>{s.counts.artworks}</td><td><NavigationButton className={styles.secondary} href={`/admin/admissions/${s.id}`}>Pregledaj</NavigationButton></td></tr>;
      })}
    </tbody></table></div><footer className={styles.pagination}><span>Stranica {response.meta.page} od {response.meta.totalPages}</span><nav>{response.meta.page>1?<NavigationButton className={styles.secondary} href={pageLink(response.meta.page-1)}>Prethodna</NavigationButton>:null}{response.meta.page<response.meta.totalPages?<NavigationButton className={styles.secondary} href={pageLink(response.meta.page+1)}>Sljedeća</NavigationButton>:null}</nav></footer>
  </div>;
}
