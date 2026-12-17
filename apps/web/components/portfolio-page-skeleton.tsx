"use client";
import styles from "./portfolio-page-skeleton.module.css";

export function PortfolioPageSkeleton() {
  return <div className={styles.skeleton} data-preview-skeleton aria-hidden="true"><span className={styles.heading}/><span className={styles.artwork}/><div className={styles.lines}>{[0,1,2,3].map(line=><span key={line}/>)}</div><span className={styles.footer}/></div>;
}

/** Same placeholder for the imperative PDF page list; contains no user data. */
export function createPortfolioPageSkeleton(document: Document) {
  const root=document.createElement("div");root.className=styles.skeleton!;root.dataset.previewSkeleton="";root.setAttribute("aria-hidden","true");
  const heading=document.createElement("span"),artwork=document.createElement("span"),lines=document.createElement("div"),footer=document.createElement("span");
  heading.className=styles.heading!;artwork.className=styles.artwork!;lines.className=styles.lines!;footer.className=styles.footer!;
  for(let i=0;i<4;i++)lines.append(document.createElement("span"));root.append(heading,artwork,lines,footer);return root;
}
