import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { graphicSvg, selected, supportsSvgClassic, supportsSvg, type PromotionImageSizes } from '@artboard/promotion-renderer';
import type { PromotionSnapshot } from './promotion.generator';

// Keep Node/native/fontkit dependencies out of the shared browser entry point.
const fontkit = createRequire(require.resolve('pdfkit'))('fontkit') as {create(bytes: Buffer): any};
const fontRoot = resolve(dirname(require.resolve('@artboard/promotion-renderer')), '../../apps/web/app/fonts');
const fonts = new Map<string, any>();
export const svgPromotionAvailable = () => ['Regular', 'Medium', 'SemiBold', 'Bold', 'Black'].every(cut => existsSync(resolve(fontRoot, `Alcyone-${cut}.woff2`)));
export const usesSvgPromotion = (snapshot: PromotionSnapshot) => snapshot.rendererVersion === 10 && supportsSvgClassic(snapshot.config) || snapshot.rendererVersion >= 11 && (supportsSvgClassic(snapshot.config)||supportsSvg(snapshot.config,snapshot.source));

function decode(value: string) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity: string) =>
    entity[0] === '#' ? String.fromCodePoint(parseInt(entity.slice(entity[1]?.toLowerCase() === 'x' ? 2 : 1), entity[1]?.toLowerCase() === 'x' ? 16 : 10))
      : ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"} as Record<string,string>)[entity.toLowerCase()]!);
}
export function promotionTextOutlines(svg: string) {
  const absolute=!svg.includes('data-promotion-svg="classic"');
  return svg.replace(/<text\b([^>]*)>([^<]*)<\/text>/g, (_, attrs: string, content: string) => {
    const attr = (name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];
    const weight=Number(attr('font-weight')||700);
    const cut=weight>=800?'Black':weight>=700?'Bold':weight>=600?'SemiBold':weight>=500?'Medium':'Regular';
    let font = fonts.get(cut);
    if (!font) { font = fontkit.create(readFileSync(resolve(fontRoot, `Alcyone-${cut}.woff2`))); fonts.set(cut, font); }
    const size = Number(attr('font-size')), spacing = Number(attr('letter-spacing') || 0), scale = size / font.unitsPerEm;
    const run = font.layout(decode(content), {liga:false,clig:false});
    let cursor = 0;
    const paths = run.glyphs.map((glyph: any, i: number) => {
      const position = run.positions[i], x = cursor + position.xOffset;
      cursor += position.xAdvance + spacing / scale;
      if(absolute)return `<path d="${glyph.path.scale(scale,-scale).translate(Number(attr('x'))+x*scale,Number(attr('y'))-position.yOffset*scale).toSVG()}"${attr('stroke')?` stroke="${attr('stroke')}" stroke-width="${Number(attr('stroke-width')||0)}"`:''}/>`;
      return `<path transform="translate(${x} ${-position.yOffset})" d="${glyph.path.toSVG()}"${attr('stroke')?` stroke="${attr('stroke')}" stroke-width="${Number(attr('stroke-width')||0)/scale}"`: ''}/>`;
    }).join('');
    if(absolute)return `<g fill="${attr('fill')}">${paths}</g>`;
    return `<g fill="${attr('fill')}" transform="translate(${Number(attr('x'))} ${Number(attr('y'))}) scale(${scale} ${-scale})">${paths}</g>`;
  });
}

export async function generateSvgPromotion(snapshot: PromotionSnapshot, onSlide: (body: Buffer, slide: number) => Promise<void>, signal?: AbortSignal) {
  if (!usesSvgPromotion(snapshot)) throw new Error('Unsupported native promotion snapshot');
  const sizes: PromotionImageSizes = {};
  const images = [...snapshot.source.works.map(work => ({id:work.id,src:work.imageUrl})), ...(snapshot.source.avatar ? [{id:'$avatar',src:snapshot.source.avatar}] : [])];
  for (const image of images) {
    signal?.throwIfAborted();
    // The API normalizes owned images first. Native SVG never fetches URLs.
    if (!image.src.startsWith('data:image/png;base64,')) throw new Error('Native promotion image must be normalized PNG');
    const meta = await sharp(Buffer.from(image.src.slice(image.src.indexOf(',') + 1), 'base64'), {limitInputPixels:40_000_000}).metadata();
    if (!meta.width || !meta.height) throw new Error('Invalid promotion image dimensions');
    sizes[image.id] = {src:image.src,width:meta.width,height:meta.height};
  }
  for (let slide = 0; slide < selected(snapshot.config, snapshot.rendererVersion).slides; slide++) {
    signal?.throwIfAborted();
    const svg = graphicSvg(snapshot, slide, sizes);
    if (!svg) throw new Error('Native promotion layout unavailable');
    const body = await sharp(Buffer.from(promotionTextOutlines(svg)), {density:72,limitInputPixels:40_000_000}).png().toBuffer();
    if (body.length > 12 * 1024 * 1024) throw new Error('PNG too large');
    signal?.throwIfAborted();
    await onSlide(body, slide);
  }
}
