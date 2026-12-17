"use client";
import { Star } from "lucide-react";
import styles from "./portfolio-featured-button.module.css";

export function PortfolioFeaturedButton({ title, active, disabled, onClick }: { title: string; active: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className={styles.button} aria-pressed={active} disabled={disabled}
    aria-label={`${active ? "Ukloni oznaku istaknutog rada" : "Istakni rad"}: ${title}`} title={active ? "Istaknuti rad — ukloni oznaku" : "Označi kao istaknuti rad"}
    onClick={onClick}><Star size={17} strokeWidth={1.8} fill={active ? "currentColor" : "none"} aria-hidden="true"/></button>;
}
