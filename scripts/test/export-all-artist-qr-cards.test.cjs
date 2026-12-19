'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { contactsFor, profileUrl, manifestCsv } = require('../export-all-artist-qr-cards.cjs');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const apiRequire = require('node:module').createRequire(path.resolve(__dirname, '../../apps/api/package.json'));

function loadTs(relative, buildProfile) {
  const filename = path.resolve(__dirname, '../..', relative);
  const output = apiRequire('typescript').transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: apiRequire('typescript').ModuleKind.CommonJS, target: apiRequire('typescript').ScriptTarget.ES2022 } });
  const exports = {}; vm.runInNewContext(output.outputText, { exports, require: require('node:module').createRequire(filename), __dirname: path.dirname(filename), process: { env: { ARTBOARD_BUILD_PROFILE: buildProfile } } }); return exports;
}

test('Behance takes the third contact even when a phone is available', () => {
  const result = contactsFor({ email: 'artist@example.com', instagram: '@artist', behance: 'behance.net/artist', phone: '+382 67 123456' });
  assert.deepEqual(result.selectedContacts, ['email', 'instagram', 'behance']);
  assert.equal(result.contacts.instagram, 'https://instagram.com/artist');
});
test('phone is selected only when Behance is absent', () => {
  assert.deepEqual(contactsFor({ email: 'artist@example.com', instagram: '@artist', phone: '+38267123456' }).selectedContacts, ['email', 'instagram', 'phone']);
  assert.deepEqual(contactsFor({ email: 'artist@example.com', instagram: '@artist' }).selectedContacts, ['email', 'instagram']);
});
test('missing Instagram does not produce fabricated or empty contact rows', () => {
  assert.deepEqual(contactsFor({ email: 'artist@example.com' }).selectedContacts, ['email']);
  assert.deepEqual(contactsFor({ email: 'artist@example.com', behance: '@artist' }).selectedContacts, ['email', 'behance']);
});
test('printed QR uses the explicitly chosen HTTPS origin and the artist slug', () => {
  assert.equal(profileUrl('https://art.example.com/', 'ime-prezime'), 'https://art.example.com/umjetnik/ime-prezime');
  assert.equal(profileUrl('https://artstudio360.me/artboard', 'ime-prezime'), 'https://artstudio360.me/artboard/umjetnik/ime-prezime');
  assert.equal(profileUrl('https://artstudio360.me/artboard/', 'ime-prezime'), 'https://artstudio360.me/artboard/umjetnik/ime-prezime');
  for (const base of ['http://localhost:3000', 'https://user:secret@example.com', 'https://example.com/some-path', 'https://example.com?query']) assert.throws(() => profileUrl(base, 'ime-prezime'), /ORIGIN_REQUIRED/);
  assert.throws(() => profileUrl('https://example.com', '../admin'), /SLUG/);
});
test('review spreadsheet escapes formula-like cells', () => {
  const csv = manifestCsv([{ name: '=formula', profileUrl: 'https://example.com', contacts: { email: 'a@example.com', instagram: '', behance: '', phone: '' }, selectedContacts: ['email'] }]);
  assert.ok(csv.includes('"\'=formula"'));
});

test('the printed /artboard/umjetnik namespace resolves to the existing artist pages', async () => {
  const config = loadTs('apps/web/next.config.ts').default;
  const routes = await config.rewrites();
  assert.equal(routes[0].source, '/artboard/umjetnik/:path*');
  assert.equal(routes[0].destination, '/umjetnik/:path*');
  assert.equal(config.outputFileTracingRoot, undefined);
  const vps = loadTs('apps/web/next.config.ts', 'vps').default;
  assert.equal(vps.outputFileTracingRoot, path.resolve(__dirname, '../..'));
  assert.equal((await vps.rewrites())[0].destination, routes[0].destination);
});

test('the new artist URL keeps public ArtBoard typography', () => {
  const typography = loadTs('apps/web/lib/artboard-public-typography.ts');
  assert.equal(typography.usesArtBoardPublicTypography('/artboard/umjetnik/ime-prezime'), true);
  assert.equal(typography.usesPublicFontRendering('/artboard/umjetnik/ime-prezime'), true);
  assert.equal(typography.usesArtBoardPublicTypography('/admin/admissions'), false);
});
