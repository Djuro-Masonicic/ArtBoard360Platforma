"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, CircleAlert, Info, X } from "lucide-react";
import styles from "./editor-validation-notice.module.css";

type Props = {
  message: string | null | undefined;
  tone?: "error" | "success" | "info";
  theme?: "light" | "dark";
  marker?: string;
};

export function EditorFeedbackNotice({ message, tone = "info", ...props }: Props) {
  return message ? <FeedbackToast key={`${tone}:${message}`} message={message} tone={tone} {...props} /> : null;
}

function FeedbackToast({ message, tone, theme, marker }: Props) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const remaining = useRef(8000);
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!mounted || !visible || paused) return;
    const start = Date.now();
    const timer = window.setTimeout(() => setVisible(false), remaining.current);
    return () => { window.clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (Date.now() - start)); };
  }, [mounted, paused, visible]);
  if (!mounted || !visible) return null;
  const Icon = tone === "error" ? CircleAlert : tone === "success" ? CheckCircle2 : Info;
  return createPortal(<aside className={styles.toast} data-ab={marker} data-tone={tone} data-theme={theme}
    data-paused={paused} role={tone === "error" ? "alert" : "status"} aria-atomic="true"
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onFocusCapture={() => setPaused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}>
    <Icon className={styles.icon} size={21} aria-hidden="true" />
    <div><strong>{tone === "error" ? "Nije uspjelo" : tone === "success" ? "Uspješno" : "Obavještenje"}</strong><p>{message}</p></div>
    <button aria-label="Zatvori poruku" type="button" onClick={() => setVisible(false)}><X size={18} /></button>
    <span className={styles.progress} aria-hidden="true" />
  </aside>, document.body);
}
