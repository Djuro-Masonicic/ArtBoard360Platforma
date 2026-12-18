import Link from "@/components/ui-link";
import { redirect } from "next/navigation";
import { getAdminSessionToken } from "@/lib/admin-session";
import { apiFetch } from "@/services/api";
import { AdminPagination, adminPageNumber, adminPageHref } from "@/components/admin-pagination";
import { adminDate, adminMoney, adminProduct, adminPaymentStatus } from "@/lib/admin-formatting";
import styles from "@/components/admin-opportunities.module.css";
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const token = await getAdminSessionToken(); if (!token) redirect("/login");
  const page = adminPageNumber((await searchParams).page);
  const result = await apiFetch<{ items: { id: string; buyerEmail: string; amountCents: number; currency: string; status: string; provider?: string|null; product: string; createdAt: string }[]; total: number }>(`/admin/portfolio-purchases?page=${page}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  const totalPages = Math.max(1, Math.ceil(result.total / 24));
  if (page > totalPages) redirect(adminPageHref("/admin/portfolio-purchases", totalPages));
  return <main className={styles.page}><section className="p-7"><h1>Kupovine i isporuke</h1><p className="mt-4 text-sm">Jednokratne narudžbine za Portfolio i Generator. Status „Čeka uplatu” nije potvrda naplate.</p></section>
    <div className="overflow-x-auto rounded-3xl bg-white p-6"><table className="w-full text-left"><thead><tr>{["Kupac", "Proizvod", "Iznos", "Status", "Datum", ""].map(title => <th className="p-3" key={title}>{title}</th>)}</tr></thead><tbody>{result.items.map(item => <tr key={item.id}><td className="p-3">{item.buyerEmail}</td><td>{adminProduct(item.product)}</td><td>{adminMoney(item.amountCents, item.currency)}</td><td>{adminPaymentStatus(item.status)}{item.provider==='mock'&&<small className="block text-blue-700">Testna uplata · bez naplate</small>}</td><td>{adminDate(item.createdAt)}</td><td><Link className={styles.secondary} href={`/admin/portfolio-purchases/${item.id}`}>Detalji</Link></td></tr>)}</tbody></table>{!result.items.length ? <p>Nema narudžbina.</p> : null}</div>
    <AdminPagination page={page} totalPages={totalPages} total={result.total} path="/admin/portfolio-purchases"/></main>;
}
