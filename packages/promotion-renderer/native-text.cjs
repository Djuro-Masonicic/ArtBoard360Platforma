// Browser-safe font contract. Alcyone stays primary; only missing Latin/Cyrillic
// glyphs use the bundled DejaVu Sans faces. Never use machine-dependent fonts.
const primary = require('./svg-font-metrics.json');
const fallback = require('./svg-fallback-metrics.json');
const normalizeText = value => String(value ?? '').normalize('NFC');
const allowedFallback = code => code === 0x301 || code >= 0x20 && code <= 0x24f || code >= 0x400 && code <= 0x52f || code >= 0x1e00 && code <= 0x1eff;
function textFont(character) {
  const code = character.codePointAt(0);
  if (/\p{Cf}/u.test(character) || /\p{Cc}/u.test(character)) return null;
  // Fonts may map Unicode noncharacters to .notdef; those are never valid input.
  if (code >= 0xfdd0 && code <= 0xfdef || (code & 0xffff) >= 0xfffe) return null;
  if (primary.widths[code] !== undefined) return 'Alcyone';
  return allowedFallback(code) && fallback.Regular.widths[code] !== undefined && fallback.Bold.widths[code] !== undefined ? 'ArtBoard Cyrillic' : null;
}
function unsupportedCharacters(value) {
  const text=normalizeText(value);
  return [...new Set([text,text.toUpperCase(),text.toLowerCase()].flatMap(value => [...value].filter((c,i,chars) => {
    // Montenegrin Cyrillic S/Z acute has no NFC precomposed code point.
    // Only these explicit combining sequences use the fallback's mark anchors.
    if(c==='\u0301')return !/[\u0421\u0441\u0417\u0437]/u.test(chars[i-1]||'');
    if(/\p{M}/u.test(c)&&!textFont(chars[i-1]||''))return true;
    return !textFont(c)&&!/[\t\r\n]/.test(c);
  })))];
}
function fontRuns(value) {
  const runs = [];
  for (const c of normalizeText(value)) {
    const family = textFont(c);
    if (!family) throw new Error('Unsupported promotion character U+' + c.codePointAt(0).toString(16).toUpperCase());
    const last = runs.at(-1);
    if (last?.family === family) last.text += c;
    else runs.push({family, text:c});
  }
  return runs;
}
function extendedMetrics(base, weight) {
  const extra = fallback[weight >= 600 ? 'Bold' : 'Regular'];
  const widths = {...base.widths};
  for (const [code, width] of Object.entries(extra.widths)) if (widths[code] === undefined && allowedFallback(Number(code))) widths[code] = width;
  // Fontkit/browser kerning never crosses a font boundary.
  const kern = {...base.kern};
  for (const [pair, value] of Object.entries(extra.kern)) if ([...pair].every(c => textFont(c) === 'ArtBoard Cyrillic')) kern[pair] = value;
  return {...base, widths, kern};
}
function normalizeConfig(config) {
  const copy = {...config};
  for (const key of ['name','instagram','title','description','collectionTitle','publicationTitle']) if (typeof copy[key] === 'string') copy[key] = normalizeText(copy[key]);
  if (copy.artworkEdits) copy.artworkEdits = copy.artworkEdits.map(edit => ({...edit, ...(typeof edit.title === 'string' ? {title:normalizeText(edit.title)} : {}), ...(typeof edit.description === 'string' ? {description:normalizeText(edit.description)} : {})}));
  return JSON.stringify(copy) === JSON.stringify(config) ? config : copy;
}
function normalizeSource(source) {
  return {...source, name:normalizeText(source.name), shortUrl:normalizeText(source.shortUrl), works:source.works.map(work => ({...work, ...(typeof work.title === 'string' ? {title:normalizeText(work.title)} : {}), ...(typeof work.description === 'string' ? {description:normalizeText(work.description)} : {})}))};
}
function promotionTextIssues(config, source) {
  const fields = [['name','Ime na objavi'],['instagram','Instagram'],['title','Naslov rada'],['description','Opis'],['collectionTitle','Naziv kolekcije'],['publicationTitle','Naslov objave']].map(([field,label]) => ({field,label,value:config[field]}));
  for (const edit of config.artworkEdits || []) for (const key of ['title','description']) if (edit[key] !== undefined) fields.push({field:'artworkEdits.'+edit.artworkId+'.'+key,label:key==='title'?'Naslov rada':'Opis rada',value:edit[key]});
  if (source) {
    if (config.template === 6) fields.push({field:'source.name',label:'Ime na profilu',value:source.name});
    if ([2,3,6].includes(config.template)) fields.push({field:'source.shortUrl',label:'Link profila',value:source.shortUrl});
    for (const id of config.artworkIds || []) {
      const work = source.works.find(w => w.id === id), edit = config.artworkEdits?.find(e => e.artworkId === id);
      if (!work) continue;
      // Replaced source text is not rendered and must not block generation.
      if (edit?.title === undefined) fields.push({field:'works.'+id+'.title',label:'Naslov izabranog rada',value:work.title});
      if (edit?.description === undefined) fields.push({field:'works.'+id+'.description',label:'Opis izabranog rada',value:(work.description || config.description || '').slice(0,120)});
    }
  }
  return fields.flatMap(({field,label,value}) => {
    const characters = unsupportedCharacters(value);
    if (!characters.length) return [];
    const codes = characters.slice(0,5).map(c => 'U+'+c.codePointAt(0).toString(16).toUpperCase()).join(', ');
    return [{field, characters, message:`${label}: ukloni emoji ili nepodržane znakove (${codes}). Podržana su latinična i ćirilična slova.`}];
  });
}
module.exports = {normalizeText, textFont, fontRuns, extendedMetrics, unsupportedCharacters, normalizeConfig, normalizeSource, promotionTextIssues};
