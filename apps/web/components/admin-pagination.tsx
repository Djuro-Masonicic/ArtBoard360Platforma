import Link from "@/components/ui-link";
import styles from "./admin-opportunities.module.css";

export function adminPageNumber(value?: string) {
  const number = Number(value ?? 1);
  return Number.isSafeInteger(number) && number > 0 && number <= 100000 ? number : 1;
}

export function adminPageHref(path: string, page: number, filters: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams({ page: String(page) });
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  return `${path}?${query}`;
}

export function AdminPagination({ page, totalPages, total, path, filters = {} }: {
  page: number; totalPages: number; total: number; path: string; filters?: Record<string, string | undefined>;
}) {
  return <div className={styles.pagination}>
    <span>{total} ukupno · Strana {page} od {totalPages}</span>
    <nav aria-label="Stranice rezultata">
      {page > 1 ? <Link className={styles.secondary} href={adminPageHref(path, page - 1, filters)}>← Prethodna</Link> : <span aria-disabled="true">← Prethodna</span>}
      {page < totalPages ? <Link className={styles.secondary} href={adminPageHref(path, page + 1, filters)}>Sljedeća →</Link> : <span aria-disabled="true">Sljedeća →</span>}
    </nav>
  </div>;
}
