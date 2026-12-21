"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UiLoadingScene, UiLoadingScreen } from "./ui-loading-scene";
import styles from "./ui-loader.module.css";

let scrollLocks = 0, previousOverflow = "";

/** Native modal top layer blocks pointer/keyboard input, even inside transformed editors. */
export function UiLoadingOverlay({ active, label = "Molimo sačekaj…", detail, dataAttributes }: {
  active: boolean; label?: string; detail?: string; dataAttributes?: Record<`data-${string}`, string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Open the portal dialog before paint: the streamed fallback must never be
  // replaced for a frame by a closed (invisible) dialog during hydration.
  useLayoutEffect(() => {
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
  if (!active) return null;
  if (!mounted) return <UiLoadingScreen label={label} detail={detail} dataAttributes={dataAttributes} />;
  return createPortal(<dialog ref={dialog} className={styles.fullscreen} aria-label={label} aria-busy="true" data-lenis-prevent onCancel={event => event.preventDefault()} {...dataAttributes}>
    <UiLoadingScene label={label} detail={detail} />
  </dialog>, document.body);
}
