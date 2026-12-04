"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UiLoaderMark } from "./ui-loader";
import styles from "./ui-loader.module.css";

let scrollLocks = 0, previousOverflow = "";

/** Native modal top layer blocks pointer/keyboard input, even inside transformed editors. */
export function UiLoadingOverlay({ active, label = "Molimo sačekaj…", detail, dataAttributes }: {
  active: boolean; label?: string; detail?: string; dataAttributes?: Record<`data-${string}`, string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!active || !mounted || !dialog.current) return;
    const node = dialog.current, focused = document.activeElement;
    node.showModal();
    if (scrollLocks++ === 0) { previousOverflow = document.body.style.overflow; document.body.style.overflow = "hidden"; }
    return () => {
      node.close();
      if (--scrollLocks === 0) document.body.style.overflow = previousOverflow;
      if (!scrollLocks && focused instanceof HTMLElement && focused.isConnected) focused.focus({ preventScroll: true });
    };
  }, [active, mounted]);
  if (!mounted || !active) return null;
  return createPortal(<dialog ref={dialog} className={styles.fullscreen} aria-label={label} aria-busy="true" data-lenis-prevent onCancel={event => event.preventDefault()} {...dataAttributes}>
    <div className={styles.fullscreenContent} role="status" aria-live="polite" aria-atomic="true" data-ui-loader="fullscreen">
      <UiLoaderMark size="large" />
      <span className={styles.copy}><strong>{label}</strong>{detail ? <span>{detail}</span> : null}</span>
    </div>
  </dialog>, document.body);
}
