"use client";
import { useEffect, useRef } from "react";
import styles from "./portfolio-confirm-dialog.module.css";
export function PortfolioConfirmDialog({ title, message, busy = false, onCancel, onConfirm, confirmLabel = "Izbriši draft" }: {
  title: string; message: string; busy?: boolean; onCancel: () => void; onConfirm: () => void; confirmLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className={styles.dialog} aria-label={title} onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <h2>{title}</h2><p>{message}</p><div><button type="button" onClick={onCancel} disabled={busy}>Odustani</button>
      <button type="button" onClick={onConfirm} disabled={busy}>{busy ? "Potvrđivanje…" : confirmLabel}</button></div>
  </dialog>;
}
