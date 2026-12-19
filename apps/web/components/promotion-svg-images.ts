"use client";
import { useEffect, useState } from 'react';
import { supportsSvg, type PromotionConfig, type PromotionImageSizes, type PromotionSource } from '@artboard/promotion-renderer';

const dimensions = new Map<string, Promise<{src:string;width:number;height:number}|null>>();
function imageSize(src: string, maxSide: number) {
  const key = `${maxSide}:${src}`;
  let pending = dimensions.get(key);
  if (!pending) {
    pending = new Promise(resolve => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
        resolve({src,width:Math.max(1,Math.round(image.naturalWidth*scale)),height:Math.max(1,Math.round(image.naturalHeight*scale))});
      };
      image.onerror = () => { dimensions.delete(key); resolve(null); };
      image.src = src;
    });
    dimensions.set(key, pending);
    if (dimensions.size > 128) dimensions.delete(dimensions.keys().next().value!);
  }
  return pending;
}
export function usePromotionSvgImages(config: PromotionConfig, source: PromotionSource) {
  const [sizes, setSizes] = useState<PromotionImageSizes>({});
  const inputs = supportsSvg(config) ? [
    ...config.artworkIds.map(id => ({id,src:source.works.find(work=>work.id===id)?.imageUrl||'',max:4500})),
    ...(source.avatar ? [{id:'$avatar',src:source.avatar,max:1500}] : []),
  ] : [];
  const key = JSON.stringify(inputs);
  useEffect(() => {
    let alive = true;
    const wanted = JSON.parse(key) as typeof inputs;
    if (!wanted.length) return;
    // A slow/broken later slide must not delay the active artwork's crop.
    for (const input of wanted) if (input.src) void imageSize(input.src,input.max).then(size => {
      if (alive && size) setSizes(previous => ({...previous,[input.id]:size}));
    });
    return () => { alive = false; };
  }, [key]);
  return sizes;
}
