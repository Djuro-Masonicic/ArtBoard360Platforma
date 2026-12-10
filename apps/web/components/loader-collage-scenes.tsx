"use client";

import { useId, type CSSProperties } from "react";
import { UiLoaderMark } from "./ui-loader";
import styles from "./loader-collage-scenes.module.css";

export type CollageMotif = "painter" | "camera" | "brush" | "pencil" | "palette" | "flower" | "vase" | "scissors" | "poster" | "hand" | "sun" | "shapes";
type Motif = CollageMotif;
type Piece = { motif: Motif; x: number; y: number; scale: number; angle: number };
const piece = (motif: Motif, x: number, y: number, scale = 1, angle = 0): Piece => ({ motif, x, y, scale, angle });

export const collageConcepts = [
  { kind: "paper-atelier", name: "Papirni atelje", tag: "Paper cut", description: "Krupni likovi od izrezanog papira, šarena platna i slikarka u pokretu.", pieces: [piece("painter",30,65,1.25,-6),piece("shapes",925,45,.9,8),piece("palette",55,485,.9,-12),piece("camera",920,450,1.05,9)] },
  { kind: "camera-action", name: "Kamera, akcija", tag: "Foto kolaž", description: "Veliki fotoaparat, bljesak od papira i fotografije koje se smjenjuju.", pieces: [piece("camera",10,85,1.25,-10),piece("sun",955,55,.9,12),piece("poster",915,440,1.15,10),piece("hand",75,485,.9,-8)] },
  { kind: "creative-crew", name: "Kreativna ekipa", tag: "Maskote", description: "Četkica, olovka i paleta postaju mali, neobični kreativni likovi.", pieces: [piece("brush",65,65,1.15,-12),piece("pencil",930,65,1.15,12),piece("palette",20,460,1.1,-10),piece("shapes",955,455,.95,8)] },
  { kind: "paper-workshop", name: "Mala radionica", tag: "Taktilno", description: "Vaze, veliki cvijet i ruke od papira u toplom umjetničkom kolažu.", pieces: [piece("vase",50,90,1.1,-8),piece("flower",925,35,1.2,8),piece("hand",20,465,1.1,-8),piece("vase",960,475,.95,10)] },
  { kind: "print-studio", name: "Plakat u nastajanju", tag: "Grafički", description: "Isečci, makaze i grafički otisci. Izražen kontrast i ritam štampe.", pieces: [piece("poster",40,60,1.15,-10),piece("scissors",945,65,1.1,10),piece("sun",45,500,.95,-12),piece("shapes",930,470,1.05,9)] },
  { kind: "creative-table", name: "Veliki kreativni sto", tag: "Stop motion", description: "Radna površina od papira: ruke slažu oblike, crtaju i miješaju boje.", pieces: [piece("hand",30,70,1.15,-12),piece("palette",925,65,1.1,10),piece("scissors",30,485,1,-8),piece("painter",920,430,1.2,8)] },
] as const;

type Kind = typeof collageConcepts[number]["kind"];
const C = { blue: "#2457ef", red: "#ef493d", yellow: "#f7cb39", pink: "#e9a8be", green: "#83a99b", ink: "#252731", cream: "#fff9e7" };

function Paper({ d, color, texture }: { d: string; color: string; texture: string }) {
  return <g><path d={d} fill="#252731" opacity=".07" transform="translate(3 5)" /><path d={d} fill={color} /><path d={d} fill={`url(#${texture})`} opacity=".2" /></g>;
}

function Eyes({ x, y, smile = true }: { x: number; y: number; smile?: boolean }) {
  return <g fill={C.ink}><ellipse cx={x-10} cy={y} rx="3.2" ry="5" /><ellipse cx={x+10} cy={y} rx="3.2" ry="5" />{smile && <path d={`M${x-8} ${y+14}q8 9 17-1`} fill="none" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />}</g>;
}

export function CollageCutout({ motif, texture }: { motif: Motif; texture: string }) {
  switch (motif) {
    case "painter": return <g>
      <path d="m44 164-9 48h19l12-47m17-1 16 48h20l-17-52" fill={C.ink} /><Paper d="m28 97 38-20 42 18 11 71-86 8Z" color={C.blue} texture={texture} /><path d="m37 102-18 44 14 8 24-39" fill={C.yellow} />
      <Paper d="M48 35q11-25 36-13 29 15 16 47-8 24-32 14-32-7-20-48Z" color={C.cream} texture={texture} /><path d="M45 53q-12-39 21-43 38-1 37 37L82 32 55 43Z" fill={C.ink} /><Eyes x={75} y={52} />
      <path d="m144 111-13 104h11l21-98m12-7 20 105h12l-15-109" fill={C.ink} /><Paper d="m117 43 88-6 6 99-91 4Z" color={C.cream} texture={texture} /><path d="m133 112 17-38 20 22 25-42" fill="none" stroke={C.red} strokeWidth="11" className={styles.paintStroke} /><circle cx="185" cy="62" r="11" fill={C.yellow} />
      <g className={styles.paintArm}><path d="m99 101 30 13 22-28 12 11-26 39-40-16Z" fill={C.yellow} /><path d="m153 95 12-55 6 2-11 57Z" fill={C.ink} /><path d="m165 42 1-17 11 2-6 17Z" fill={C.red} /></g>
    </g>;
    case "camera": return <g>
      <g className={styles.cameraTilt}><Paper d="m12 61 48-5 12-25 75 5 10 24 50 6-4 123-194-5Z" color={C.yellow} texture={texture} /><path d="m19 83 180 4-1 74-181-2Z" fill={C.red} /><circle cx="107" cy="124" r="48" fill={C.ink} /><circle cx="107" cy="124" r="34" fill={C.blue} /><circle cx="107" cy="124" r="21" fill={C.cream} className={styles.lens} /><circle cx="97" cy="116" r="7" fill="#fff" /><path d="m167 75 22 1-1 12-22-1Z" fill={C.cream} /><path d="m25 177 166 3" stroke={C.ink} strokeWidth="3" /></g>
      <g className={styles.flash} fill={C.blue}><path d="m27 30-8-23 13-4 1 24Z" /><path d="m4 49-19-8 8-13 17 15Z" /><path d="m47 29 5-24 13 5-13 22Z" /></g>
    </g>;
    case "brush": return <g>
      <path d="m86 167-14 47h12l16-44m17-4 10 48h13l-10-51" fill={C.ink} /><Paper d="m74 79 65 4-5 94-54-1Z" color={C.yellow} texture={texture} /><Paper d="m71 62 72 5-5 25-66-6Z" color={C.cream} texture={texture} /><Paper d="M72 63Q55 11 112 8q48 16 30 61Z" color={C.red} texture={texture} /><path d="m84 22 3 34m15-35 4 35m16-26 1 27" stroke={C.ink} strokeWidth="2" opacity=".4" /><Eyes x={105} y={117} /><g className={styles.wave}><path d="m135 120 28-19 12 12-35 27Z" fill={C.ink} /><path d="m162 103 3-21 8 1 1 18 9-6 5 9-14 11Z" fill={C.yellow} /></g><path d="m77 118-23 17 6 13 24-15" fill={C.ink} />
    </g>;
    case "pencil": return <g className={styles.pencilBounce}>
      <Paper d="m71 57 65 4-4 104-28 43-30-44Z" color={C.blue} texture={texture} /><path d="m74 164 30 44 28-43Z" fill={C.cream} /><path d="m94 193 10 15 10-15Z" fill={C.ink} /><Paper d="m72 27 64 4 1 30-66-4Z" color={C.pink} texture={texture} /><path d="m88 67-2 96m34-94-2 92" stroke={C.cream} strokeWidth="3" opacity=".65" /><Eyes x={103} y={100} /><path d="m76 118-30-6-3 13 33 10m57-14 27-6 3 14-31 9" fill={C.ink} />
    </g>;
    case "palette": return <g className={styles.paletteTilt}>
      <Paper d="M31 142Q-1 66 71 32q79-35 124 28 29 64-21 92-34 20-55-3-20-14-29 12-34 23-59-19Z" color={C.pink} texture={texture} /><ellipse cx="149" cy="115" rx="17" ry="23" transform="rotate(30 149 115)" fill="var(--collage-bg)" /><circle cx="53" cy="91" r="18" fill={C.blue} /><circle cx="88" cy="59" r="18" fill={C.red} /><circle cx="136" cy="62" r="18" fill={C.yellow} /><path d="m49 158 124-113 9 10-122 116Z" fill={C.cream} /><path d="m173 45 14-24 13 10-18 24Z" fill={C.ink} /><circle cx="76" cy="124" r="3" fill={C.ink} /><circle cx="93" cy="124" r="3" fill={C.ink} /><path d="M78 137q6 5 12-2" stroke={C.ink} strokeWidth="3" fill="none" />
    </g>;
    case "flower": return <g>
      <Paper d="m96 90 18-1 1 123H95Z" color={C.green} texture={texture} /><path d="M99 161Q39 169 29 124q58-18 70 37Zm10 24q67 0 83-43-59-17-83 43Z" fill={C.blue} />
      <g className={styles.flowerSway}><Paper d="M80 67Q27 55 45 23q33-27 56 17 8-50 46-32 32 27-10 57 47-9 50 28-16 41-58 12 25 42-12 54-37-1-26-45-33 39-61 7-14-35 50-54Z" color={C.red} texture={texture} /><circle cx="106" cy="78" r="30" fill={C.yellow} /><Eyes x={106} y={71} /></g>
    </g>;
    case "vase": return <g className={styles.vaseRock}>
      <Paper d="m68 29 80 3-7 53q58 51 28 102-54 25-112-4-24-49 19-99Z" color={C.blue} texture={texture} /><path d="m76 48 62 3m-71 69 88 3m-94 29 99 3" stroke={C.cream} strokeWidth="8" /><path d="m102 30-9-19 34-1-4 22" fill={C.cream} /><circle cx="83" cy="97" r="4" fill={C.cream} /><circle cx="126" cy="99" r="4" fill={C.cream} />
    </g>;
    case "scissors": return <g>
      <g className={styles.scissorOne}><path d="m94 117 16-19 83-81-61 111-19 12Z" fill={C.ink} /><Paper d="M97 117q-54-48-75-8-18 40 34 69 41 4 48-38L82 130q-9 36-31 20-31-22-11-29 16-8 43 13Z" color={C.red} texture={texture} /></g>
      <g className={styles.scissorTwo}><path d="m111 125-14-22L32 5l39 120 24 15Z" fill={C.ink} /><Paper d="M105 122q58-38 76 4 12 42-42 65-42-3-42-45l22-6q4 36 28 25 32-19 15-28-16-11-46 6Z" color={C.yellow} texture={texture} /></g><circle cx="103" cy="125" r="9" fill={C.cream} />
    </g>;
    case "poster": return <g className={styles.posterRock}>
      <Paper d="m20 16 172 7-8 192-170-8Z" color={C.cream} texture={texture} /><path d="m32 34 145 4-2 29-145-3Z" fill={C.red} /><path d="m28 81 140 3-1 98-141-5Z" fill={C.blue} /><path d="m97 92-47 75 27 1 8-19 33 1 6 20 28 1-26-77Zm-3 38 12-23 5 24Z" fill={C.yellow} /><path d="m30 190 103 3" stroke={C.ink} strokeWidth="5" /><path d="m61 7 45 2-1 20-45-2Z" fill="#c8b9a4" opacity=".75" />
    </g>;
    case "hand": return <g className={styles.handMove}>
      <Paper d="m9 140 43-25 16-32 9-57q5-11 12-1l1 46 9-64q7-13 15-1l-2 65 12-50q8-12 14 2l-6 55 16-30q10-10 13 4l-11 57q-1 25-22 37l-42 27-50 13Z" color={C.red} texture={texture} /><path d="m3 145 45-30 29 70-45 23Z" fill={C.blue} /><path d="m100 127 23-28-2 29-22 15" fill={C.cream} /><path d="m107 130 52-106 11 6-49 106Z" fill={C.yellow} /><path d="m159 24 13-16 3 23Z" fill={C.ink} />
    </g>;
    case "sun": return <g className={styles.sunTurn}>
      <Paper d="m101 9 18 25 31-11 4 33 33 7-17 28 25 22-29 19 6 33-33-2-13 31-25-21-26 20-11-30-33 1 7-32L5 112l27-22-16-28 31-7 3-33 31 11Z" color={C.yellow} texture={texture} /><Eyes x={103} y={95} /><path d="m73 124 18 8m27-1 18-8" stroke={C.red} strokeWidth="5" />
    </g>;
    case "shapes": return <g>
      <g className={styles.shapeShuffle}><Paper d="m19 26 91-4 8 96-94 5Z" color={C.red} texture={texture} /><path d="m45 42 39-3-16 62Z" fill={C.cream} /></g><Paper d="m97 76 83 7 4 102-92 9Z" color={C.yellow} texture={texture} /><path d="m110 97 49 5-3 48-48-4Z" fill={C.blue} /><circle cx="47" cy="172" r="27" fill={C.blue} /><path d="m158 29 15-25 15 29Z" fill={C.ink} />
    </g>;
  }
}

export function CollageLoaderScene({ kind, full = false }: { kind: Kind; full?: boolean }) {
  const scene = collageConcepts.find(item => item.kind === kind)!;
  const id = `collage-${useId().replace(/:/g, "")}`;
  const drawPieces = (mobile: boolean) => scene.pieces.map((item, index) => {
    const positions = [[-15,30,.9],[440,50,.9],[-20,710,.9],[445,705,.9]] as const;
    const [x,y,scale] = mobile ? positions[index % positions.length]! : [item.x,item.y,item.scale];
    return <g key={index} transform={`translate(${x} ${y}) rotate(${item.angle} ${110*scale} ${110*scale}) scale(${scale})`}><g className={styles.paperJitter} style={{ "--phase": `${index * -.6}s` } as CSSProperties}><CollageCutout motif={item.motif} texture={`${id}-dots`} /></g></g>;
  });
  return <div className={`${styles.scene} ${full ? styles.full : ""}`} data-kind={kind}>
    <svg className={styles.artwork} viewBox="0 0 1200 740" aria-hidden="true" data-art-scene-decoration="">
      <defs><pattern id={`${id}-dots`} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill={C.ink} /><circle cx="6" cy="6" r=".55" fill={C.ink} /></pattern><pattern id={`${id}-grain`} width="23" height="19" patternUnits="userSpaceOnUse"><path d="m2 3 2-1m8 9 2 1m6-9 1 2" stroke={C.ink} strokeWidth=".7" opacity=".25" /></pattern></defs>
      <path d="m-10 20 300-35 17 251-298 17Z" fill={C.yellow} opacity=".1" /><path d="m940 494 280-32 10 290-279 7Z" fill={C.red} opacity=".08" />
      {drawPieces(false)}<path d="m337 127 12-18m-2 28 21-2m480 446 10-19m0 28 23-2" stroke={C.ink} strokeWidth="4" fill="none" className={styles.pencilMarks} /><rect width="1200" height="740" fill={`url(#${id}-grain)`} opacity=".24" pointerEvents="none" />
    </svg>
    {full && <svg className={`${styles.artwork} ${styles.mobileArtwork}`} viewBox="0 0 650 1050" aria-hidden="true" data-art-scene-decoration="">{drawPieces(true)}</svg>}
    <div className={styles.core} data-existing-loader=""><span className={styles.microLabel}>ARTBOARD · U STVARANJU</span><UiLoaderMark size="large" /><strong id={full ? "loader-concept-title" : undefined}>Pripremamo tvoj portfolio</strong><span>Još malo i tvoji radovi su spremni.</span></div>
  </div>;
}
