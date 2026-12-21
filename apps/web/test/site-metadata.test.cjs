// Local source/assets only. No deployed site, credentials or external requests.
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('typescript'), sharp = require('sharp');
const root = path.resolve(__dirname, '../../..');
function metadata(base) {
  const source = fs.readFileSync(path.join(root, 'apps/web/lib/site-metadata.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const context = { exports: {}, URL, process: { env: base ? { SITE_BASE_URL: base } : {} } };
  vm.runInNewContext(code, context); return context.exports;
}
test('root and ArtBoard have distinct production identities, canonical URLs, descriptions and share images', async () => {
  const { siteMetadata } = metadata();
  for (const [brand, title, route, filename] of [['studio', 'Art Studio 360', '/', 'artstudio360'], ['artboard', 'ArtBoard', '/artboard', 'artboard']]) {
    const actual = siteMetadata(brand);
    assert.equal(actual.title, title); assert.equal(actual.openGraph.title, title);
    assert.equal(actual.openGraph.description, actual.description); assert(!actual.description.includes('scaffold'));
    assert.equal(actual.alternates.canonical, 'https://artstudio360.me' + route);
    assert.equal(actual.openGraph.url, actual.alternates.canonical);
    assert.equal(actual.openGraph.images[0].url, `https://artstudio360.me/social/${filename}.png`);
    assert.equal(actual.twitter.card, 'summary_large_image'); assert.equal(actual.twitter.images[0], actual.openGraph.images[0].url);
    const image = await sharp(path.join(root, `apps/web/public/social/${filename}.png`)).metadata();
    assert.equal(image.width, 1200); assert.equal(image.height, 630); assert.equal(image.format, 'png');
  }
  assert.equal(metadata('http://localhost:3000').siteMetadata('artboard').openGraph.url, 'http://localhost:3000/artboard');
  assert(fs.readFileSync(path.join(root, 'apps/web/app/page.tsx'), 'utf8').includes('siteMetadata("studio")'));
  assert(fs.readFileSync(path.join(root, 'apps/web/app/artboard/page.tsx'), 'utf8').includes('siteMetadata("artboard")'));
});
