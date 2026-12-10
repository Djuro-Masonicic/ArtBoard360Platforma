"use client";

import { useId, type CSSProperties } from "react";
import { UiLoaderMark } from "./ui-loader";
import styles from "./loader-mosaic.module.css";

type Point = { x: number; y: number };
const noise = (n: number) => ((Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1;

// Voronoi cells share their edges: this is one image cut into irregular tiles,
// not independent illustrations. Geometry is deterministic across SSR/hydration.
function makeTiles(columns: number, rows: number, compact = false) {
  const seeds = Array.from({ length: columns * rows }, (_, i) => ({
    x: ((i % columns) + .5 + (noise(i + 1) - .5) * .7) * 100 / columns,
    y: (Math.floor(i / columns) + .5 + (noise(i + 177) - .5) * .7) * 100 / rows,
    fixed: compact ? Math.floor(i / columns) === 2 || Math.floor(i / columns) === 3 : (i % columns === 2 || i % columns === 3) && (Math.floor(i / columns) === 1 || Math.floor(i / columns) === 2),
  }));
  // A few ordinary neighbouring tiles stay still. There is no giant center slab.
  // Falling starts near the perimeter and progresses gently towards the middle.
  const order = seeds.map((_, i) => i).filter(i => !seeds[i]!.fixed).sort((a, b) => {
    const distance = (i: number) => Math.hypot((seeds[i]!.x-50)*.9,seeds[i]!.y-50) + noise(i+977)*12;
    return distance(b)-distance(a);
  });
  const delays: number[] = [];
  let group = 0;
  for (let i = 0; i < order.length;) {
    const size = [1, 2, 1, 3, 1, 2][group % 6]!;
    for (let j = 0; j < size && i < order.length; j++, i++) delays[order[i]!] = 1.8 + group * .65;
    group++;
  }
  return seeds.map((seed, index) => {
    let polygon: Point[] = [{ x:0,y:0 },{ x:100,y:0 },{ x:100,y:100 },{ x:0,y:100 }];
    for (const other of seeds) {
      if (other === seed) continue;
      const verticalWeight = compact ? 1.5 : 1;
      const a = other.x - seed.x, b = (other.y - seed.y) * verticalWeight;
      const c = (other.x ** 2 - seed.x ** 2 + (other.y ** 2 - seed.y ** 2) * verticalWeight) / 2;
      const clipped: Point[] = [];
      for (let i = 0; i < polygon.length; i++) {
        const start = polygon[i]!, end = polygon[(i + 1) % polygon.length]!;
        const d1 = a * start.x + b * start.y - c, d2 = a * end.x + b * end.y - c;
        if (d1 <= 1e-8) clipped.push(start);
        if ((d1 < 0) !== (d2 < 0)) {
          const t = d1 / (d1 - d2);
          clipped.push({ x:start.x + t * (end.x - start.x), y:start.y + t * (end.y - start.y) });
        }
      }
      polygon = clipped;
      if (!polygon.length) break;
    }
    const left = Math.min(...polygon.map(p => p.x)), top = Math.min(...polygon.map(p => p.y));
    const width = Math.max(...polygon.map(p => p.x)) - left, height = Math.max(...polygon.map(p => p.y)) - top;
    const points = (shrink: number) => polygon.map(p => `${(((seed.x + (p.x - seed.x) * shrink) - left) / width * 100).toFixed(3)}% ${(((seed.y + (p.y - seed.y) * shrink) - top) / height * 100).toFixed(3)}%`).join(",");
    const local = polygon.map(p=>({ x:(p.x-left)/width,y:(p.y-top)/height }));
    const rounded = local.map((p,i) => {
      const previous=local[(i+local.length-1)%local.length]!,next=local[(i+1)%local.length]!;
      const start={x:p.x+(previous.x-p.x)*.045,y:p.y+(previous.y-p.y)*.045};
      const end={x:p.x+(next.x-p.x)*.045,y:p.y+(next.y-p.y)*.045};
      return `${i===0?'M':'L'}${start.x.toFixed(5)} ${start.y.toFixed(5)}Q${p.x.toFixed(5)} ${p.y.toFixed(5)} ${end.x.toFixed(5)} ${end.y.toFixed(5)}`;
    }).join('')+'Z';
    return { index, left, top, width, height, outer:`polygon(${points(1)})`, inner:`polygon(${points(seed.fixed ? 1 : .994)})`, rounded, delay:delays[index] ?? 0, fixed:seed.fixed };
  });
}

const desktop = makeTiles(6, 4);
const mobile = makeTiles(4, 6, true);

// Quiet ArtBoard colours, with an uninterrupted neutral area in the center.
// All pieces, including the stationary central cell, share this same image.
const artwork = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 960" preserveAspectRatio="none">
<defs>
<linearGradient id="blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c3d4ee"/><stop offset="1" stop-color="#a9bfe3"/></linearGradient>
<linearGradient id="rose" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d5c9e5"/><stop offset="1" stop-color="#ead2dc"/></linearGradient>
<linearGradient id="sand"><stop stop-color="#c8cce9"/><stop offset="1" stop-color="#ece1be"/></linearGradient>
<pattern id="grain" width="19" height="23" patternUnits="userSpaceOnUse"><path d="m3 5 1-1m11 14 1 1" stroke="#7d89a4" stroke-width=".6" opacity=".12"/></pattern>
</defs>
<path fill="#f7f7fa" d="M0 0h1440v960H0z"/>
<path d="M-80 210q220-225 495-100" fill="none" stroke="#edf0f7" stroke-width="160"/>
<path d="M1090 970q140-160 440-110" fill="none" stroke="#f0eaf1" stroke-width="180"/>
<path d="M720 115C470 235 430 525 195 755" fill="none" stroke="url(#blue)" stroke-width="86" stroke-linecap="round"/>
<path d="M720 115C800 360 1000 615 1245 765" fill="none" stroke="url(#rose)" stroke-width="86" stroke-linecap="round"/>
<path d="M195 755Q695 635 1245 765" fill="none" stroke="url(#sand)" stroke-width="86" stroke-linecap="round"/>
<circle cx="720" cy="115" r="70" fill="#d7c7dc"/><circle cx="195" cy="755" r="70" fill="#abc3e7"/><circle cx="1245" cy="765" r="70" fill="#e9dbb4"/>
<g fill="none" stroke="#dee4f0" stroke-width="2"><path d="m104 335 80-30m-68 61 75-28"/><path d="m1225 245 45 55m-18-67 44 53"/></g>
<path d="M0 0h1440v960H0z" fill="url(#grain)"/>
</svg>`;
const mobileArtwork = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 1100" preserveAspectRatio="none">
<defs>
<linearGradient id="blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c3d4ee"/><stop offset="1" stop-color="#a9bfe3"/></linearGradient>
<linearGradient id="rose" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d5c9e5"/><stop offset="1" stop-color="#ead2dc"/></linearGradient>
<linearGradient id="sand"><stop stop-color="#c8cce9"/><stop offset="1" stop-color="#ece1be"/></linearGradient>
<pattern id="grain" width="15" height="17" patternUnits="userSpaceOnUse"><path d="m3 5 1-1m8 8 1 1" stroke="#7d89a4" stroke-width=".5" opacity=".12"/></pattern>
</defs>
<path fill="#f7f7fa" d="M0 0h600v1100H0z"/>
<path d="M-80 190q200-160 375-120" fill="none" stroke="#edf0f7" stroke-width="150"/>
<path d="M300 140C100 300 130 660 45 910" fill="none" stroke="url(#blue)" stroke-width="58" stroke-linecap="round"/>
<path d="M300 140C455 300 470 680 555 910" fill="none" stroke="url(#rose)" stroke-width="58" stroke-linecap="round"/>
<path d="M45 910Q300 820 555 910" fill="none" stroke="url(#sand)" stroke-width="58" stroke-linecap="round"/>
<circle cx="300" cy="140" r="49" fill="#d7c7dc"/><circle cx="45" cy="910" r="49" fill="#abc3e7"/><circle cx="555" cy="910" r="49" fill="#e9dbb4"/>
<path d="M0 0h600v1100H0z" fill="url(#grain)"/>
</svg>`;
const imageUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const darken = (svg: string) => Object.entries({
  '#c3d4ee':'#253451','#a9bfe3':'#344b70','#d5c9e5':'#35304d','#ead2dc':'#4d3545',
  '#c8cce9':'#343951','#ece1be':'#504936','#d7c7dc':'#49374c','#abc3e7':'#364e72','#e9dbb4':'#514832',
  '#edf0f7':'#181e2d','#f0eaf1':'#251d2c','#dee4f0':'#30384f','#7d89a4':'#7683a0',
  '#f7f7fa':'#10111a','#e2e9f8':'#1b2438','#edf0fa':'#182033','#ebe5f4':'#262135',
  '#e6eafa':'#1d2339','#f2e6ec':'#2d2230','#f3eedf':'#2c2923','#d9e4f8':'#26354d',
  '#cddaf4':'#35405b','#a6bfe9':'#536d98','#deb7c7':'#8f657f','#e4d6a8':'#92845d',
}).reduce((image, [light,dark]) => image.replaceAll(light,dark), svg);

export function MosaicLoader({ label = "Pripremamo tvoj portfolio", detail = "Još malo i tvoji radovi su spremni.", imageSrc }: { label?: string; detail?: string; imageSrc?: string }) {
  const id = `mosaic-${useId().replace(/:/g, "")}`;
  const draw = (tiles: typeof desktop, compact: boolean) => <div className={`${styles.tiles} ${compact ? styles.mobile : styles.desktop}`} aria-hidden="true" data-mosaic-grid={compact ? "mobile" : "desktop"}>
    <svg className={styles.definitions} width="0" height="0"><defs>{tiles.map(tile=><clipPath key={tile.index} id={`${id}-${compact ? "m" : "d"}-${tile.index}`} clipPathUnits="objectBoundingBox"><path d={tile.rounded} /></clipPath>)}</defs></svg>
    {tiles.map(tile => <div className={styles.tile} key={tile.index} data-mosaic-tile="" data-mosaic-still={tile.fixed ? "true" : undefined} data-drop-delay={tile.delay} style={{
      left:`${tile.left}%`,top:`${tile.top}%`,width:`${tile.width}%`,height:`${tile.height}%`,clipPath:tile.fixed ? tile.outer : `url(#${id}-${compact ? "m" : "d"}-${tile.index})`,
      "--clip":tile.inner,"--drop-delay":`${tile.delay}s`,"--drift":`${(noise(tile.index+111)-.5)*56}px`,
      "--turn":`${(noise(tile.index+555)-.5)*16}deg`,
    } as CSSProperties}>
      <span style={{ backgroundSize:`${10000/tile.width}% ${10000/tile.height}%`,backgroundPosition:`${tile.width >= 99.999 ? 0 : tile.left/(100-tile.width)*100}% ${tile.height >= 99.999 ? 0 : tile.top/(100-tile.height)*100}%` }} />
    </div>)}
  </div>;
  return <div className={styles.scene} data-mosaic-loader="" style={{
    "--art-desktop":imageSrc ? `url("${imageSrc}")` : imageUrl(artwork),
    "--art-mobile":imageSrc ? `url("${imageSrc}")` : imageUrl(mobileArtwork),
    "--art-desktop-dark":imageSrc ? `url("${imageSrc}")` : imageUrl(darken(artwork)),
    "--art-mobile-dark":imageSrc ? `url("${imageSrc}")` : imageUrl(darken(mobileArtwork)),
  } as CSSProperties}>
    <div className={styles.mural}>{draw(desktop,false)}{draw(mobile,true)}</div>
    <div className={styles.center} role="status" aria-live="polite" aria-atomic="true" data-falling-loader-core="" data-integrated-loader="">
      <span className={styles.eyebrow}>ARTBOARD · U STVARANJU</span><UiLoaderMark size="large" />
      <strong id="loader-concept-title">{label}</strong>{detail && <span className={styles.detail}>{detail}</span>}
    </div>
  </div>;
}
