// Build browser-safe metrics from repository fonts. No image/provider access.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { createHash } = require('node:crypto');
const fontkit = createRequire(require.resolve('pdfkit'))('fontkit');
const root = path.resolve(__dirname, '../../..');
function generate(cut) {
const bytes = fs.readFileSync(path.join(root, `apps/web/app/fonts/Alcyone-${cut}.woff2`));
const font = fontkit.create(bytes), widths = {}, kern = {};
const characters = font.characterSet.filter(c => c >= 32).map(c => String.fromCodePoint(c));
for (const c of characters) widths[c.codePointAt(0)] = font.glyphForCodePoint(c.codePointAt(0)).advanceWidth / font.unitsPerEm;
for (const left of characters) for (const right of characters) {
  const run = font.layout(left + right, { liga: false, clig: false });
  const diff = run.positions.reduce((sum, p) => sum + p.xAdvance, 0) / font.unitsPerEm - widths[left.codePointAt(0)] - widths[right.codePointAt(0)];
  if (Math.abs(diff) > 0.000001) kern[left + right] = Math.round(diff * 1000000) / 1000000;
}
return {
  font: `Alcyone-${cut}.woff2`, sha256: createHash('sha256').update(bytes).digest('hex'),
  ascent: font.ascent / font.unitsPerEm, descent: font.descent / font.unitsPerEm, widths, kern,
};
}
const bold=generate('Bold'),cuts=Object.fromEntries(['Regular','Medium','SemiBold','Black'].map(cut=>[cut,generate(cut)]));
fs.writeFileSync(path.join(root,'packages/promotion-renderer/svg-font-metrics.json'),JSON.stringify(bold)+'\n');
fs.writeFileSync(path.join(root,'packages/promotion-renderer/svg-type-metrics.json'),JSON.stringify(cuts)+'\n');
console.log(JSON.stringify({cuts:['Bold',...Object.keys(cuts)],characters:Object.keys(bold.widths).length}));
