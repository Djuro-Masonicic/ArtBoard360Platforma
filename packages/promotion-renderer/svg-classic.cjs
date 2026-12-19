// One SVG definition for browser previews and native PNG export. No Node APIs.
const metrics = require('./svg-font-metrics.json');
const logos = require('./logos.json');
const SVG_CLASSIC_VERSION = 10;
const xml = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function supportsSvgClassic(config) {
  if (config.template !== 0 || config.version !== 0) return false;
  // Keep existing fallback glyph behavior for scripts outside the supplied font.
  // Those inputs retain the legacy renderer; they are never rejected/truncated.
  return [...String(config.name || '') + String(config.instagram || '')].every(c => metrics.widths[c.codePointAt(0)] !== undefined || c === ' ');
}
function measure(value, size, tracking = 0) {
  const chars = [...value];
  return chars.reduce((sum, c, i) => sum + (metrics.widths[c.codePointAt(0)] ?? 1) * size + tracking + (i ? (metrics.kern[chars[i - 1] + c] || 0) * size : 0), 0);
}
function wrap(value, width, size, tracking = 0) {
  const text = String(value ?? '').replace(/[ \t\r\n\f]+/g, ' ').trim();
  const tokens = text.match(/[^ -]+-?| +/g) || [], lines = [];
  let line = '';
  for (const token of tokens) {
    if (line && token !== ' ' && measure(line + token, size, tracking) > width + 0.001) {
      lines.push(line.trimEnd()); line = '';
    }
    if (line || token !== ' ') line += token;
  }
  if (line || !lines.length) lines.push(line.trimEnd());
  return lines;
}
const n = value => String(Math.round(value * 100000) / 100000);
function text(value, x, y, size, weight, color, tracking = 0) {
  return `<text x="${n(x)}" y="${n(y)}" font-family="Alcyone,sans-serif" font-size="${size}" font-weight="${weight}" letter-spacing="${n(tracking)}" font-kerning="normal" font-variant-ligatures="none" fill="${color}">${xml(value)}</text>`;
}
function image(href, box, crop, size, clip, id) {
  if (!/^(https?:\/\/|data:image\/(?:png|jpeg|webp|svg\+xml)[;,])/i.test(href || '')) return '';
  const {x, y, w, h} = box;
  let geometry = `x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid ${crop.fit === 'contain' ? 'meet' : 'slice'}"`;
  if (size?.src === href && size.width > 0 && size.height > 0) {
    const scale = (crop.fit === 'contain' ? Math.min(w / size.width, h / size.height) : Math.max(w / size.width, h / size.height)) * crop.zoom;
    const iw = size.width * scale, ih = size.height * scale;
    geometry = `x="${n(x + (w - iw) * crop.x / 100)}" y="${n(y + (h - ih) * crop.y / 100)}" width="${n(iw)}" height="${n(ih)}" preserveAspectRatio="none"`;
  }
  return `<g clip-path="url(#${clip})"${id ? ` data-promotion-image="${xml(id)}"` : ''}><image ${geometry} href="${xml(href)}"${id ? ` data-promotion-work="${xml(id)}"` : ''}/></g>`;
}
function classicSvg(v) {
  const dark = v.svgClassicColor === 'dark', bg = dark ? '#101219' : '#f7f7f9', ink = dark ? '#fff' : '#111318';
  const id = v.imageWorkIds?.[0] || '', crop = v.artworkEdits?.find(e => e.artworkId === id)?.crop || {fit:'cover',zoom:1,x:50,y:50};
  // Clip geometries are constant, so identical IDs in thumbnail SVGs are safe.
  const prefix = dark ? 'ab-classic-dark' : 'ab-classic-light';
  const sizes = v.nativeImageSizes || {};
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440" style="display:block;width:100%;height:100%" data-promotion-svg="classic" role="img" aria-label="${xml(v.name)}"><defs><clipPath id="${prefix}-work"><rect x="64" y="64" width="952" height="1040" rx="32"/></clipPath><clipPath id="${prefix}-avatar"><circle cx="838" cy="1104" r="120"/></clipPath></defs><rect width="1080" height="1440" fill="${bg}"/>`];
  parts.push(image(v.img.w0, {x:64,y:64,w:952,h:1040}, crop, sizes[id], prefix+'-work', id));
  parts.push(`<circle cx="838" cy="1104" r="130" fill="${bg}"/>`);
  parts.push(image(v.img.av, {x:718,y:984,w:240,h:240}, {fit:'cover',zoom:1,x:50,y:50}, sizes.$avatar, prefix+'-avatar'));
  parts.push(`<image x="122" y="1186" width="40.05" height="36" href="${xml(logos['6cc1ee7b-1ee9-4ff4-af76-94da81ce8d2e'])}"/>`);
  parts.push(text(String(v.t.eyebrow).toUpperCase(), 176.05, 1211, 20, 800, ink, 2.8));
  const lineHeight = 56 * 1.12;
  const baseline = 1252 + (lineHeight - (metrics.ascent - metrics.descent) * 56) / 2 + metrics.ascent * 56;
  wrap(v.name, 538, 56, -2.24).forEach((line, i) => parts.push(text(line, 122, baseline + i * lineHeight, 56, 700, ink, -2.24)));
  if (v.showLogo) {
    const width = 737.24 / 160 * 52;
    parts.push(`<image x="${n(838-width/2)}" y="1258" width="${n(width)}" height="52" href="${xml(logos[dark ? '50c5489b-bab1-45a6-89b3-c4217bd117a1' : '7d46f021-b7ad-4403-973e-79a2339d1927'])}"/>`);
  } else {
    const ig = String(v.ig || '').replace(/[ \t\r\n\f]+/g, ' ').trim();
    const minWidth = Math.max(0, ...ig.split(/ +/).map(word => measure(word, 22))) + 56;
    const width = Math.max(minWidth, Math.min(260, measure(ig, 22) + 56));
    const lines = wrap(ig, width - 56, 22), height = lines.length * 26.4 + 24, x = 838 - width / 2;
    parts.push(`<rect x="${n(x)}" y="1258" width="${n(width)}" height="${n(height)}" rx="${n(height/2)}" fill="${dark ? 'rgba(255,255,255,.08)' : '#fff'}"/>`);
    // CSS inset 1px border remains entirely inside the pill.
    parts.push(`<rect x="${n(x+.5)}" y="1258.5" width="${n(width-1)}" height="${n(height-1)}" rx="${n((height-1)/2)}" fill="none" stroke="${dark ? 'rgba(255,255,255,.2)' : 'rgba(18,19,26,.14)'}"/>`);
    lines.forEach((line, i) => parts.push(text(line, x + 28, 1258 + 12 + metrics.ascent * 22 + i * 26.4, 22, 700, ink)));
  }
  return parts.join('') + '</svg>';
}
function svgStage(v, h) {
  return h('div', {'data-ab-stage':'', style:{position:'relative',width:'100%',aspectRatio:'3 / 4',overflow:'hidden',borderRadius:'6px',background:'#fff',boxShadow:'0 8px 22px rgba(17,19,24,.12)'}},
    h('div', {style:{width:'100%',height:'100%'}, dangerouslySetInnerHTML:{__html:classicSvg(v)}}));
}
module.exports = {SVG_CLASSIC_VERSION,supportsSvgClassic,measure,wrap,classicSvg,svgStage};
