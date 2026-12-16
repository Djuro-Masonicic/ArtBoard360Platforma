const covers = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
function parseMinimalDesign(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['version', 'cover', 'style', 'nameStyle', 'qrUrl'].includes(key)) || value.version !== 1 || !covers.includes(value.cover)
    || (value.style !== undefined && !['MINIMAL', 'ROUNDED', 'GRADIENT', 'EDITORIAL', 'CARDS', 'BLOCKS'].includes(value.style))) throw Error('Neispravan PDF dizajn.');
  if (value.nameStyle !== undefined && !['BOLD', 'MIXED'].includes(value.nameStyle)) throw Error('Neispravan stil imena.');
  if (value.qrUrl !== undefined) {
    if (typeof value.qrUrl !== 'string' || value.qrUrl.length > 500) throw Error('Neispravan QR link.');
    if (value.qrUrl) { let url; try { url = new URL(value.qrUrl); } catch { throw Error('Neispravan QR link.'); }
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw Error('Neispravan QR link.'); }
  }
  return { version: 1, cover: value.cover, ...(value.style !== undefined ? { style: value.style } : {}),
    ...(value.nameStyle !== undefined ? { nameStyle: value.nameStyle } : {}), ...(value.qrUrl !== undefined ? { qrUrl: value.qrUrl } : {}) };
}
function getMinimalDesign(project) {
  try { return parseMinimalDesign(project?.designConfig?.minimal); } catch { return { version: 1, cover: 'A' }; }
}
function getMinimalDesignLabel(project) {
  const style = getMinimalDesign(project).style;
  return style === 'BLOCKS' ? 'Blok' : style === 'CARDS' ? 'Kartice' : style === 'EDITORIAL' ? 'Editorijal' : style === 'GRADIENT' ? 'Gradijent' : style === 'ROUNDED' ? 'Rounded' : 'Minimal';
}
module.exports = { MINIMAL_COVERS: covers, parseMinimalDesign, getMinimalDesign, getMinimalDesignLabel };
