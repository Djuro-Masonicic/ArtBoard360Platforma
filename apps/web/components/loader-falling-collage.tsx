"use client";

import { useId, type CSSProperties } from "react";
import { CollageCutout, type CollageMotif } from "./loader-collage-scenes";
import { UiLoaderMark } from "./ui-loader";
import styles from "./loader-falling-collage.module.css";

// Deterministic positions also give the first frame a complete collage. No timers,
// random client/server differences, image requests or JavaScript animation loop.
const pieces: { motif: CollageMotif | "strip" | "frame" | "scrap"; x: number; size: number; phase: number; duration: number; angle: number; drift: number; color: string }[] = [
  { motif:"painter",x:3,size:230,phase:.58,duration:43,angle:-14,drift:25,color:"#2457ef" },
  { motif:"strip",x:19,size:130,phase:.87,duration:37,angle:22,drift:-35,color:"#ef493d" },
  { motif:"camera",x:78,size:220,phase:.70,duration:49,angle:13,drift:-28,color:"#f7cb39" },
  { motif:"palette",x:69,size:160,phase:.20,duration:42,angle:-18,drift:40,color:"#e9a8be" },
  { motif:"brush",x:20,size:180,phase:.30,duration:39,angle:20,drift:-24,color:"#ef493d" },
  { motif:"poster",x:88,size:180,phase:.38,duration:45,angle:-13,drift:-30,color:"#2457ef" },
  { motif:"pencil",x:53,size:160,phase:.96,duration:41,angle:-28,drift:44,color:"#2457ef" },
  { motif:"scissors",x:8,size:170,phase:.10,duration:47,angle:18,drift:30,color:"#ef493d" },
  { motif:"flower",x:76,size:180,phase:.92,duration:51,angle:-12,drift:25,color:"#ef493d" },
  { motif:"hand",x:40,size:185,phase:.79,duration:44,angle:25,drift:-40,color:"#f7cb39" },
  { motif:"frame",x:33,size:140,phase:.22,duration:48,angle:17,drift:35,color:"#2457ef" },
  { motif:"scrap",x:61,size:100,phase:.68,duration:38,angle:-23,drift:-35,color:"#f7cb39" },
  { motif:"strip",x:92,size:115,phase:.07,duration:40,angle:32,drift:-45,color:"#e9a8be" },
  { motif:"vase",x:2,size:150,phase:.85,duration:53,angle:12,drift:35,color:"#2457ef" },
  { motif:"scrap",x:27,size:85,phase:.54,duration:46,angle:42,drift:22,color:"#83a99b" },
  { motif:"frame",x:64,size:120,phase:.46,duration:50,angle:-18,drift:-30,color:"#ef493d" },
  { motif:"palette",x:47,size:145,phase:.04,duration:52,angle:-9,drift:25,color:"#e9a8be" },
  { motif:"strip",x:13,size:90,phase:.44,duration:44,angle:-22,drift:42,color:"#f7cb39" },
  { motif:"scrap",x:85,size:85,phase:.59,duration:41,angle:35,drift:-25,color:"#2457ef" },
  { motif:"sun",x:35,size:125,phase:.65,duration:55,angle:-10,drift:24,color:"#f7cb39" },
  { motif:"pencil",x:59,size:150,phase:.31,duration:48,angle:22,drift:32,color:"#2457ef" },
  { motif:"strip",x:44,size:95,phase:.42,duration:39,angle:12,drift:-25,color:"#ef493d" },
  { motif:"frame",x:73,size:95,phase:.08,duration:45,angle:24,drift:30,color:"#83a99b" },
  { motif:"scrap",x:95,size:90,phase:.82,duration:49,angle:-32,drift:-35,color:"#f7cb39" },
];

export function FallingCollageLoader({ label = "Pripremamo tvoj portfolio", detail = "Još malo i tvoji radovi su spremni." }: { label?: string; detail?: string }) {
  const id = `falling-${useId().replace(/:/g, "")}`;
  return <div className={styles.scene} data-falling-collage="">
    <div className={styles.pieces} aria-hidden="true" data-falling-pieces="">
      {pieces.map((piece, index) => <div key={index} className={styles.piece} data-falling-piece="" style={{
        "--x":`${piece.x}%`, "--size":`${piece.size}px`, "--angle":`${piece.angle}deg`, "--drift":`${piece.drift}px`,
        "--duration":`${piece.duration}s`, "--delay":`${-piece.phase*piece.duration}s`, "--rest-y":`${piece.phase*85}dvh`,
      } as CSSProperties}>
        <svg viewBox="0 0 220 240" fill="none">
          <defs><pattern id={`${id}-${index}`} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".65" fill="#252731" /><circle cx="6" cy="6" r=".5" fill="#252731" /></pattern></defs>
          {piece.motif === "strip" ? <g><path d="m17 75 180-10-6 60-174 9Z" fill={piece.color} /><path d="m35 85 139-7m-140 22 139-8m-139 22 139-7" stroke="#fff9e7" strokeWidth="3" opacity=".5" /></g>
            : piece.motif === "frame" ? <g stroke={piece.color} strokeWidth="14"><path d="m29 35 160 8-6 154-162-8Z" /><path d="m53 145 40-56 30 33 36-53" strokeWidth="5" /><circle cx="65" cy="69" r="10" stroke="none" fill={piece.color} /></g>
            : piece.motif === "scrap" ? <g><path d="m20 43 142-15 31 98-64 64-109-34Z" fill={piece.color} /><path d="m20 43 142-15 31 98-64 64-109-34Z" fill={`url(#${id}-${index})`} opacity=".18" /></g>
            : <CollageCutout motif={piece.motif} texture={`${id}-${index}`} />}
        </svg>
      </div>)}
    </div>
    <div className={styles.center} role="status" aria-live="polite" aria-atomic="true" data-falling-loader-core="">
      <span className={styles.eyebrow}>ARTBOARD · U STVARANJU</span>
      <UiLoaderMark size="large" />
      <strong id="loader-concept-title">{label}</strong>
      {detail && <span className={styles.detail}>{detail}</span>}
    </div>
  </div>;
}
