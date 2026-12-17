"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buildPortfolioDocumentPlan, type MinimalDesign } from "@artboard/portfolio-document-plan";
import type { PortfolioProject } from "@/types/api";
import { MinimalCoverPreview } from "./portfolio-design-workspace";
import styles from "./portfolio-cover-option.module.css";

// A small local design miniature, never another PDF render or an export URL.
export function PortfolioCoverOption({ cover, name, selected, project, printStyle, onChoose }: {
  cover: MinimalDesign["cover"]; name: string; selected: boolean; project: PortfolioProject;
  printStyle: MinimalDesign["style"]; onChoose: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  function close() { clearTimeout(timer.current); setPosition(null); }
  function open() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const element = button.current; if (!element) return;
      const box = element.getBoundingClientRect(), side = element.closest("aside")?.getBoundingClientRect();
      const width = 196, height = 310, margin = 12;
      const left = (side?.right ?? box.right) + 16;
      setPosition({ left: Math.max(margin, Math.min(left, innerWidth - width - margin)), top: Math.max(margin, Math.min(box.top - 80, innerHeight - height - margin)) });
    }, 140);
  }
  useEffect(() => {
    const dismiss = () => { clearTimeout(timer.current); setPosition(null); };
    window.addEventListener("scroll", dismiss, true); window.addEventListener("resize", dismiss);
    return () => { clearTimeout(timer.current); window.removeEventListener("scroll", dismiss, true); window.removeEventListener("resize", dismiss); };
  }, []);
  return <>
    <button ref={button} type="button" aria-label={`Naslovna ${cover}: ${name}`} aria-pressed={selected}
      onPointerEnter={event => { if (event.pointerType !== "touch") open(); }} onPointerLeave={close}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) open(); }} onBlur={close}
      onKeyDown={event => { if (event.key === "Escape") close(); }} onClick={() => { close(); onChoose(); }}>{cover}</button>
    {position && createPortal(<div className={styles.preview} style={position} aria-hidden="true" data-cover-hover={cover}>
      <div className={styles.paper}><MinimalCoverPreview cover={cover} printStyle={printStyle} data={{
        artistName: project.artistName, discipline: project.discipline ?? "", coverImage: project.coverImageUrl || project.artworks.find(work => work.isSelected)?.imageUrl,
        profileImage: project.profileImageUrl, artworkCount: buildPortfolioDocumentPlan(project).featuredArtworks.length,
        qrTarget: project.artboardProfileUrl || project.websiteUrl, location: project.location, includeBranding: project.includeBranding,
      }}/></div><span>{cover} · {name}</span>
    </div>, document.body)}
  </>;
}
