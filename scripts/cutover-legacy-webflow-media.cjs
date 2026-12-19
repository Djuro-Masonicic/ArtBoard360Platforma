'use strict';
// Standalone storage migration. Never boots the API, sends mail, invokes billing,
// changes schema, or rewrites immutable purchase/export snapshots.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const req = createRequire(path.resolve(__dirname, '../apps/api/package.json'));
const transfer = require('./copy-legacy-webflow-artworks.cjs');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, '.data/webflow-r2-cutover-20261219');
const filename = name => path.join(dir, name);
const digest = value => createHash('sha256').update(value).digest('hex');
const event = value => console.log(JSON.stringify(value));
const identifier = name => '"' + name.replaceAll('"', '""') + '"';
const jsonEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const specs = {
  Artwork: { pairs: { imageUrl: 'storagePath' }, json: [] },
  Artist: { pairs: { profileImageUrl: null, profileThumbnailUrl: null, coverImageUrl: null, thumbnailUrl: null }, json: [] },
  ArtistCollection: { pairs: { coverImageUrl: 'coverImageStoragePath' }, json: [] },
  PortfolioProject: { pairs: { profileImageUrl: 'profileImageStoragePath', coverImageUrl: 'coverImageStoragePath', collectionCoverUrl: 'collectionCoverStoragePath' }, json: ['sourceProfileBaseline'] },
  PortfolioArtwork: { pairs: { imageUrl: 'storagePath' }, json: ['sourceBaseline'] },
  PortfolioCollection: { pairs: { coverImageUrl: 'coverImageStoragePath' }, json: ['sourceBaseline'] },
};

function environment() {
  const dotenv = req('dotenv'), privateFile = path.join(process.env.USERPROFILE || process.env.HOME, '.artboard-secrets/allsecure.env');
  if (!fs.existsSync(privateFile)) throw Error('PRIVATE_CONFIG_REQUIRED');
  const env = { ...dotenv.parse(fs.readFileSync(path.join(root, '.env'))), ...dotenv.parse(fs.readFileSync(privateFile)) };
  const url = new URL(env.DIRECT_URL || env.DATABASE_URL);
  if (env.APP_ENV !== 'staging' || !/(railway|rlwy)/.test(url.hostname) || url.hostname.endsWith('.internal')) throw Error('SHARED_TEST_DATABASE_REQUIRED');
  return { env, database: url.href, fingerprint: digest(JSON.stringify([url.hostname, url.port, url.pathname, url.username])) };
}

async function database(config, work) {
  const client = new (req('pg').Client)({ connectionString: config.database, connectionTimeoutMillis: 15000, application_name: 'artboard-legacy-media-cutover' });
  await client.connect();
  try { return await work(client); } finally { await client.end(); }
}

function slug(value) {
  return String(value || '').replace(/[đĐ]/g, 'dj').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 85) || 'rad';
}

function workStem(row, artistSlug) {
  const title = /[a-f0-9]{20,}/i.test(row.title || '') ? 'rad' : slug(row.title);
  return `artists/${slug(artistSlug)}/artwork/${String((row.orderIndex || 0) + 1).padStart(3, '0')}-${title}-${row.id.slice(0, 8)}-{sha256}`;
}

function strings(value, callback) {
  if (typeof value === 'string') callback(value);
  else if (Array.isArray(value)) value.forEach(item => strings(item, callback));
  else if (value && typeof value === 'object') Object.values(value).forEach(item => strings(item, callback));
}

function replaceUrls(value, map) {
  if (typeof value === 'string') return (map.get(value) || map.get(transfer.sourceUrl(value)))?.publicUrl || value;
  if (Array.isArray(value)) return value.map(item => replaceUrls(item, map));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceUrls(item, map)]));
  return value;
}

function siteSources(assets) {
  const files = [];
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) { if (!['node_modules', '.next', 'fonts'].includes(entry.name)) walk(path.join(directory, entry.name)); }
      else if (/\.(tsx?|css)$/.test(entry.name)) files.push(path.join(directory, entry.name));
    }
  }
  walk(path.join(root, 'apps/web/app')); walk(path.join(root, 'apps/web/components'));
  const replacements = new Map();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const bases = [...new Set(text.match(/https:\/\/(?:cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com|assets\.website-files\.com)\/[a-f0-9]{24}/g) || [])];
    for (const base of bases) {
      replacements.set(base, `legacy-webflow/site/${new URL(base).pathname.slice(1)}`);
      const urls = new Set();
      for (const match of text.matchAll(/https:\/\/(?:cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com|assets\.website-files\.com)\/[^\s"'`<>]+?\.(?:jpe?g|png|webp|avif|gif|svg|ico)/gi)) urls.add(match[0]);
      for (const match of text.matchAll(/["'`]([a-f0-9]{24}_[^"'`\r\n]+\.(?:jpe?g|png|webp|avif|gif|svg|ico))["'`]/gi)) urls.add(`${base}/${match[1]}`);
      for (const url of urls) {
        transfer.addAsset(assets, url, { source: 'site-code', file: path.relative(root, file) });
        const asset = assets.get(transfer.sourceUrl(url));
        if (asset && !asset.destinationStem) asset.destinationKey = `legacy-webflow/site/${decodeURIComponent(new URL(url).pathname.slice(1))}`;
      }
    }
  }
  return [...replacements].map(([from, key]) => ({ from, key }));
}

async function prepare(config) {
  if (fs.existsSync(filename('source.json'))) throw Error('SOURCE_ALREADY_PREPARED');
  fs.mkdirSync(dir, { recursive: true });
  const source = await database(config, async db => {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    try {
      await db.query("SET LOCAL statement_timeout='30s'");
      const tables = {};
      for (const [table, spec] of Object.entries(specs)) {
        const fields = ['id', ...Object.keys(spec.pairs), ...Object.values(spec.pairs).filter(Boolean), ...spec.json];
        const context = table === 'Artwork' ? ['artistId', 'title', 'orderIndex'] : table === 'Artist' ? ['slug'] : table === 'PortfolioArtwork' ? ['portfolioId', 'sourceArtworkId', 'title', 'orderIndex'] : [];
        tables[table] = (await db.query(`SELECT ${[...new Set([...fields, ...context])].map(identifier).join(',')} FROM ${identifier(table)} ORDER BY id`)).rows;
      }
      const retained = [];
      for (const [table, column] of [['PortfolioPurchase', 'snapshot'], ['PortfolioVersion', 'manifest'], ['QrCardExport', 'snapshot'], ['PromotionGeneration', 'snapshot']]) {
        const rows = await db.query(`SELECT id, ${identifier(column)} AS document FROM ${identifier(table)} WHERE ${identifier(column)}::text ~ $1`, ['https://(cdn\\.prod\\.website-files\\.com|uploads-ssl\\.webflow\\.com|assets\\.website-files\\.com)/']);
        for (const row of rows.rows) { const urls = new Set(); strings(row.document, value => { const url = transfer.sourceUrl(value); if (url) urls.add(url); }); retained.push({ table, id: row.id, urls: [...urls] }); }
      }
      await db.query('COMMIT');
      return { fingerprint: config.fingerprint, capturedAt: new Date().toISOString(), tables, retained };
    } catch (error) { await db.query('ROLLBACK'); throw error; }
  });
  const assets = new Map(), artists = new Map(source.tables.Artist.map(row => [row.id, row]));
  const add = (url, reference, stem) => {
    transfer.addAsset(assets, url, reference);
    const asset = assets.get(transfer.sourceUrl(url));
    if (asset && !asset.destinationStem) asset.destinationStem = stem;
  };
  for (const row of source.tables.Artwork) add(row.imageUrl, { source: 'database', table: 'Artwork', id: row.id, field: 'imageUrl' }, workStem(row, artists.get(row.artistId)?.slug || row.artistId));
  for (const row of source.tables.Artist) for (const field of Object.keys(specs.Artist.pairs)) add(row[field], { source: 'database', table: 'Artist', id: row.id, field }, `artists/${slug(row.slug)}/profile/${slug(field)}-{sha256}`);
  for (const [table, rows] of Object.entries(source.tables)) for (const row of rows) {
    for (const field of Object.keys(specs[table].pairs)) add(row[field], { source: 'database', table, id: row.id, field }, `portfolios/${row.portfolioId || row.id}/${slug(field)}-${row.id.slice(0, 8)}-{sha256}`);
    for (const field of specs[table].json) strings(row[field], url => add(url, { source: 'baseline', table, id: row.id, field }, `legacy-webflow/retained/${digest(url).slice(0, 16)}-{sha256}`));
  }
  for (const row of source.retained) for (const url of row.urls) add(url, { source: 'immutable-reference', table: row.table, id: row.id }, `legacy-webflow/retained/${digest(url).slice(0, 16)}-{sha256}`);
  const sites = siteSources(assets);
  const originals = path.join(dir, 'originals'); fs.mkdirSync(originals, { recursive: true });
  const oldDir = path.join(root, '.data/webflow-r2-copy-20261219'), old = JSON.parse(fs.readFileSync(path.join(oldDir, 'manifest.json'), 'utf8'));
  const previous = new Map(old.assets.map(asset => [asset.sourceUrl, asset])); let reused = 0;
  for (const asset of assets.values()) {
    const prior = previous.get(asset.sourceUrl);
    if (prior?.status === 'verified') {
      const body = fs.readFileSync(path.join(oldDir, 'originals', path.basename(prior.localFile)));
      if (digest(body) !== prior.sha256) throw Error('OLD_CACHE_HASH_MISMATCH');
      fs.writeFileSync(path.join(originals, prior.localFile), body);
      asset.sha256 = prior.sha256; asset.localFile = prior.localFile; reused++;
    }
  }
  source.sites = sites;
  fs.writeFileSync(filename('source.json'), JSON.stringify(source, null, 2), { mode: 0o600, flag: 'wx' });
  await transfer.writeManifest(filename('manifest.json'), { version: 1, createdAt: source.capturedAt, scope: 'Readable copies for all mutable DB image fields, immutable compatibility references and site assets', assets: [...assets.values()] });
  event({ stage: 'prepared', assets: assets.size, reusedOriginals: reused, siteBases: sites.length, immutableDocuments: source.retained.length, databaseWrites: false });
}

function makePlan(source, manifest) {
  if (manifest.assets.some(asset => asset.status !== 'verified' || !asset.r2Verified)) throw Error('ALL_ASSETS_MUST_BE_VERIFIED');
  const map = new Map(manifest.assets.map(asset => [asset.sourceUrl, asset])); const updates = [];
  for (const [table, rows] of Object.entries(source.tables)) for (const row of rows) {
    const before = {}, after = {};
    for (const [field, storage] of Object.entries(specs[table].pairs)) {
      const asset = map.get(row[field]) || map.get(transfer.sourceUrl(row[field])); if (!asset) continue;
      before[field] = row[field]; after[field] = asset.publicUrl;
      if (storage) { before[storage] = row[storage]; after[storage] = asset.key; }
    }
    for (const field of specs[table].json) {
      const replacement = replaceUrls(row[field], map);
      if (!jsonEqual(row[field], replacement)) { before[field] = row[field]; after[field] = replacement; }
    }
    if (Object.keys(after).length) updates.push({ table, id: row.id, before, after });
  }
  return { version: 1, fingerprint: source.fingerprint, generatedAt: new Date().toISOString(), updates,
    aliases: Object.fromEntries([...map].map(([old, asset]) => [old, asset.publicUrl])), target: manifest.target };
}

function updateQuery(table, rows, reverse = false) {
  const spec = specs[table]; if (!spec) throw Error('TABLE_NOT_ALLOWED');
  const allowed = new Set([...Object.keys(spec.pairs), ...Object.values(spec.pairs).filter(Boolean), ...spec.json]);
  const columns = [...new Set(rows.flatMap(row => Object.keys(row.after)))];
  if (columns.some(column => !allowed.has(column))) throw Error('COLUMN_NOT_ALLOWED');
  const set = columns.map(col => `${identifier(col)}=CASE WHEN p.after ? '${col}' THEN ${spec.json.includes(col) ? `p.after->'${col}'` : `p.after->>'${col}'`} ELSE t.${identifier(col)} END`).join(',');
  const compare = columns.map(col => `(NOT (p.before ? '${col}') OR (to_jsonb(t)->'${col}') IS NOT DISTINCT FROM (p.before->'${col}'))`).join(' AND ');
  return { text: `UPDATE ${identifier(table)} t SET ${set} FROM jsonb_to_recordset($1::jsonb) AS p(id uuid,before jsonb,after jsonb) WHERE t.id=p.id AND ${compare} RETURNING t.id`, values: [JSON.stringify(rows.map(row => ({ id: row.id, before: reverse ? row.after : row.before, after: reverse ? row.before : row.after })))] };
}

async function applyPlan(config, plan, commit, reverse = false) {
  if (config.fingerprint !== plan.fingerprint) throw Error('DATABASE_TARGET_CHANGED');
  const planHash = digest(JSON.stringify(plan));
  if (commit) fs.writeFileSync(filename(reverse ? 'rollback-intent.json' : 'apply-intent.json'), JSON.stringify({ at: new Date().toISOString(), planHash, updates: plan.updates }, null, 2), { flag: 'wx', mode: 0o600 });
  return database(config, async db => {
    await db.query('BEGIN');
    try {
      await db.query("SET LOCAL lock_timeout='5s'"); await db.query("SET LOCAL statement_timeout='30s'");
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended('legacy-webflow-media-cutover/v1',0))");
      const counts = {};
      for (const table of Object.keys(specs)) {
        const rows = plan.updates.filter(row => row.table === table); if (!rows.length) continue;
        const result = await db.query(updateQuery(table, rows, reverse));
        if (result.rowCount !== rows.length) throw Error('SOURCE_CHANGED_CUTOVER_ROLLED_BACK');
        counts[table] = result.rowCount;
      }
      if (!commit) {
        for (const table of Object.keys(specs).reverse()) {
          const rows = plan.updates.filter(row => row.table === table); if (!rows.length) continue;
          const restored = await db.query(updateQuery(table, rows, !reverse));
          if (restored.rowCount !== rows.length) throw Error('ROLLBACK_MAP_VERIFICATION_FAILED');
        }
      }
      await db.query(commit ? 'COMMIT' : 'ROLLBACK');
      const result = { at: new Date().toISOString(), committed: commit, rollback: reverse, counts, planHash, immutableSnapshotsChanged: false, emailsSent: false };
      fs.writeFileSync(filename(commit ? reverse ? 'rolled-back.json' : 'applied.json' : 'dry-run.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
      event(result); return result;
    } catch (error) { await db.query('ROLLBACK'); throw error; }
  });
}

function stageCode(plan, source) {
  const sources = [];
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) { if (!['node_modules', '.next', 'fonts'].includes(entry.name)) walk(path.join(directory, entry.name)); }
      else if (/\.(tsx?|css)$/.test(entry.name)) sources.push(path.join(directory, entry.name));
    }
  }
  walk(path.join(root, 'apps/web/app')); walk(path.join(root, 'apps/web/components'));
  const changes = [];
  for (const file of sources) {
    const before = fs.readFileSync(file, 'utf8'); let after = before;
    for (const site of source.sites) after = after.split(site.from).join(transfer.objectUrl(plan.target.publicBase, site.key));
    if (before !== after) changes.push({ file: path.relative(root, file), before, after });
  }
  fs.writeFileSync(filename('site-code-backup.json'), JSON.stringify(changes, null, 2), { flag: 'wx', mode: 0o600 });
  for (const change of changes) fs.writeFileSync(path.join(root, change.file), change.after);
  fs.writeFileSync(path.join(root, 'apps/api/src/config/legacy-media-map.json'), JSON.stringify(Object.fromEntries(Object.entries(plan.aliases).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n');
  event({ stage: 'code-staged', frontendFiles: changes.length, compatibilityAliases: Object.keys(plan.aliases).length, deploymentChanged: false });
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]));
  return value;
}

async function verify(config, source, plan) {
  if (config.fingerprint !== plan.fingerprint) throw Error('DATABASE_TARGET_CHANGED');
  const report = await database(config, async db => {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    try {
      const result = { checkedAt: new Date().toISOString(), rowsChecked: 0, changedRowsVerified: plan.updates.length, remainingMutableWebflowReferences: 0, immutableDocumentsChecked: 0, databaseWrites: false };
      for (const [table, original] of Object.entries(source.tables)) {
        if (!original.length) continue;
        const fields = Object.keys(original[0]);
        const current = (await db.query(`SELECT ${fields.map(identifier).join(',')} FROM ${identifier(table)} ORDER BY id`)).rows;
        if (current.length !== original.length) throw Error('ROW_COUNTS_CHANGED_REVIEW_REQUIRED');
        const expected = new Map(original.map(row => [row.id, { ...row, ...(plan.updates.find(update => update.table === table && update.id === row.id)?.after || {}) }]));
        for (const row of current) {
          if (!jsonEqual(canonical(row), canonical(expected.get(row.id)))) throw Error('POST_CUTOVER_VALUE_MISMATCH');
          for (const field of [...Object.keys(specs[table].pairs), ...specs[table].json]) strings(row[field], value => { if (transfer.sourceUrl(value)) result.remainingMutableWebflowReferences++; });
          result.rowsChecked++;
        }
      }
      for (const retained of source.retained) {
        const field = retained.table === 'PortfolioVersion' ? 'manifest' : 'snapshot';
        const row = (await db.query(`SELECT ${identifier(field)} AS document FROM ${identifier(retained.table)} WHERE id=$1::uuid`, [retained.id])).rows[0];
        const actual = new Set(); strings(row?.document, value => { const url = transfer.sourceUrl(value); if (url) actual.add(url); });
        if (!row || !jsonEqual([...actual].sort(), [...retained.urls].sort())) throw Error('IMMUTABLE_REFERENCE_MISMATCH');
        result.immutableDocumentsChecked++;
      }
      if (result.remainingMutableWebflowReferences) throw Error('MUTABLE_WEBFLOW_REFERENCES_REMAIN');
      await db.query('COMMIT'); return result;
    } catch (error) { await db.query('ROLLBACK'); throw error; }
  });
  fs.writeFileSync(filename('verification.json'), JSON.stringify(report, null, 2)); event(report);
}

async function testimonials(config) {
  const folder = path.join(dir, 'testimonials'); fs.mkdirSync(folder, { recursive: true });
  const beforeFile = path.join(folder, 'before.json'), manifestFile = path.join(folder, 'manifest.json');
  if (fs.existsSync(path.join(folder, 'applied.json'))) throw Error('TESTIMONIAL_CUTOVER_ALREADY_APPLIED');
  let rows;
  if (fs.existsSync(beforeFile)) rows = JSON.parse(fs.readFileSync(beforeFile, 'utf8'));
  else {
    rows = await database(config, async db => (await db.query('SELECT id,author,"avatarUrl" FROM "Testimonial" WHERE "avatarUrl" ~ $1 ORDER BY id', ['https://(cdn\\.prod\\.website-files\\.com|uploads-ssl\\.webflow\\.com|assets\\.website-files\\.com)/'])).rows);
    fs.writeFileSync(beforeFile, JSON.stringify(rows, null, 2), { flag: 'wx', mode: 0o600 });
  }
  if (!fs.existsSync(manifestFile)) {
    const assets = new Map();
    for (const row of rows) {
      transfer.addAsset(assets, row.avatarUrl, { source: 'database', table: 'Testimonial', id: row.id, field: 'avatarUrl' });
      const asset = assets.get(transfer.sourceUrl(row.avatarUrl));
      asset.destinationStem ??= `legacy-webflow/testimonials/${slug(row.author)}-${row.id.slice(0, 8)}-{sha256}`;
    }
    await transfer.writeManifest(manifestFile, { version: 1, createdAt: new Date().toISOString(), assets: [...assets.values()] });
  }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  await transfer.copyAssets(manifest, folder, config.env);
  if (manifest.assets.some(asset => asset.status !== 'verified' || !asset.r2Verified)) throw Error('TESTIMONIAL_ASSETS_NOT_VERIFIED');
  const assets = new Map(manifest.assets.map(asset => [asset.sourceUrl, asset]));
  const updates = rows.map(row => ({ id: row.id, old: row.avatarUrl, next: assets.get(transfer.sourceUrl(row.avatarUrl)).publicUrl }));
  fs.writeFileSync(path.join(folder, 'plan.json'), JSON.stringify({ fingerprint: config.fingerprint, updates }, null, 2), { mode: 0o600 });
  await database(config, async db => {
    await db.query('BEGIN');
    try {
      await db.query("SET LOCAL lock_timeout='5s'");
      const updated = await db.query('UPDATE "Testimonial" t SET "avatarUrl"=p.next FROM jsonb_to_recordset($1::jsonb) AS p(id uuid,old text,next text) WHERE t.id=p.id AND t."avatarUrl" IS NOT DISTINCT FROM p.old RETURNING t.id', [JSON.stringify(updates)]);
      if (updated.rowCount !== updates.length) throw Error('TESTIMONIAL_SOURCE_CHANGED_ROLLED_BACK');
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
  });
  const aliasesFile = path.join(root, 'apps/api/src/config/legacy-media-map.json');
  const aliases = { ...JSON.parse(fs.readFileSync(aliasesFile, 'utf8')), ...Object.fromEntries(manifest.assets.map(asset => [asset.sourceUrl, asset.publicUrl])) };
  fs.writeFileSync(aliasesFile, JSON.stringify(Object.fromEntries(Object.entries(aliases).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n');
  const result = { at: new Date().toISOString(), rows: updates.length, assets: manifest.assets.length, committed: true };
  fs.writeFileSync(path.join(folder, 'applied.json'), JSON.stringify(result, null, 2)); event(result);
}

async function rollbackTestimonials(config) {
  const folder = path.join(dir, 'testimonials'), plan = JSON.parse(fs.readFileSync(path.join(folder, 'plan.json'), 'utf8'));
  if (plan.fingerprint !== config.fingerprint) throw Error('DATABASE_TARGET_CHANGED');
  await database(config, async db => {
    await db.query('BEGIN');
    try {
      await db.query("SET LOCAL lock_timeout='5s'");
      const result = await db.query('UPDATE "Testimonial" t SET "avatarUrl"=p.old FROM jsonb_to_recordset($1::jsonb) AS p(id uuid,old text,next text) WHERE t.id=p.id AND t."avatarUrl" IS NOT DISTINCT FROM p.next RETURNING t.id', [JSON.stringify(plan.updates)]);
      if (result.rowCount !== plan.updates.length) throw Error('TESTIMONIAL_ROLLBACK_SOURCE_CHANGED');
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
  });
  fs.writeFileSync(path.join(folder, 'rolled-back.json'), JSON.stringify({ at: new Date().toISOString(), rows: plan.updates.length }));
  event({ stage: 'testimonials-rolled-back', rows: plan.updates.length });
}

async function main() {
  const mode = process.argv[2], config = environment();
  if (mode === 'prepare') return prepare(config);
  if (mode === 'copy') return transfer.copyAssets(JSON.parse(fs.readFileSync(filename('manifest.json'), 'utf8')), dir, config.env);
  if (mode === 'plan') {
    const plan = makePlan(JSON.parse(fs.readFileSync(filename('source.json'), 'utf8')), JSON.parse(fs.readFileSync(filename('manifest.json'), 'utf8')));
    fs.writeFileSync(filename('plan.json'), JSON.stringify(plan, null, 2), { flag: 'wx', mode: 0o600 });
    event({ stage: 'planned', rows: plan.updates.length, fields: plan.updates.reduce((sum, row) => sum + Object.keys(row.after).length, 0), aliases: Object.keys(plan.aliases).length }); return;
  }
  if (['check', 'apply', 'rollback'].includes(mode)) {
    if (mode !== 'check' && !process.argv.includes('--apply')) throw Error('EXPLICIT_APPLY_FLAG_REQUIRED');
    const plan = JSON.parse(fs.readFileSync(filename('plan.json'), 'utf8'));
    const expected = makePlan(JSON.parse(fs.readFileSync(filename('source.json'), 'utf8')), JSON.parse(fs.readFileSync(filename('manifest.json'), 'utf8')));
    expected.generatedAt = plan.generatedAt;
    if (!jsonEqual(plan, expected)) throw Error('PLAN_DOES_NOT_MATCH_VERIFIED_BACKUP');
    return applyPlan(config, plan, mode !== 'check', mode === 'rollback');
  }
  if (mode === 'stage-code') return stageCode(JSON.parse(fs.readFileSync(filename('plan.json'), 'utf8')), JSON.parse(fs.readFileSync(filename('source.json'), 'utf8')));
  if (mode === 'verify') return verify(config, JSON.parse(fs.readFileSync(filename('source.json'), 'utf8')), JSON.parse(fs.readFileSync(filename('plan.json'), 'utf8')));
  if (mode === 'testimonials' && process.argv.includes('--apply')) return testimonials(config);
  if (mode === 'rollback-testimonials' && process.argv.includes('--apply')) return rollbackTestimonials(config);
  throw Error('MODE_REQUIRED_prepare_copy_plan_check_apply_rollback');
}

module.exports = { slug, workStem, replaceUrls, makePlan, updateQuery };
if (require.main === module) main().catch(error => { event({ stage: 'fatal', error: /^[A-Z0-9_]+$/.test(error.message || '') ? error.message : error.code || error.name }); process.exitCode = 1; });
