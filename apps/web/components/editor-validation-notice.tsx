"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, X } from "lucide-react";
import type { EditorValidationIssue } from "@/lib/editor-validation";
import styles from "./editor-validation-notice.module.css";

export function useEditorValidation(onNavigate?: (step: string) => void, root?: RefObject<HTMLElement | null>) {
  const [notice, setNotice] = useState<{ id: number; issues: EditorValidationIssue[] } | null>(null);
  const sequence = useRef(0);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  function reject(issues: EditorValidationIssue[]) {
    if (!issues.length) { setNotice(null); return false; }
    const first = issues[0]!;
    setNotice({ id: ++sequence.current, issues });
    onNavigate?.(first.step);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const host = root?.current ?? document;
      const field = Array.from(host.querySelectorAll<HTMLElement>("[data-editor-field], label, [aria-label]")).find(el => (el.dataset.editorField ?? el.getAttribute("aria-label") ?? el.textContent?.trim()) === first.field);
      const target = field?.matches("input,textarea,select,button") ? field : field?.querySelector<HTMLElement>("input:not([type=hidden]),textarea,select,button");
      const container = target ?? field ?? host.querySelector<HTMLElement>("main h1, h1");
      container?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      if (target) { target.focus({ preventScroll: true }); target.setAttribute("aria-invalid", "true"); target.addEventListener("input", () => target.removeAttribute("aria-invalid"), { once: true }); }
    }));
    return true;
  }
  return { reject, notice: notice ? createPortal(<aside key={notice.id} className={styles.toast} role="alert" aria-label="Provjeri podatke">
    <CircleAlert className={styles.icon} size={21} aria-hidden="true" />
    <div><strong>Provjeri podatke prije nastavka</strong><ul>{notice.issues.map((issue, i) => <li key={`${issue.field}-${i}`}>{issue.message}</li>)}</ul></div>
    <button aria-label="Zatvori poruku" type="button" onClick={() => setNotice(null)}><X size={18} /></button>
    <span className={styles.progress} aria-hidden="true" />
  </aside>, document.body) : null };
}
