#!/usr/bin/env node
'use strict';

// Copies original, already-public artwork files only. No database client,
// application bootstrap, payment calls, image conversion or object deletion.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const apiRequire = createRequire(path.resolve(__dirname, '../apps/api/package.json'));
const root = path.resolve(__dirname, '..');
const WEBFLOW_HOSTS = new Set(['cdn.prod.website-files.com', 'uploads-ssl.webflow.com', 'assets.website-files.com']);
const MAX_BYTES = 64 * 1024 * 1024;
const hash = value => createHash('sha256').update(value).digest('hex');
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const event = value => process.stdout.write(JSON.stringify(value) + '\n');

function sourceUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !WEBFLOW_HOSTS.has(url.hostname)) return null;
    url.hash = '';
    return url.href;
  } catch { return null; }
}

function addAsset(assets, value, reference) {
  const url = sourceUrl(value);
  if (!url) return;
  let asset = assets.get(url);
  if (!asset) { asset = { id: hash(url), sourceUrl: url, references: [], status: 'pending' }; assets.set(url, asset); }
  if (!asset.references.some(item => JSON.stringify(item) === JSON.stringify(reference))) asset.references.push(reference);
}

async function limitedResponse(response, limit = MAX_BYTES) {
  if (Number(response.headers.get('content-length') || 0) > limit) throw Error('FILE_SIZE_LIMIT');
  if (!response.body) throw Error('EMPTY_RESPONSE');
  const parts = []; let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > limit) throw Error('FILE_SIZE_LIMIT');
    parts.push(Buffer.from(part));
  }
  return Buffer.concat(parts);
}

async function downloadOriginal(value) {
  let current = sourceUrl(value);
  if (!current) throw Error('SOURCE_NOT_ALLOWED');
  for (let redirects = 0; redirects < 4; redirects++) {
    const response = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(60000) });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      current = location && sourceUrl(new URL(location, current).href);
      if (!current) throw Error('REDIRECT_NOT_ALLOWED');
      continue;
    }
    if (!response.ok) { await response.body?.cancel(); throw Error(`SOURCE_HTTP_${response.status}`); }
    return limitedResponse(response);
  }
  throw Error('REDIRECT_LIMIT');
}

async function publicJson(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error(`INVENTORY_HTTP_${response.status}`);
  return JSON.parse((await limitedResponse(response, 24 * 1024 * 1024)).toString('utf8'));
}

async function parallel(items, concurrency, work) {
  let index = 0;
  const results = await Promise.allSettled(Array.from({ length: concurrency }, async () => {
    while (index < items.length) { const current = index++; await work(items[current], current); }
  }));
  const failed = results.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
}

async function inventory(apiBase, csvFile) {
  const assets = new Map(); const artists = []; let expectedTotal = null;
  if (apiBase) {
    const base = new URL(apiBase);
    if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) throw Error('INVALID_PUBLIC_API_URL');
    for (let page = 1; page <= 100; page++) {
      const url = new URL(`${base.pathname.replace(/\/$/, '')}/artists`, base.origin);
      url.search = new URLSearchParams({ page: String(page), pageSize: '100', includeNsfw: 'true' });
      const result = await publicJson(url);
      if (!Array.isArray(result.items) || !result.meta) throw Error('INVALID_ARTIST_LIST');
      expectedTotal ??= result.meta.total;
      if (result.meta.total !== expectedTotal) throw Error('ARTIST_LIST_CHANGED_DURING_INVENTORY');
      artists.push(...result.items.map(({ id, slug }) => ({ id, slug })));
      if (page >= result.meta.totalPages) break;
    }
    if (artists.length !== expectedTotal || new Set(artists.map(a => a.id)).size !== artists.length) throw Error('INCOMPLETE_ARTIST_LIST');
    let completed = 0;
    await parallel(artists, 4, async artist => {
      const detail = await publicJson(new URL(`${base.pathname.replace(/\/$/, '')}/artists/${encodeURIComponent(artist.slug)}`, base.origin));
      if (detail.id !== artist.id || !Array.isArray(detail.artworks)) throw Error('INVALID_ARTIST_DETAIL');
      for (const work of detail.artworks) addAsset(assets, work.imageUrl, { source: 'public-api', artistId: artist.id, slug: artist.slug, artworkId: work.id });
      completed++;
      if (completed % 20 === 0) event({ stage: 'inventory', profilesRead: completed, profilesTotal: artists.length });
    });
  }
  let csvArtists = 0;
  if (csvFile) {
    const rows = apiRequire('csv-parse/sync').parse(fs.readFileSync(csvFile, 'utf8'), { columns: true, skip_empty_lines: true, trim: true, relax_column_count: true });
    for (const row of rows) {
      if (!row['First and last name'] && !row.Name) continue;
      csvArtists++;
      for (const value of (row.Art || '').split(';').map(value => value.trim()).filter(Boolean)) addAsset(assets, value, { source: 'legacy-csv', slug: row.Slug || null });
    }
  }
  return { version: 1, createdAt: new Date().toISOString(), apiBase: apiBase || null, publicProfiles: artists.length, csvArtists,
    scope: 'Artwork.imageUrl and original CSV Art links; no profiles/covers/snapshots changed', assets: [...assets.values()].sort((a, b) => a.sourceUrl.localeCompare(b.sourceUrl)) };
}

function summary(manifest) {
  const counts = { assets: manifest.assets.length, verified: 0, failed: 0, pending: 0, bytes: 0, uniqueR2Objects: 0, publicArtworkReferences: 0, publicLegacyAssets: 0, csvOnlyAssets: 0 };
  const keys = new Set();
  for (const asset of manifest.assets) {
    if (asset.status === 'verified') { counts.verified++; counts.bytes += asset.sizeBytes; keys.add(asset.key); }
    else if (asset.status === 'failed') counts.failed++;
    else counts.pending++;
    const references = asset.references.filter(ref => ref.source === 'public-api');
    counts.publicArtworkReferences += references.length;
    if (references.length) counts.publicLegacyAssets++; else counts.csvOnlyAssets++;
  }
  counts.uniqueR2Objects = keys.size;
  return counts;
}

let manifestWrites = Promise.resolve();
function writeManifest(file, manifest) {
  const payload = JSON.stringify(manifest, null, 2);
  const write = manifestWrites.catch(() => {}).then(async () => {
    const temporary = `${file}.${process.pid}.tmp`;
    for (let attempt = 0; attempt < 10; attempt++) {
      try { fs.writeFileSync(temporary, payload); fs.renameSync(temporary, file); return; }
      catch (error) {
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt === 9) throw error;
        await sleep(100 * (attempt + 1));
      }
    }
  });
  manifestWrites = write;
  return write;
}

function artworkMetadata(metadata) {
  const formats = { jpeg: ['jpg', 'image/jpeg'], png: ['png', 'image/png'], webp: ['webp', 'image/webp'], avif: ['avif', 'image/avif'], heif: ['heif', 'image/heif'], gif: ['gif', 'image/gif'], tiff: ['tiff', 'image/tiff'], svg: ['svg', 'image/svg+xml'], jp2: ['jp2', 'image/jp2'] };
  const format = metadata.format === 'heif' && metadata.compression === 'av1' ? 'avif' : metadata.format;
  if (!formats[format] || !metadata.width || !metadata.height) throw Error('INVALID_IMAGE');
  const [extension, contentType] = formats[format];
  return { extension, contentType, width: metadata.width, height: metadata.height, pages: metadata.pages || 1 };
}

function destinationKey(asset, digest, extension) {
  let key = asset.destinationKey || (asset.destinationStem ? `${asset.destinationStem.replaceAll('{sha256}', digest.slice(0, 12))}.${extension}` : `legacy-webflow/artworks/${digest}.${extension}`);
  if (typeof key !== 'string' || key.length > 700 || /[\\\x00-\x1f?#]/.test(key) || key.split('/').some(part => !part || part === '.' || part === '..') || !/^(artists\/|portfolios\/|legacy-webflow\/)/.test(key)) throw Error('INVALID_DESTINATION_KEY');
  return key;
}

const objectUrl = (base, key) => `${base.replace(/\/$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`;

async function verifyBody(body, expectedHash, expectedSize) {
  if (!body) throw Error('R2_EMPTY_OBJECT');
  const digest = createHash('sha256'); let size = 0;
  for await (const part of body) {
    size += part.length;
    if (size > expectedSize) throw Error('R2_SIZE_MISMATCH');
    digest.update(part);
  }
  if (size !== expectedSize || digest.digest('hex') !== expectedHash) throw Error('R2_CONTENT_MISMATCH');
}

async function copyAssets(manifest, directory, environment) {
  const required = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_PUBLIC_URL'];
  if (required.some(key => !environment[key])) throw Error('R2_NOT_CONFIGURED');
  if (environment.R2_BUCKET_NAME === environment.R2_PRIVATE_PDF_BUCKET_NAME) throw Error('PUBLIC_AND_PRIVATE_BUCKET_MUST_DIFFER');
  const base = new URL(environment.R2_PUBLIC_URL);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) throw Error('INVALID_PUBLIC_R2_URL');
  const target = { bucket: environment.R2_BUCKET_NAME, publicBase: base.href.replace(/\/$/, '') };
  if (manifest.target && JSON.stringify(manifest.target) !== JSON.stringify(target)) throw Error('RESUME_TARGET_CHANGED');
  manifest.target = target;
  const { S3Client, PutObjectCommand, GetObjectCommand } = apiRequire('@aws-sdk/client-s3');
  const storage = new S3Client({ region: 'auto', endpoint: `https://${environment.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: environment.R2_ACCESS_KEY_ID, secretAccessKey: environment.R2_SECRET_ACCESS_KEY }, maxAttempts: 3 });
  const objects = path.join(directory, 'originals'); fs.mkdirSync(objects, { recursive: true });
  const file = path.join(directory, 'manifest.json');
  let completed = 0;
  const work = manifest.assets.filter(asset => asset.status !== 'verified');
  event({ stage: 'copy-start', pending: work.length, alreadyVerified: manifest.assets.length - work.length, databaseWrites: false });
  try {
    await parallel(work, 4, async asset => {
      try {
        let body;
        if (asset.sha256 && asset.localFile && path.basename(asset.localFile) === asset.localFile) {
          try { const saved = fs.readFileSync(path.join(objects, asset.localFile)); if (hash(saved) === asset.sha256) body = saved; } catch { /* Download missing local original again. */ }
        }
        if (!body) {
          for (let attempt = 0; attempt < 3; attempt++) {
            try { body = await downloadOriginal(asset.sourceUrl); break; }
            catch (error) { if (attempt === 2 || /SOURCE_HTTP_4(00|01|03|04|10)|NOT_ALLOWED|SIZE_LIMIT|REDIRECT_LIMIT/.test(error.message)) throw error; await sleep(1000 * (attempt + 1)); }
          }
        }
        const metadata = artworkMetadata(await apiRequire('sharp')(body, { animated: true }).metadata());
        const digest = hash(body), localFile = `${digest}.${metadata.extension}`, key = destinationKey(asset, digest, metadata.extension);
        fs.writeFileSync(path.join(objects, localFile), body);
        Object.assign(asset, metadata, { sha256: digest, sizeBytes: body.length, localFile, key, publicUrl: objectUrl(target.publicBase, key) });
        try {
          await storage.send(new PutObjectCommand({ Bucket: target.bucket, Key: key, Body: body, ContentLength: body.length,
            ContentType: metadata.contentType, CacheControl: 'public, max-age=31536000, immutable', IfNoneMatch: '*', Metadata: { sha256: digest } }), { abortSignal: AbortSignal.timeout(60000) });
        } catch (error) { if (error.$metadata?.httpStatusCode !== 412) throw error; }
        const stored = await storage.send(new GetObjectCommand({ Bucket: target.bucket, Key: key }), { abortSignal: AbortSignal.timeout(60000) });
        await verifyBody(stored.Body, digest, body.length);
        asset.r2Verified = true;
        const published = await fetch(asset.publicUrl, { redirect: 'error', signal: AbortSignal.timeout(60000) });
        if (!published.ok) { await published.body?.cancel(); throw Error(`PUBLIC_R2_HTTP_${published.status}`); }
        await verifyBody(published.body, digest, body.length);
        asset.status = 'verified'; asset.verifiedAt = new Date().toISOString(); delete asset.error;
      } catch (error) {
        asset.status = 'failed';
        asset.error = /^[A-Z0-9_]+$/.test(error.message || '') ? error.message : `${error.name || 'ERROR'}${error.$metadata?.httpStatusCode ? `_${error.$metadata.httpStatusCode}` : ''}`;
        event({ stage: 'asset-failed', id: asset.id, error: asset.error });
      }
      completed++; manifest.updatedAt = new Date().toISOString(); await writeManifest(file, manifest);
      if (completed % 25 === 0 || completed === work.length) event({ stage: 'copy-progress', completed, planned: work.length, ...summary(manifest) });
    });
  } finally { storage.destroy(); }
  const report = { ...summary(manifest), databaseWrites: false, manifest: path.relative(root, file) };
  fs.writeFileSync(path.join(directory, 'summary.json'), JSON.stringify(report, null, 2));
  event({ stage: 'copy-finished', ...report });
  if (report.failed) process.exitCode = 1;
}

async function main(args = process.argv.slice(2)) {
  const value = name => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const mode = args[0];
  if (!['inventory', 'copy', 'status'].includes(mode)) throw Error('USAGE_inventory_OR_copy_OR_status_WITH_--dir=PATH');
  const directory = path.resolve(root, value('dir') || '.data/webflow-r2-copy-20261219');
  if (!directory.startsWith(path.join(root, '.data') + path.sep)) throw Error('MANIFEST_MUST_BE_UNDER_WORKSPACE_DATA');
  const file = path.join(directory, 'manifest.json');
  if (mode === 'status') { event(summary(JSON.parse(fs.readFileSync(file, 'utf8')))); return; }
  const environment = { ...apiRequire('dotenv').parse(fs.readFileSync(path.join(root, '.env'))), ...process.env };
  if (mode === 'inventory') {
    if (fs.existsSync(file)) throw Error('MANIFEST_ALREADY_EXISTS_USE_NEW_DIRECTORY');
    const apiBase = value('api-url'), csv = args.includes('--include-csv') ? environment.ARTISTS_CSV_PATH : null;
    if (!apiBase && !csv) throw Error('INVENTORY_SOURCE_REQUIRED');
    const manifest = await inventory(apiBase, csv);
    fs.mkdirSync(directory, { recursive: true }); await writeManifest(file, manifest);
    event({ stage: 'inventory-finished', publicProfiles: manifest.publicProfiles, csvArtists: manifest.csvArtists, ...summary(manifest) });
    return;
  }
  if (!args.includes('--upload')) throw Error('COPY_REQUIRES_EXPLICIT_--upload');
  await copyAssets(JSON.parse(fs.readFileSync(file, 'utf8')), directory, environment);
}

module.exports = { sourceUrl, addAsset, artworkMetadata, summary, verifyBody, parallel, writeManifest, destinationKey, objectUrl, copyAssets, downloadOriginal };
if (require.main === module) main().catch(error => { event({ stage: 'fatal', error: /^[A-Z0-9_]+$/.test(error.message || '') ? error.message : error.name || 'ERROR', ...(error.code ? { code: error.code } : {}) }); process.exitCode = 1; });
