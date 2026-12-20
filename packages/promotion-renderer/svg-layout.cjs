// Trusted promotion stage declarations -> shared SVG scene. No DOM, Node, fetch,
// foreignObject, runtime HTML parsing or browser process. The supported CSS
// vocabulary is deliberately bounded to the repository's graphic declarations.
const bold = require('./svg-font-metrics.json'), cuts = require('./svg-type-metrics.json');
const {extendedMetrics,normalizeText} = require('./native-text.cjs');
const fonts = Object.fromEntries(Object.entries({400:cuts.Regular,500:cuts.Medium,600:cuts.SemiBold,700:bold,800:cuts.Black,900:cuts.Black}).map(([weight,table])=>[weight,extendedMetrics(table,Number(weight))]));
const xml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const num = v => String(Math.round(v * 10000) / 10000);
const normal = s => normalizeText(s).replace(/[\t\r\n\f ]+/g, ' ');
function metric(s) { return fonts[s.fontWeight] || bold; }
function advance(t, s) { const m = metric(s), a = [...t]; return a.reduce((w, c, i) => w + (m.widths[c.codePointAt(0)] ?? .6) * s.fontSize + (/\p{M}/u.test(a[i+1]||'')?0:s.tracking) + (i ? (m.kern[a[i - 1] + c] || 0) * s.fontSize : 0), 0); }
function length(v, base, s) { if (v == null || v === 'auto')
    return null; if (typeof v === 'number')
    return v; if (String(v).endsWith('%'))
    return base == null ? null : parseFloat(v) * base / 100; if (String(v).endsWith('ch'))
    return parseFloat(v) * (metric(s).widths[48] || .6) * s.fontSize; if (String(v).endsWith('em'))
    return parseFloat(v) * s.fontSize; return parseFloat(v) || 0; }
function shorthand(v) { const a = String(v ?? 0).split(/\s+/).map(parseFloat); return [a[0] || 0, a[1] ?? a[0] ?? 0, a[2] ?? a[0] ?? 0, a[3] ?? a[1] ?? a[0] ?? 0]; }
function inherited(style, parent = { fontSize: 16, fontWeight: 400, tracking: 0, lineHeight: 1.2, color: '#111318', textAlign: 'left' }) {
    const s = { ...parent };
    for (const k of ['color', 'textAlign', 'textTransform', 'whiteSpace', 'overflowWrap', 'textWrap', 'writingMode', 'textShadow'])
        if (style[k] != null)
            s[k] = style[k];
    if (style.backgroundClip === 'text' || style.WebkitBackgroundClip === 'text')
        s.textGradient = style.background || style.backgroundColor;
    if (style.fontSize)
        s.fontSize = parseFloat(style.fontSize);
    if (style.fontWeight)
        s.fontWeight = Number(style.fontWeight);
    if (style.letterSpacing != null)
        s.tracking = length(style.letterSpacing, 0, s);
    if (style.lineHeight)
        s.lineHeight = style.lineHeight === 'normal' ? 1.2 : parseFloat(style.lineHeight);
    return s;
}
function vnode(tag, props, ...children) { if (!tag)
    return children.flat(Infinity).filter(c => c !== false && c !== null && c !== undefined); return { tag, props: props || {}, children: children.flat(Infinity).filter(c => c !== false && c !== null && c !== undefined).map(c => typeof c === 'object' ? c : { tag: '#text', props: {}, children: [], value: String(c) }) }; }
function isText(node) { return node.tag === '#text' || node.children?.length > 0 && node.children.every(c => ['#text', 'span', 'br'].includes(c.tag)); }
function runs(node, s) { if (node.tag === '#text')
    return [{ text: s.textTransform === 'uppercase' ? normal(node.value).toUpperCase() : normal(node.value), s }]; return (node.children || []).flatMap(c => c.tag === 'br' ? [{ text: '\n', s }] : runs(c, inherited(c.props.style || {}, s))); }
function linesFor(node, s, width) {
    const all = runs(node, s), tokens = [];
    for (const r of all) {
        const pieces = String(r.text).split(/(\n|[\t ]+|(?<=-))/);
        for (const t of pieces)
            if (t)
                tokens.push({ text: t === '\n' ? '\n' : normal(t), s: r.s });
    }
    const lineWidth = arr => {
        let width=0,text='',style=null;
        for(const r of arr){if(style===r.s)text+=r.text;else{if(style)width+=advance(text,style);style=r.s;text=r.text;}}
        return width+(style?advance(text,style):0);
    };
    let lines = [[]];
    const place = (r, limit) => {
        let line = lines.at(-1);
        if (r.text === '\n') {
            lines.push([]);
            return;
        }
        if (r.text === ' ' && !line.length)
            return;
        if (s.whiteSpace !== 'nowrap' && r.text !== ' ' && line.length && lineWidth([...line, r]) > limit + .02) {
            while (line.at(-1)?.text === ' ')
                line.pop();
            lines.push([]);
            line = lines.at(-1);
        }
        if (s.overflowWrap === 'anywhere' && advance(r.text, r.s) > limit && limit > 0) {
            for (const c of [...r.text]) {
                if (line.length && lineWidth([...line, { ...r, text: c }]) > limit + .02) {
                    lines.push([]);
                    line = lines.at(-1);
                }
                line.push({ ...r, text: c });
            }
        }
        else
            line.push(r);
    };
    for (const r of tokens)
        place(r, width);
    // Browser balance uses the minimum feasible measure for the greedy line count.
    if (s.textWrap === 'balance' && lines.length > 1 && lines.length <= 6) {
        const count = lines.length;
        let lo = Math.max(...tokens.map(r => advance(r.text.trim(), r.s))), hi = width;
        for (let i = 0; i < 18; i++) {
            const mid = (lo + hi) / 2;
            lines = [[]];
            for (const r of tokens)
                place(r, mid);
            if (lines.length > count)
                lo = mid;
            else
                hi = mid;
        }
        lines = [[]];
        for (const r of tokens)
            place(r, hi + .05);
    }
    lines = lines.map(line => { while (line.at(-1)?.text === ' ')
        line.pop(); return line; });
    const clamp = Number(node.props.style?.WebkitLineClamp || node.props.style?.webkitLineClamp || 0);
    if (clamp && lines.length > clamp) {
        lines = lines.slice(0, clamp);
        const line = lines.at(-1), last = line.at(-1);
        if (last) {
            while (lineWidth(line) + advance('…', last.s) > width && line.length) {
                const r = line.at(-1);
                r.text = [...r.text].slice(0, -1).join('');
                if (!r.text)
                    line.pop();
            }
            line.push({ text: '…', s: last.s });
        }
    }
    return lines.map(line => { const merged = []; for (const r of line) {
        const prev = merged.at(-1);
        if (prev && ['fontSize', 'fontWeight', 'tracking', 'color', 'textGradient'].every(k => prev.s[k] === r.s[k]))
            prev.text += r.text;
        else
            merged.push({ ...r });
    } return merged; });
}
function textShape(node, s, width) { const lines = linesFor(node, s, Math.max(0, width)); return { lines, w: Math.max(0, ...lines.map(line => line.reduce((w, r) => w + advance(r.text, r.s), 0))), h: lines.length * s.fontSize * s.lineHeight }; }
function pads(style) { const p = shorthand(style.padding); for (const [i, k] of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].entries())
    if (style[k] != null)
        p[i] = parseFloat(style[k]) || 0; const b = parseFloat(style.border) || 0; p[0] += b + (parseFloat(style.borderTop) || 0); p[1] += b; p[2] += b; p[3] += b; return p; }
function imageSize(node, assets) { return assets.get(node.props.src) || { width: 1, height: 1 }; }
function preferred(node, parent, assets, limit = 1080) {
    const st = node.props.style || {}, s = inherited(st, parent), p = pads(st);
    let w = length(st.width, limit, s);
    if (w != null)
        return w;
    if (s.writingMode === 'vertical-rl')
        return s.fontSize * s.lineHeight + p[1] + p[3];
    if (node.tag === 'img') {
        const im = imageSize(node, assets), h = length(st.height, 1440, s);
        w = h == null ? im.width : h * im.width / im.height;
    }
    else if (node.tag === 'svg')
        w = length(st.width, limit, s) || 150;
    else if (isText(node))
        w = textShape(node, s, 1e7).w;
    else {
        const kids = node.children.filter(c => c.props.style?.position !== 'absolute'), ws = kids.map(c => preferred(c, s, assets, limit));
        w = st.display === 'flex' && st.flexDirection !== 'column' ? ws.reduce((a, b) => a + b, 0) + (parseFloat(st.gap) || 0) * Math.max(0, ws.length - 1) : Math.max(0, ...ws);
    }
    return Math.min(w + p[1] + p[3], length(st.maxWidth, limit, s) ?? Infinity);
}
function layout(node, aw, ah, parent, assets, forcedW, forcedH) {
    const st = node.props.style || {}, s = inherited(st, parent), p = pads(st), gap = parseFloat(st.gap) || 0;
    let w = forcedW ?? length(st.width, aw, s) ?? aw, h = forcedH ?? length(st.height, ah, s);
    w = Math.max(0, Math.min(w, length(st.maxWidth, aw, s) ?? Infinity));
    const cw = Math.max(0, w - p[1] - p[3]), ch = h == null ? null : Math.max(0, h - p[0] - p[2]);
    const out = { node, st, s, x: 0, y: 0, w, h: 0, p, children: [] };
    if (node.tag === 'img') {
        const im = imageSize(node, assets);
        out.h = h ?? cw * im.height / im.width + p[0] + p[2];
        return out;
    }
    if (node.tag === 'svg') {
        out.h = h ?? w;
        return out;
    }
    if (isText(node)) {
        if(st.abFitLines){
            const max=s.fontSize,min=Number(st.abMinFontSize)||24,tracking=s.tracking/max;
            const raw={...node,props:{...node.props,style:{...st,WebkitLineClamp:0}}};
            const fits=size=>{const trial={...s,fontSize:size,tracking:size*tracking},shape=textShape(raw,trial,cw);return shape.w<=cw+.01&&shape.lines.length<=st.abFitLines;};
            if(!fits(max)){
                let lo=min,hi=max;
                for(let i=0;i<14;i++){const size=(lo+hi)/2;if(fits(size))lo=size;else hi=size;}
                s.fontSize=lo;s.tracking=lo*tracking;
                if(!fits(lo))s.whiteSpace='normal';
            }
        }
        const shape = textShape(node, s, cw);
        out.text = shape;
        out.h = h ?? shape.h + p[0] + p[2];
        if (s.writingMode === 'vertical-rl') {
            out.w = s.fontSize * s.lineHeight + p[1] + p[3];
            out.h = shape.w + p[0] + p[2];
        }
        return out;
    }
    const flow = node.children.filter(c => c.props.style?.position !== 'absolute'), absolute = node.children.filter(c => c.props.style?.position === 'absolute'), display = st.display || 'block', row = display === 'flex' && st.flexDirection !== 'column';
    let natural = 0;
    if (display === 'grid') {
        const match = String(st.gridTemplateColumns).match(/repeat\((\d+)/), cols = match ? Number(match[1]) : 2, rows = Math.ceil(flow.length / cols), fixed = String(st.gridTemplateColumns).includes('620px'), colWidths = fixed ? [Math.min(620, cw), Math.max(0, cw - 620 - gap)] : Array(cols).fill(Math.max(0, (cw - gap * (cols - 1)) / cols));
        const intrinsic = flow.map((c, i) => layout(c, colWidths[i % cols], null, s, assets, colWidths[i % cols]));
        const tracks = Array.from({ length: rows }, (_, r) => Math.max(st.gridTemplateRows ? 0 : Math.max(0, ...intrinsic.slice(r * cols, (r + 1) * cols).map(c => c.h)), ch == null ? 0 : Math.max(0, (ch - gap * (rows - 1)) / rows)));
        const cells = flow.map((c, i) => layout(c, colWidths[i % cols], tracks[Math.floor(i / cols)], s, assets, colWidths[i % cols], tracks[Math.floor(i / cols)]));
        let y = p[0];
        for (let r = 0; r < rows; r++) {
            const height = Math.max(0, ...cells.slice(r * cols, (r + 1) * cols).map(c => c.h));
            let x = p[3];
            for (let i = r * cols; i < Math.min((r + 1) * cols, cells.length); i++) {
                const c = cells[i];
                c.x = x;
                c.y = y;
                out.children.push(c);
                x += colWidths[i % cols] + gap;
            }
            y += height + gap;
        }
        natural = Math.max(0, y - p[0] - gap);
    }
    else if (row) {
        const widths = flow.map(c => preferred(c, s, assets, cw));
        let overflow = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, widths.length - 1) - cw;
        if (overflow > 0) {
            const shrink = flow.map((c, i) => c.props.style?.flex === 'none' ? 0 : widths[i]), total = shrink.reduce((a, b) => a + b, 0);
            for (let i = 0; i < widths.length; i++)
                if (shrink[i])
                    widths[i] = Math.max(0, widths[i] - overflow * shrink[i] / total);
        }
        const cells = flow.map((c, i) => layout(c, widths[i], ch ?? ah, s, assets, widths[i]));
        natural = Math.max(0, ...cells.map(c => c.h));
        const innerH = ch ?? natural, free = Math.max(0, cw - widths.reduce((a, b) => a + b, 0) - gap * Math.max(0, cells.length - 1));
        let x = p[3] + (st.justifyContent === 'center' ? free / 2 : st.justifyContent === 'flex-end' ? free : 0), spacing = gap + (st.justifyContent === 'space-between' && cells.length > 1 ? free / (cells.length - 1) : 0);
        for (const c of cells) {
            if (!st.alignItems && c.st.height == null)
                c.h = innerH;
            c.x = x;
            c.y = p[0] + (st.alignItems === 'center' ? (innerH - c.h) / 2 : st.alignItems === 'flex-end' ? innerH - c.h : 0);
            out.children.push(c);
            x += c.w + spacing;
        }
    }
    else {
        const cells = flow.map(c => { const stretch = !st.alignItems || st.alignItems === 'stretch', width = length(c.props.style?.width, cw, inherited(c.props.style || {}, s)) ?? (stretch ? cw : Math.min(cw, preferred(c, s, assets, cw))); return layout(c, cw, ch, s, assets, width); });
        natural = cells.reduce((sum, c) => sum + c.h, 0) + gap * Math.max(0, cells.length - 1);
        if (display === 'flex' && ch != null) {
            const growers = cells.filter(c => /^1\s/.test(c.st.flex || ''));
            if (growers.length) {
                const extra = ch - natural;
                for (const c of growers) {
                    const i = cells.indexOf(c);
                    cells[i] = layout(c.node, cw, ch, s, assets, c.w, Math.max(0, c.h + extra / growers.length));
                }
                natural = cells.reduce((sum, c) => sum + c.h, 0) + gap * Math.max(0, cells.length - 1);
            }
        }
        const free = Math.max(0, (ch ?? natural) - natural);
        let y = p[0] + (st.justifyContent === 'center' ? free / 2 : st.justifyContent === 'flex-end' ? free : 0), spacing = gap + (st.justifyContent === 'space-between' && cells.length > 1 ? free / (cells.length - 1) : 0);
        for (const c of cells) {
            c.x = p[3] + (st.alignItems === 'center' ? (cw - c.w) / 2 : st.alignItems === 'flex-end' ? cw - c.w : 0);
            c.y = y;
            out.children.push(c);
            y += c.h + spacing;
        }
    }
    out.h = h ?? natural + p[0] + p[2];
    out.h = Math.min(out.h, length(st.maxHeight, ah, s) ?? Infinity);
    for (const c of absolute) {
        const a = { ...c.props.style };
        if (a.inset != null) {
            const q = shorthand(a.inset);
            for (const [i, k] of ['top', 'right', 'bottom', 'left'].entries())
                if (a[k] == null)
                    a[k] = q[i];
        }
        const cs = inherited(a, s), left = length(a.left, w, cs), right = length(a.right, w, cs), top = length(a.top, out.h, cs), bottom = length(a.bottom, out.h, cs), maxW = Math.max(0, w - (left ?? 0) - (right ?? 0));
        const ww = length(a.width, w, cs) ?? (left != null && right != null ? maxW : Math.min(maxW, preferred(c, s, assets, maxW))), hh = length(a.height, out.h, cs) ?? (top != null && bottom != null ? Math.max(0, out.h - top - bottom) : undefined);
        const child = layout(c, w, out.h, s, assets, ww, hh);
        child.x = left ?? (right != null ? w - right - child.w : p[3]);
        child.y = top ?? (bottom != null ? out.h - bottom - child.h : p[0]);
        out.children.push(child);
    }
    return out;
}
function splitCss(value) { const out = []; let part = '', depth = 0; for (const c of String(value)) {
    if (c === '(')
        depth++;
    if (c === ')')
        depth--;
    if (c === ',' && !depth) {
        out.push(part.trim());
        part = '';
    }
    else
        part += c;
} if (part)
    out.push(part.trim()); return out; }
function hash(str) { let n = 2166136261; for (let i = 0; i < str.length; i++)
    n = Math.imul(n ^ str.charCodeAt(i), 16777619); return (n >>> 0).toString(36); }
const scenes=new Map();let sceneBytes=0;
function sceneSvg(tree, v) {
    const root = tree.children[0].children[0], images = new Map(), assets = new Map();
    // Bounded in-memory reuse: a repeated scene in the picker/overview need not
    // redo text layout. Full keys avoid returning another scene on a hash match.
    const fingerprint=node=>[node.tag,node.value,node.props,node.children.map(fingerprint)];
    const key=JSON.stringify([fingerprint(root),v.nativeCode,v.name,v.dx,Object.entries(v.nativeImageSizes||{}).map(([id,m])=>[id,m.src,m.width,m.height])]);
    const cached=!v.nativeTrace&&scenes.get(key);
    if(cached){scenes.delete(key);scenes.set(key,cached);return cached;}
    for (const m of Object.values(v.nativeImageSizes || {}))
        assets.set(m.src, { width: m.width, height: m.height });
    const logoValues = Object.values(require('./logos.json'));
    for (const src of logoValues) {
        const raw = typeof atob === 'function' ? atob(src.split(',')[1]) : '';
        const w = /\bwidth="([\d.]+)"/.exec(raw), h = /\bheight="([\d.]+)"/.exec(raw);
        if (w && h)
            assets.set(src, { width: Number(w[1]), height: Number(h[1]) });
    }
    // Missing metadata uses SVG's native preserveAspectRatio until images decode.
    const walk = node => { if (node.tag === 'img' && !assets.has(node.props.src))
        assets.set(node.props.src, { width: 1080, height: 1440, fallback: true }); for (const c of node.children || [])
        walk(c); };
    walk(root);
    const l = layout(root, parseFloat(root.props.style.width), 1440, undefined, assets);
    // SVG fragment IDs are document-global. Thumbnails, the active slide and
    // the overview can have different geometry and must never share their defs.
    const prefix = 'ab-svg-' + hash(key), defs = [];
    let serial = 0;
    const def = (body) => { const id = prefix + '-' + serial++; defs.push(body.replace('$ID', id)); return id; };
    const rounded = (x, y, w, h, r, attrs = '') => { const rs = shorthand(r || 0).map(a => Math.max(0, Math.min(a, Math.min(w, h) / 2))); if (String(r).includes('%'))
        rs.fill(Math.min(w, h) / 2); const [a, b, c, d] = rs; return `<path d="M${num(x + a)} ${num(y)}H${num(x + w - b)}Q${num(x + w)} ${num(y)} ${num(x + w)} ${num(y + b)}V${num(y + h - c)}Q${num(x + w)} ${num(y + h)} ${num(x + w - c)} ${num(y + h)}H${num(x + d)}Q${num(x)} ${num(y + h)} ${num(x)} ${num(y + h - d)}V${num(y + a)}Q${num(x)} ${num(y)} ${num(x + a)} ${num(y)}Z" ${attrs}/>`; };
    const clip = (x, y, w, h, r) => def(`<clipPath id="$ID">${rounded(x, y, w, h, r)}</clipPath>`);
    function paintFill(value, x, y, w, h) {
        if (!String(value).startsWith('linear-gradient'))
            return xml(value || 'none');
        const a = splitCss(value.slice(value.indexOf('(') + 1, -1)), angle = parseFloat(a.shift()) * Math.PI / 180, dx = Math.sin(angle), dy = -Math.cos(angle), len = Math.abs(w * dx) + Math.abs(h * dy), cx = x + w / 2, cy = y + h / 2;
        const stops = a.map((stop, i) => { const m = /^(.*?)(?:\s+([\d.]+)%)?$/.exec(stop); return `<stop offset="${m[2] ? Number(m[2]) / 100 : i / (a.length - 1)}" stop-color="${xml(m[1])}"/>`; }).join('');
        const id = def(`<linearGradient id="$ID" gradientUnits="userSpaceOnUse" x1="${num(cx - dx * len / 2)}" y1="${num(cy - dy * len / 2)}" x2="${num(cx + dx * len / 2)}" y2="${num(cy + dy * len / 2)}">${stops}</linearGradient>`);
        return `url(#${id})`;
    }
    function shadowFilter(value, text = false) {
        const chunks = splitCss(value);
        // Explicit named intermediates work in both librsvg and browser SVG.
        const merged = [];
        const filters = chunks.map((p, i) => { const m = /^([-.\d]+)(?:px)?\s+([-.\d]+)(?:px)?\s+([\d.]+)(?:px)?\s+(.+)$/.exec(p); if (!m)
            return ''; merged.push(`<feMergeNode in="s${i}"/>`); return `<feGaussianBlur in="SourceAlpha" stdDeviation="${Number(m[3]) / 2}" result="b${i}"/><feOffset in="b${i}" dx="${m[1]}" dy="${m[2]}" result="o${i}"/><feFlood flood-color="${xml(m[4])}" result="c${i}"/><feComposite in="c${i}" in2="o${i}" operator="in" result="s${i}"/>`; }).join('');
        return def(`<filter id="$ID" x="-80%" y="-80%" width="260%" height="260%" color-interpolation-filters="sRGB">${filters}<feMerge result="shadows">${merged.join('')}</feMerge>${text ? '<feMerge><feMergeNode in="shadows"/><feMergeNode in="SourceGraphic"/></feMerge>' : '<feComposite in="shadows" in2="SourceAlpha" operator="out"/>'}</filter>`);
    }
    function image(src, x, y, w, h, fit = 'cover', position = '50% 50%', crop, space) {
        if (!/^(https?:\/\/|data:image\/(?:png|jpeg|webp|svg\+xml)[;,])/i.test(src || ''))
            return '';
        const m = assets.get(src) || { width: w, height: h, fallback: true };
        if (m.fallback)
            return `<image x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" href="${xml(src)}" preserveAspectRatio="xMidYMid ${fit === 'contain' ? 'meet' : 'slice'}"/>`;
        let id = images.get(src);
        if (!id) {
            id = def(`<image id="$ID" width="${m.width}" height="${m.height}" preserveAspectRatio="none" href="${xml(src)}"/>`);
            images.set(src, id);
        }
        const p = position.split(/\s+/).map(v => parseFloat(v) / 100), scale = (fit === 'contain' ? Math.min(w / m.width, h / m.height) : Math.max(w / m.width, h / m.height))*(crop?.zoom??1);
        if(crop){
            const iw=m.width*scale,ih=m.height*scale;
            if(space==='frame'){
                // Match the established QR/Classic crop contract: percentages
                // place the scaled image within its viewport. At 1x cover,
                // 0..100% never creates gaps. An exactly fitted axis has no pan
                // until zoom creates overflow; do not invent empty space.
                return `<use href="#${id}" transform="translate(${num(x+(w-iw)*crop.x/100)} ${num(y+(h-ih)*crop.y/100)}) scale(${num(scale)})"/>`;
            }
            // Position is a real pan on both axes, including the axis whose
            // size exactly matches the frame (CSS object-position cannot pan it).
            const px=x+(w-iw)/2+(.5-crop.x/100)*Math.max(w,Math.abs(w-iw));
            const py=y+(h-ih)/2+(.5-crop.y/100)*Math.max(h,Math.abs(h-ih));
            return `<use href="#${id}" transform="translate(${num(px)} ${num(py)}) scale(${num(scale)})"/>`;
        }
        return `<use href="#${id}" transform="translate(${num(x + (w - m.width * scale) * (p[0] ?? .5))} ${num(y + (h - m.height * scale) * (p[1] ?? p[0] ?? .5))}) scale(${num(scale)})"/>`;
    }
    function paint(box, x = 0, y = 0, backdrop = '') {
        x += box.x;
        y += box.y;
        const { st, s, node, w, h, p } = box;
        let body = '', bg = st.background || st.backgroundColor;
        const radius = st.borderRadius || 0, bgText = st.WebkitBackgroundClip === 'text' || st.backgroundClip === 'text';
        if (st.backdropFilter && backdrop) {
            const blur = parseFloat(/blur\(([^)]+)/.exec(st.backdropFilter)?.[1] || 0), sat = parseFloat(/saturate\(([^)]+)/.exec(st.backdropFilter)?.[1] || 1), id = def(`<filter id="$ID" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${blur}"/><feColorMatrix type="saturate" values="${sat}"/></filter>`);
            body += `<g clip-path="url(#${clip(x, y, w, h, radius)})"><g filter="url(#${id})">${backdrop.replace(/ data-promotion-[a-z-]+="[^"]*"/g, '')}</g></g>`;
        }
        if (bg && !bgText) {
            if (bg.startsWith('url(')) {
                const src = /url\(["']?(.*?)["']?\)/.exec(bg)?.[1];
                body += image(src, x, y, w, h);
            }
            else
                body += rounded(x, y, w, h, radius, `fill="${paintFill(bg, x, y, w, h)}"`);
        }
        if (st.boxShadow && !st.boxShadow.startsWith('inset')) {
            const shadow = rounded(x, y, w, h, radius, `fill="${bg && !bg.startsWith('url(') ? paintFill(bg, x, y, w, h) : '#111318'}" filter="url(#${shadowFilter(st.boxShadow)})"`);
            body = shadow + body;
        }
        if (node.tag === 'img') {
            const b = clip(x, y, w, h, radius);
            body += `<g clip-path="url(#${b})"${node.props['data-promotion-work'] ? ` data-promotion-image="${xml(node.props['data-promotion-work'])}"` : ''}>${image(node.props.src, x + p[3], y + p[0], w - p[1] - p[3], h - p[0] - p[2], st.objectFit || 'cover', st.objectPosition,node.props['data-promotion-crop-settings']?JSON.parse(node.props['data-promotion-crop-settings']):undefined,node.props['data-promotion-crop-space'])}</g>`;
        }
        else if (node.tag === 'svg') {
            const serialize = n => `<${n.tag}${Object.entries(n.props).filter(([k]) => k !== 'style' && k !== 'key' && !k.startsWith('on')).map(([k, v]) => ` ${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${xml(v)}"`).join('')}>${n.children.map(serialize).join('')}</${n.tag}>`;
            body += `<svg x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" viewBox="${xml(node.props.viewBox)}" shape-rendering="crispEdges">${node.children.map(serialize).join('')}</svg>`;
        }
        else if (box.text) {
            let ty = y + p[0];
            for (const line of box.text.lines) {
                const lineW = line.reduce((z, r) => z + advance(r.text, r.s), 0);
                let tx = x + p[3] + (s.textAlign === 'center' ? (w - p[1] - p[3] - lineW) / 2 : s.textAlign === 'right' ? w - p[1] - p[3] - lineW : 0);
                for (const r of line) {
                    const m = metric(r.s), lh = s.fontSize * s.lineHeight, baseline = ty + (lh - (m.ascent - m.descent) * r.s.fontSize) / 2 + m.ascent * r.s.fontSize, rs = r.s, stroke = st.WebkitTextStroke?.match(/^([\d.]+)px (.+)$/), fill = rs.textGradient ? paintFill(rs.textGradient, tx, ty, Math.max(1, advance(r.text, rs)), s.fontSize * s.lineHeight) : bgText ? paintFill(bg, x, y, w, h) : rs.color;
                    body += `<text x="${num(tx)}" y="${num(baseline)}" font-family="Alcyone,ArtBoard Cyrillic,sans-serif" font-size="${rs.fontSize}" font-weight="${rs.fontWeight}" letter-spacing="${num(rs.tracking)}" font-kerning="normal" font-variant-ligatures="none" xml:space="preserve" style="white-space:pre" fill="${fill}"${stroke ? ` stroke="${xml(stroke[2])}" stroke-width="${stroke[1]}"` : ''}>${xml(r.text)}</text>`;
                    tx += advance(r.text, rs);
                }
                ty += s.fontSize * s.lineHeight;
            }
            if (s.writingMode === 'vertical-rl') {
                const oldW = box.text.w, hh = box.text.h;
                body = `<g transform="translate(${num(x)} ${num(y)}) translate(${num(hh)} 0) rotate(90) translate(${-x} ${-y})">${body}</g>`;
            }
        }
        let children = '';
        const ordered = box.children.map((c, i) => ({ c, i })).sort((a, b) => (Number(a.c.st.zIndex) || 0) - (Number(b.c.st.zIndex) || 0) || a.i - b.i);
        for (const { c } of ordered)
            children += paint(c, x, y, backdrop + body + children);
        body += children;
        if (st.border) {
            const b = parseFloat(st.border), color = st.border.split(/\s+/).slice(2).join(' ');
            body += rounded(x + b / 2, y + b / 2, w - b, h - b, radius, `fill="none" stroke="${xml(color)}" stroke-width="${b}"`);
        }
        if (st.borderTop) {
            const b = parseFloat(st.borderTop), color = st.borderTop.split(/\s+/).slice(2).join(' ');
            body += `<path d="M${num(x)} ${num(y + b / 2)}h${num(w)}" stroke="${xml(color)}" stroke-width="${b}"/>`;
        }
        if (st.boxShadow?.startsWith('inset')) {
            const match = /1px (.+)$/.exec(st.boxShadow);
            if (match)
                body += rounded(x + .5, y + .5, w - 1, h - 1, radius, `fill="none" stroke="${xml(match[1])}" stroke-width="1"`);
        }
        if (st.overflow === 'hidden')
            body = `<g clip-path="url(#${clip(x, y, w, h, radius)})">${body}</g>`;
        if (st.filter) {
            const blur = parseFloat(/blur\(([^)]+)/.exec(st.filter)?.[1] || 0), sat = parseFloat(/saturate\(([^)]+)/.exec(st.filter)?.[1] || 1), id = def(`<filter id="$ID" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${blur}"/><feColorMatrix type="saturate" values="${sat}"/></filter>`);
            body = `<g filter="url(#${id})">${body}</g>`;
        }
        if (box.text && s.textShadow)
            body = `<g filter="url(#${shadowFilter(s.textShadow, true)})">${body}</g>`;
        if (st.opacity != null)
            body = `<g opacity="${Number(st.opacity)}">${body}</g>`;
        if (st.transform) {
            let transform = '';
            const origin = (st.transformOrigin || '50% 50%').split(/\s+/), ox = x + length(origin[0], w, s), oy = y + length(origin[1] || origin[0], h, s);
            for (const m of st.transform.matchAll(/(rotate|scale|translate)\(([^)]+)\)/g)) {
                if (m[1] === 'rotate')
                    transform += `rotate(${parseFloat(m[2])} ${num(ox)} ${num(oy)}) `;
                else if (m[1] === 'scale')
                    transform += `translate(${num(ox)} ${num(oy)}) scale(${Number(m[2])}) translate(${-ox} ${-oy}) `;
                else
                    transform += `translate(${m[2].replace(/px|,/g, ' ')}) `;
            }
            if (transform)
                body = `<g transform="${transform.trim()}">${body}</g>`;
        }
        const data = Object.entries(node.props).filter(([k]) => /^data-promotion-[a-z-]+$/.test(k)).map(([k, val]) => ` ${k}="${xml(val)}"`).join('');
        return data ? `<g${data}>${body}</g>` : body;
    }
    if (v.nativeTrace) {
        const trace = (b, x = 0, y = 0) => { x += b.x; y += b.y; v.nativeTrace.push({ tag: b.node.tag, text: b.text?.lines.flat().map(r => r.text).join(''), lineWidths:b.text?.lines.map(line=>line.reduce((sum,r)=>sum+advance(r.text,r.s),0)),x, y, w: b.w, h: b.h, style: b.st }); b.children.forEach(c => trace(c, x, y)); };
        trace(l);
    }
    const body = paint(l), dx = parseFloat(v.dx) || 0;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440" style="display:block;width:100%;height:100%" data-promotion-svg="${xml(v.nativeCode)}" role="img" aria-label="${xml(v.name)}"><defs>${defs.join('')}</defs><g transform="translate(${dx} 0)">${body}</g></svg>`;
    const bytes=(key.length+svg.length)*2;
    if(!v.nativeTrace&&bytes<256*1024){
        scenes.set(key,svg);sceneBytes+=bytes;
        while(scenes.size>64||sceneBytes>4*1024*1024){const[first,value]=scenes.entries().next().value;scenes.delete(first);sceneBytes-=(first.length+value.length)*2;}
    }
    return svg;
}
module.exports = { vnode, sceneSvg, layout, advance, inherited, fonts };
