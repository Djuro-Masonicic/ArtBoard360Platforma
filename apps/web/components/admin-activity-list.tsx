import Link from "@/components/ui-link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./admin-activity-list.module.css";

export function parseAdminActivityPage(value?: string) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 10000) : 1;
}

export function adminOverviewHref(admissionsPage: number, portfoliosPage: number, section: string) {
  const query = new URLSearchParams();
  if (admissionsPage > 1) query.set("admissionsPage", String(admissionsPage));
  if (portfoliosPage > 1) query.set("portfoliosPage", String(portfoliosPage));
  return `/admin${query.size ? `?${query}` : ""}#${section}`;
}

export function AdminActivityList<T>({ id, actionHref, actionLabel, emptyText, items, meta, renderItem, title, hrefForPage }: {
  id: string;
  actionHref: string;
  actionLabel: string;
  emptyText: string;
  items: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
  renderItem: (item: T) => ReactNode;
  title: string;
  hrefForPage: (page: number) => string;
}) {
  const pages = Math.max(1, meta.totalPages), page = Math.max(1, meta.page);
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n > 0 && n <= pages).sort((a, b) => a - b);
  const first = items.length ? (page - 1) * meta.pageSize + 1 : 0;
  const last = items.length ? first + items.length - 1 : 0;
  return <section id={id} className={styles.panel} aria-label={title}>
    <header className={styles.head}><div><p>Nedavna aktivnost</p><h2>{title}</h2></div><Link href={actionHref} className={styles.all}>{actionLabel}</Link></header>
    <div className={styles.items}>{items.length ? items.map(renderItem) : <p className={styles.empty}>{emptyText}</p>}</div>
    <div className={styles.pagination}>
      <span>{first}–{last} od {meta.total}</span>
      <nav aria-label={`${title} — stranice`}>
        {page > 1 ? <Link className={styles.arrow} href={hrefForPage(page - 1)} aria-label="Prethodna stranica"><ChevronLeft size={16}/></Link> : <span className={styles.arrow} aria-disabled="true" aria-label="Prethodna stranica"><ChevronLeft size={16}/></span>}
        {numbers.map((n, i) => <span className={styles.pageItem} key={n}>{i > 0 && n - (numbers[i - 1] ?? n) > 1 ? <span className={styles.ellipsis}>…</span> : null}<Link className={styles.number} href={hrefForPage(n)} aria-current={n === page ? "page" : undefined} aria-label={`Stranica ${n}`}>{n}</Link></span>)}
        {page < pages ? <Link className={styles.arrow} href={hrefForPage(page + 1)} aria-label="Sljedeća stranica"><ChevronRight size={16}/></Link> : <span className={styles.arrow} aria-disabled="true" aria-label="Sljedeća stranica"><ChevronRight size={16}/></span>}
      </nav>
    </div>
  </section>;
}
