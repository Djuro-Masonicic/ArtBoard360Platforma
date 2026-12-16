"use client";
import { useRef } from "react";
import { formatBirthDate } from "@/lib/portfolio-profile-fields";
import styles from "./portfolio-builder-editor-shell.module.css";

export function PortfolioBirthDateInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return <label className={styles.profileField}><span>Datum rođenja</span><input ref={ref} className={styles.profileInput}
    inputMode="numeric" autoComplete="bday" placeholder="DD.MM.GGGG." value={value} maxLength={11}
    onChange={event => {
      const input = event.currentTarget, raw = input.value, deleting = (event.nativeEvent as InputEvent).inputType?.startsWith("delete");
      let digits = raw.replace(/\D/g, "").slice(0, 8);
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) { onChange(formatBirthDate(raw)); return; }
      if (deleting && value.endsWith(".") && raw === value.slice(0, -1)) digits = digits.slice(0, -1);
      const next = digits.slice(0, 2) + (digits.length >= 2 ? "." : "") + digits.slice(2, 4) + (digits.length >= 4 ? "." : "") + digits.slice(4) + (digits.length === 8 ? "." : "");
      const before = raw.slice(0, input.selectionStart ?? raw.length).replace(/\D/g, "").length;
      const atEnd = (input.selectionStart ?? raw.length) === raw.length;
      onChange(next);
      requestAnimationFrame(() => { if (document.activeElement !== ref.current) return;
        let caret = next.length;
        if (!atEnd) { let seen = 0; caret = 0; while (caret < next.length && seen < before) { if (/\d/.test(next[caret]!)) seen++; caret++; } if (!deleting && next[caret] === ".") caret++; }
        ref.current?.setSelectionRange(caret, caret);
      });
    }} /></label>;
}
