"use client";
import styles from "@/components/admin-opportunities.module.css";

export default function AdminError({ reset }: { reset: () => void }) {
  return <section role="alert" className="rounded-3xl bg-white p-7 text-[#282a2f]">
    <h1 className="text-2xl font-bold">Podaci trenutno nijesu dostupni</h1>
    <p className="my-4 text-sm">Pokušaj ponovo. Neuspjelo učitavanje ne potvrđuje da je prethodna akcija sačuvana.</p>
    <button className={styles.primary} type="button" onClick={reset}>Pokušaj ponovo</button>
  </section>;
}
