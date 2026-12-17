"use client";
import {useEffect,useRef,useState} from "react";
import {isProtectedPreviewUrl,observePreviewImages,type PreviewImage} from "@/lib/portfolio-preview-pages";
import styles from "./portfolio-preview-image.module.css";
import {PortfolioPageSkeleton} from "./portfolio-page-skeleton";
export function PortfolioPreviewImage({page,alt,onExpired}:{page:PreviewImage;alt:string;onExpired?:()=>void}) {
  const ref=useRef<HTMLImageElement>(null),expired=useRef(onExpired);expired.current=onExpired;
  const [retry,setRetry]=useState(0);
  useEffect(()=>{const img=ref.current;if(!img||!isProtectedPreviewUrl(page.src))return;return observePreviewImages(img,()=>expired.current?.());},[page.src,retry]);
  const protectedPage=isProtectedPreviewUrl(page.src);
  return <div className={styles.frame} data-preview-frame style={{"--preview-ratio":`${page.width}/${page.height}`} as React.CSSProperties}>
    <img ref={ref} src={protectedPage?undefined:page.src} data-preview-url={protectedPage?page.src:undefined} width={page.width} height={page.height} alt={alt} loading="eager"/>
    {protectedPage&&<div className={styles.overlay} role="status" aria-label="Učitavanje stranice pregleda"><div className={styles.loading}><PortfolioPageSkeleton/></div><button className={styles.retry} type="button" onClick={()=>setRetry(v=>v+1)}>Pokušaj ponovo</button></div>}
  </div>;
}
