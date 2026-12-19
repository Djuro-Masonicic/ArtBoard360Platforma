'use strict';

// Gift print export: read-only DB snapshot + the existing No Cover renderer.
// No application bootstrap, emails, R2 uploads, drafts, versions or quota writes.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const req = createRequire(path.resolve(__dirname, '../apps/api/package.json'));
const root = path.resolve(__dirname, '..');
const directory = path.join(root, '.data/qr-cards-all-artists-20261219');
const excluded = new Set(['djuro-masonicic', 'djuro-masonicic-2', 'djuro-masonicic-3', 'djuro-masonicic-4', 'artboard-test-20261208']);
const { normalizeCardSocialContact, cardDimensions } = req('@artboard/qr-card-renderer');
const { isEmail } = req('class-validator');
const sha = value => createHash('sha256').update(value).digest('hex');
const event = value => console.log(JSON.stringify(value));
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function environment() {
  const dotenv = req('dotenv');
  return { ...dotenv.parse(fs.readFileSync(path.join(root, '.env'))), ...dotenv.parse(fs.readFileSync(path.join(process.env.USERPROFILE || process.env.HOME, '.artboard-secrets/allsecure.env'))) };
}

function contactsFor(artist) {
  const contacts = {
    email: (artist.email || '').trim(),
    instagram: normalizeCardSocialContact('instagram', artist.instagram || ''),
    behance: normalizeCardSocialContact('behance', artist.behance || ''),
    phone: (artist.phone || '').trim(),
  };
  if (contacts.email && !isEmail(contacts.email)) throw Error('INVALID_EMAIL');
  if (contacts.instagram === null || contacts.behance === null) throw Error('INVALID_SOCIAL_CONTACT');
  if (contacts.phone && !/^[+\d\s()./-]{3,40}$/.test(contacts.phone)) throw Error('INVALID_PHONE');
  const selectedContacts = [];
  if (contacts.email) selectedContacts.push('email');
  if (contacts.instagram) selectedContacts.push('instagram');
  if (contacts.behance) selectedContacts.push('behance');
  else if (contacts.phone) selectedContacts.push('phone');
  if (!selectedContacts.length) throw Error('NO_AVAILABLE_CONTACTS');
  return { contacts, selectedContacts };
}

function siteBase(base) {
  const origin = new URL(base);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.port || origin.search || origin.hash || !['', '/', '/artboard', '/artboard/'].includes(origin.pathname)) throw Error('HTTPS_SITE_ORIGIN_REQUIRED');
  return origin.origin + origin.pathname.replace(/\/$/, '');
}

function profileUrl(base, slug) {
  const prefix = siteBase(base);
  if (!/^[a-z0-9-]+$/.test(slug)) throw Error('INVALID_ARTIST_SLUG');
  return `${prefix}/umjetnik/${slug}`;
}

async function prepare() {
  fs.mkdirSync(directory, { recursive: true });
  const output = path.join(directory, 'source.json');
  if (fs.existsSync(output)) throw Error('SOURCE_ALREADY_EXISTS');
  const env = environment(), address = new URL(env.DIRECT_URL || env.DATABASE_URL);
  if (!/(railway|rlwy)/i.test(address.hostname) || address.hostname.endsWith('.internal')) throw Error('SHARED_PUBLIC_DATABASE_REQUIRED');
  const db = new (req('pg').Client)({ connectionString: address.href, connectionTimeoutMillis: 15000, application_name: 'artboard-read-only-gift-card-export' });
  await db.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await db.query("SET LOCAL statement_timeout='20s'");
    const artists = (await db.query('SELECT a.id,a.name,a.slug,a.email,s.phone FROM "Artist" a LEFT JOIN "ArtistSubmission" s ON s."approvedArtistId"=a.id WHERE NOT a."isDraft" AND NOT a."isArchived" ORDER BY a.name,a.id')).rows;
    const links = (await db.query('SELECT "artistId",platform,url FROM "SocialLink" WHERE platform IN (\'INSTAGRAM\',\'BEHANCE\')')).rows;
    const rows = artists.filter(artist => !excluded.has(artist.slug)).map(artist => {
      const data = { ...artist, instagram: links.find(link => link.artistId === artist.id && link.platform === 'INSTAGRAM')?.url || '', behance: links.find(link => link.artistId === artist.id && link.platform === 'BEHANCE')?.url || '' };
      return { id: data.id, name: data.name, slug: data.slug, ...contactsFor(data) };
    });
    if (rows.length !== 71) throw Error('ARTIST_COUNT_CHANGED_REVIEW_REQUIRED');
    await db.query('COMMIT');
    const source = { capturedAt: new Date().toISOString(), databaseReadOnly: true, excludedSlugs: [...excluded], format: 'standard', templateId: 'no-cover', cardColor: 'light', artists: rows };
    fs.writeFileSync(output, JSON.stringify(source, null, 2), { flag: 'wx', mode: 0o600 });
    event({ stage: 'prepared', artists: rows.length, withBehance: rows.filter(a => a.selectedContacts.includes('behance')).length, withPhoneFallback: rows.filter(a => a.selectedContacts.includes('phone')).length, missingInstagram: rows.filter(a => !a.contacts.instagram).map(a => a.name) });
  } catch (error) { await db.query('ROLLBACK'); throw error; }
  finally { await db.end(); }
}

async function decodeQr(body, expectedUrl) {
  const { data, info } = await req('sharp')(body).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const result = req('jsqr')(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), info.width, info.height, { inversionAttempts: 'dontInvert' });
  if (result?.data !== expectedUrl) throw Error('QR_DECODE_MISMATCH');
}

async function verifyPdf(pdf, expectedUrl, pdfjs, canvas, dimensions) {
  const loading = pdfjs.getDocument({ data: new Uint8Array(pdf), verbosity: 0, useSystemFonts: false, isEvalSupported: false });
  const document = await loading.promise;
  try {
    if (document.numPages !== 2) throw Error('PDF_MUST_HAVE_FRONT_AND_BACK');
    const page = await document.getPage(2), viewport = page.getViewport({ scale: 300 / 72 });
    const expectedWidth = dimensions.printWidthMm / 25.4 * 300, expectedHeight = dimensions.printHeightMm / 25.4 * 300;
    if (Math.abs(viewport.width - expectedWidth) > 1 || Math.abs(viewport.height - expectedHeight) > 1) throw Error('PRINT_DIMENSIONS_MISMATCH');
    const target = canvas.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvasContext: target.getContext('2d'), canvas: target, viewport }).promise;
    await decodeQr(target.toBuffer('image/png'), expectedUrl);
    page.cleanup();
  } finally { await loading.destroy(); }
}

function manifestCsv(items) {
  const quote = value => { const text = String(value ?? ''); return '"' + (/^[=+\-@]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'; };
  return '\ufeff' + [['Ime', 'Profil', 'Email', 'Instagram', 'Behance', 'Telefon', 'Podaci na kartici', 'Napomena'], ...items.map(item => [item.name, item.profileUrl, item.contacts.email, item.contacts.instagram, item.contacts.behance, item.selectedContacts.includes('phone') ? item.contacts.phone : '', item.selectedContacts.join(', '), !item.contacts.instagram ? 'Instagram nije unesen na profilu' : ''])].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

async function render(site, resume = false, replaceExisting = false) {
  if (!site) throw Error('EXPLICIT_SITE_URL_REQUIRED');
  const source = JSON.parse(fs.readFileSync(path.join(directory, 'source.json'), 'utf8'));
  profileUrl(site, source.artists[0].slug);
  Object.assign(process.env, environment());
  const { QrCardGenerator } = req('./dist/src/modules/qr-cards/qr-card.generator.js');
  const { qrBundle } = req('./dist/src/modules/qr-cards/qr-card.zip.js');
  const generator = new QrCardGenerator({ readQrSourceImage() { throw Error('NO_COVER_EXPORT_MUST_NOT_LOAD_IMAGES'); } });
  const canvas = req('@napi-rs/canvas');
  for (const key of ['DOMMatrix', 'ImageData', 'Path2D']) if (!globalThis[key] && canvas[key]) globalThis[key] = canvas[key];
  const { pathToFileURL } = require('node:url');
  const pdfjs = await import(pathToFileURL(req.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const dimensions = cardDimensions('standard'), bundle = [], results = [];
  const cards = path.join(directory, 'kartice');
  fs.mkdirSync(cards, { recursive: true });
  const job = { startedAt: new Date().toISOString(), site: siteBase(site), artists: source.artists.length, format: '85x55mm', templateId: 'no-cover', cardColor: 'light' };
  try {
    const response = await fetch(profileUrl(site, source.artists[0].slug), { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(15000) });
    job.domainReadiness = { checkedAt: new Date().toISOString(), status: response.status, ready: response.status >= 200 && response.status < 400 };
  } catch { job.domainReadiness = { checkedAt: new Date().toISOString(), status: null, ready: false }; }
  const jobFile = path.join(directory, 'job.json');
  if (fs.existsSync(jobFile)) {
    const previous = JSON.parse(fs.readFileSync(jobFile, 'utf8'));
    if (replaceExisting) {
      const backup = path.join(directory, 'NE-KORISTITI-stara-putanja', sha(JSON.stringify(previous)).slice(0, 12));
      fs.mkdirSync(backup, { recursive: true });
      for (const name of ['job.json', 'verification.json', 'ArtBoard-QR-kartice-No-Cover-Svijetle-85x55mm.zip']) if (fs.existsSync(path.join(directory, name))) fs.copyFileSync(path.join(directory, name), path.join(backup, name));
      fs.writeFileSync(jobFile, JSON.stringify(job, null, 2), { mode: 0o600 });
    } else {
      if (!resume || previous.site !== job.site || previous.artists !== job.artists || previous.format !== job.format || previous.templateId !== job.templateId || previous.cardColor !== job.cardColor) throw Error('EXISTING_EXPORT_REQUIRES_SAME_SETTINGS_AND_RESUME');
      job.startedAt = previous.startedAt;
    }
  } else fs.writeFileSync(jobFile, JSON.stringify(job, null, 2), { flag: 'wx', mode: 0o600 });
  for (const [index, artist] of source.artists.entries()) {
    const targetUrl = profileUrl(site, artist.slug);
    const config = { name: artist.name, contacts: artist.contacts, selectedContacts: artist.selectedContacts, imageId: '', format: 'standard', templateId: 'no-cover', variant: 'standard', cardColor: 'light', language: 'ME', backTitle: 'profile' };
    const files = await generator.generate({ config, profileUrl: targetUrl, avatar: null, cover: null });
    await decodeQr(files.back, targetUrl);
    await verifyPdf(files.pdf, targetUrl, pdfjs, canvas, dimensions);
    const folder = path.join(cards, artist.slug); fs.mkdirSync(folder, { recursive: true });
    const artifacts = [[`${artist.slug}-stampa.pdf`, files.pdf], [`${artist.slug}-prednja.png`, files.front], [`${artist.slug}-zadnja.png`, files.back]];
    for (const [name, body] of artifacts) { fs.writeFileSync(path.join(folder, name), body); bundle.push({ name: `kartice/${artist.slug}/${name}`, body }); }
    results.push({ ...artist, profileUrl: targetUrl, pngQrVerified: true, printPdfQrVerified: true, pdfPages: 2, pdfSha256: sha(files.pdf), pdf: `kartice/${artist.slug}/${artist.slug}-stampa.pdf`, front: `kartice/${artist.slug}/${artist.slug}-prednja.png`, back: `kartice/${artist.slug}/${artist.slug}-zadnja.png` });
    if ((index + 1) % 10 === 0 || index === source.artists.length - 1) event({ stage: 'rendered-and-qr-verified', completed: index + 1, total: source.artists.length });
  }
  const gallery = `<!doctype html><html lang="sr-Latn"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ArtBoard — QR kartice za umjetnike</title><style>body{font:16px Arial,sans-serif;background:#f5f5f7;color:#282a2f;max-width:1200px;margin:40px auto;padding:0 20px}article{background:white;border-radius:20px;padding:24px;margin:24px 0}section{display:grid;grid-template-columns:1fr 1fr;gap:20px}img{width:100%;border:1px solid #eee}a{color:inherit}small{color:#666}@media(max-width:650px){section{grid-template-columns:1fr}}</style><h1>ArtBoard — QR kartice</h1><p>71 umjetnik · No Cover · svijetla · 85 × 55 mm · ${escape(job.site)}</p>${results.map(item => `<article><h2>${escape(item.name)}</h2><p><a href="${escape(item.pdf)}">PDF za štampu</a> · <a href="${escape(item.profileUrl)}">Profil umjetnika</a></p>${!item.contacts.instagram ? '<p><small>Instagram nije unesen na profilu.</small></p>' : ''}<section><img loading="lazy" src="${escape(item.front)}" alt="Prednja strana"><img loading="lazy" src="${escape(item.back)}" alt="Zadnja strana"></section></article>`).join('')}</html>`;
  const readme = `ArtBoard — QR kartice za umjetnike\n\n${results.length} umjetnika. Testni profili su izostavljeni.\nDizajn: No Cover (Clean), svijetla varijanta.\nFormat: 85 × 55 mm; PDF uključuje 3 mm prepusta i oznake reza (91 × 61 mm).\nSvaki PDF ima dvije strane: prednja, pa zadnja. PNG fajlovi su bez prepusta, 300 DPI.\nOtvorite PREGLED.html za pregled svih kartica.\n\nKontakti: email, Instagram i Behance. Ako nema Behance, telefon ako postoji. Nedostajući podaci nijesu izmišljeni.\nInstagram nedostaje: ${results.filter(a => !a.contacts.instagram).map(a => a.name).join(', ')}.\n\nQR odredište: ${job.site}/umjetnik/<slug>.\nProvjera: svaki QR je dekodiran iz zadnjeg PNG-a i iz rasterizovane PDF strane za štampu.\nŠtampa: stvarna veličina / 100%, bez Fit to page.\nNijesu mijenjani nalozi, draftovi, kvote ili billing podaci; mailovi nijesu slati.\n`;
  const readinessNote = job.domainReadiness.ready ? '' : `PRIJE ŠTAMPE: adrese profila na ${job.site}/umjetnik/... još nijesu potvrđene kao dostupne (HTTP ${job.domainReadiness.status ?? 'nedostupan'} pri izvozu). Novi sajt treba povezati sa ovim domenom i provjeriti skeniranje na telefonu prije slanja u štampu. /artboard je početna stranica platforme; kartice vode direktno na /umjetnik/<slug>.`;
  const extras = [{ name: 'PREGLED.html', body: Buffer.from(readinessNote ? gallery.replace('<h1>', `<aside style="padding:20px;background:#fff3cd;border-radius:12px">${escape(readinessNote)}</aside><h1>`) : gallery) }, { name: 'SPISAK-UMJETNIKA.csv', body: Buffer.from(manifestCsv(results)) }, { name: 'UPUTSTVO.txt', body: Buffer.from(readinessNote ? readinessNote + '\n\n' + readme : readme) }];
  for (const file of extras) { fs.writeFileSync(path.join(directory, file.name), file.body); bundle.push(file); }
  const zip = path.join(directory, 'ArtBoard-QR-kartice-No-Cover-Svijetle-85x55mm.zip'); fs.writeFileSync(zip, qrBundle(bundle));
  const verification = { ...job, completedAt: new Date().toISOString(), generated: results.length, verifiedQrPng: results.length, verifiedQrPrintPdf: results.length, bytes: fs.statSync(zip).size, zipSha256: sha(fs.readFileSync(zip)), files: results };
  fs.writeFileSync(path.join(directory, 'verification.json'), JSON.stringify(verification, null, 2), { mode: 0o600 });
  event({ stage: 'finished', artists: results.length, qrChecks: results.length * 2, zip: path.relative(root, zip), bytes: verification.bytes, databaseWrites: false, emailsSent: false });
}

module.exports = { contactsFor, profileUrl, manifestCsv, siteBase };
if (require.main === module) {
  const args = process.argv.slice(2);
  (args[0] === 'prepare' ? prepare() : args[0] === 'render' ? render(args.find(value => value.startsWith('--site-url='))?.slice(11), args.includes('--resume'), args.includes('--replace-existing')) : Promise.reject(Error('MODE_REQUIRED_prepare_OR_render')))
    .catch(error => {
      event({ stage: 'fatal', error: /^[A-Z0-9_]+$/.test(error.message || '') ? error.message : error.code || error.name });
      if (process.env.QR_EXPORT_DEBUG === '1' && error instanceof TypeError) console.error(error.stack?.replace(/https?:\/\/[^\s)]+/g, '[URL]').split('\n').slice(0, 8).join('\n'));
      process.exitCode = 1;
    });
}
