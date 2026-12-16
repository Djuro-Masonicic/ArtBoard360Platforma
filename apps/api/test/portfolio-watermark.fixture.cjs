const assert = require('node:assert/strict');

// Check the actual image operation inside the decorative watermark artifact,
// rather than depending on a visible text label (the watermark is a logo).
async function watermarkCount(page) {
  const { OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const list = await page.getOperatorList();
  let inside = false, count = 0;
  for (let index = 0; index < list.fnArray.length; index++) {
    const op = list.fnArray[index], args = list.argsArray[index];
    if ([OPS.beginMarkedContent, OPS.beginMarkedContentProps].includes(op)) inside = args[0] === 'Artifact';
    if (inside && op === OPS.paintImageXObject) count++;
    if (op === OPS.endMarkedContent) inside = false;
  }
  return count;
}
async function assertWatermark(page, expected) {
  assert.equal(await watermarkCount(page), expected ? 1 : 0, 'exactly one logo watermark on preview pages, none on clean exports');
  const content = await page.getTextContent();
  assert(!content.items.some(item => /ARTBOARD PREVIEW/i.test(item.str)), 'the old text watermark is absent');
}
module.exports = { watermarkCount, assertWatermark };
