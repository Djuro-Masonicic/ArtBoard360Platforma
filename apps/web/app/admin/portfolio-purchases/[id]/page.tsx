import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAdminSessionToken } from "@/lib/admin-session";
import { apiFetch, ApiError } from "@/services/api";
import { adminDate, adminMoney, adminProduct, adminPaymentStatus } from "@/lib/admin-formatting";
import { AdminDeliveryRevoke } from "@/components/admin-delivery-revoke";
import styles from "@/components/admin-opportunities.module.css";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id, token = await getAdminSessionToken(); if (!token) redirect("/login");
  if (!/^[a-f0-9-]{36}$/i.test(id)) redirect("/admin/portfolio-purchases");
  let p: any;
  try { p = await apiFetch<any>(`/admin/portfolio-purchases/${id}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }); } catch (error) { if (error instanceof ApiError && error.status === 404) notFound(); throw error; }
  async function revoke() { "use server"; const current = await getAdminSessionToken(); if (!current) redirect("/login"); await apiFetch(`/admin/portfolio-purchases/${id}/delivery`, { method: "DELETE", headers: { Authorization: `Bearer ${current}` } }); revalidatePath(`/admin/portfolio-purchases/${id}`); }
  const snapshot = p.snapshot ?? {};
  return <main className={styles.page}><h1 className="text-3xl font-bold">Narudžbina · {adminPaymentStatus(p.status)}</h1>
    <section className="space-y-3 rounded-3xl bg-white p-7"><p>{p.buyerEmail} · {adminProduct(p.product)} · {adminMoney(p.amountCents, p.currency)}</p><p>Potvrđena uplata: {adminDate(p.paidAt)}</p><details><summary className="cursor-pointer text-sm">Referenca sadržaja</summary><p className="break-all text-xs">SHA-256: {p.snapshotHash}</p></details>{p.product === "GENERATOR_PACK" ? <p>Set od 10 dodatnih Instagram objava. Krediti se dodjeljuju poslije potvrđene uplate; ovaj proizvod nema PDF isporuku.</p> : <><a href={`/api/admin/portfolio-purchases/${id}/preview-pdf`} target="_blank" rel="noreferrer">Pregled zamrznutog sadržaja · watermark</a>{p.deliveryGrants.some((g: any) => !g.revokedAt && new Date(g.expiresAt) > new Date()) ? <AdminDeliveryRevoke action={revoke}/> : null}</>}</section>
    {p.product !== "GENERATOR_PACK" ? <section className="space-y-3 rounded-3xl bg-white p-7"><h2 className="text-2xl font-bold">Sadržaj kupovine</h2><p>{snapshot.artistName} · {snapshot.title}</p><p>{snapshot.biography}</p><div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{snapshot.artworks?.map((w: any) => <figure key={w.id}><img className="h-40 w-full object-contain" src={w.imageUrl} alt={w.title ?? "Rad"} /><figcaption>{w.title} · {w.technique} · {w.year}</figcaption></figure>)}</div><details><summary>Tekstualni podaci i CV</summary><pre className="whitespace-pre-wrap break-all">{JSON.stringify({ ...snapshot, profileImageUrl: undefined, coverImageUrl: undefined, collectionCoverUrl: undefined, artworks: snapshot.artworks?.map(({ imageUrl, ...w }: any) => w) }, null, 2)}</pre></details></section> : null}
    <section className="rounded-3xl bg-white p-7">{p.product !== "GENERATOR_PACK" ? <h2 className="text-2xl font-bold">Isporuka</h2> : null}{p.deliveryGrants.map((g: any) => <p key={g.id}>{g.downloads}/{g.maximumDownloads} preuzimanja · važi do {adminDate(g.expiresAt)} · {g.revokedAt ? "Opozvan" : new Date(g.expiresAt) <= new Date() ? "Istekao" : "Aktivan"}</p>)}<h2 className="mt-6 text-2xl font-bold">Događaji plaćanja</h2>{p.paymentEvents.map((e: any) => <p key={e.id}>{e.provider} · {adminPaymentStatus(e.status)} · {adminDate(e.receivedAt)}</p>)}</section></main>;
}
