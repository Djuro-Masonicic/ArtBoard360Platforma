"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import styles from "./admin-opportunities.module.css";

export function AdminDeliveryRevoke({ action }: { action: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? <div className="rounded-2xl bg-[#f7f7f9] p-4">
    <p className="mb-3 text-sm">Opoziv onemogućava postojeće linkove za preuzimanje ove narudžbine. Naplata ostaje evidentirana.</p>
    <form action={action} className="flex flex-wrap gap-3"><ConfirmButton/><button className={styles.secondary} type="button" onClick={() => setConfirm(false)}>Odustani</button></form>
  </div> : <button className={styles.secondary} type="button" onClick={() => setConfirm(true)}>Opozovi linkove za isporuku</button>;
}
function ConfirmButton() { const { pending } = useFormStatus(); return <button className={styles.primary} type="submit" disabled={pending}>{pending ? "Opozivam…" : "Potvrdi opoziv linkova"}</button>; }
