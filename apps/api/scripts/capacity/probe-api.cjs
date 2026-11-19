// Local capacity probe only. Runs compiled production modules with synthetic data.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { monitorEventLoopDelay } = require('node:perf_hooks');
const root = path.resolve(__dirname, '../../../..');
const dir = process.env.ARTBOARD_CAPACITY_DIR;
if (!dir || !process.env.DATABASE_URL?.startsWith('postgresql://capacity:capacity@127.0.0.1:55439/artboard_capacity')) throw Error('Isolated capacity database required');
const compiled = p => require(path.join(root, 'apps/api/dist/src', p));
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const sharp = require('sharp');
const { R2StorageService } = compiled('storage/r2-storage.service');
// No cloud credentials, external images, email or real storage in this probe.
const images = JSON.parse(fs.readFileSync(path.join(dir, 'images.json')));
const linux = process.env.ARTBOARD_CAPACITY_LINUX === '1';
if (linux) require('./linux-storage.cjs').install(R2StorageService, images);
else R2StorageService.prototype.readQrSourceImage = async url => {
  if (!images.includes(url)) throw Error('Synthetic source required');
  return url;
};
(async () => {
  const app = await NestFactory.create(compiled('app.module').AppModule, { logger: false });
  const apiMetrics = { requests: 0, errors5xx: 0 };
  const eventLoop = monitorEventLoopDelay({ resolution: 20 }); eventLoop.enable();
  app.use((_req,res,next) => { res.on('finish', () => { apiMetrics.requests++; if(res.statusCode>=500)apiMetrics.errors5xx++; }); next(); });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  app.useGlobalFilters(new (compiled('common/filters/http-exception.filter').GlobalHttpExceptionFilter)());
  const prisma = app.get(compiled('prisma/prisma.service').PrismaService);
  const { signSessionToken } = compiled('modules/auth/auth-crypto');
  const actors = [];
  for (let i = 0; i < 100; i++) {
    const id = randomUUID(), email = `capacity-${i}@example.invalid`;
    const a = await prisma.artist.create({ data: {
      id, name: `Capacity Artist ${i}`, slug: `capacity-${i}`, email,
      bio: 'Synthetic capacity testing profile. '.repeat(30), profileImageUrl: linux ? 'https://storage.invalid/capacity/0.jpg' : '/capacity-image.jpg', coverImageUrl: linux ? 'https://storage.invalid/capacity/1.jpg' : '/capacity-image.jpg',
      account: { create: { email, name: 'Capacity Test', passwordHash: 'unusable-test-hash', subscription: { create: { plan: 'PLATINUM', status: 'ACTIVE', currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 86400000 * 30) } } } },
      artworks: { create: Array.from({ length: 30 }, (_, j) => ({ title: `Capacity Artwork ${j + 1}`, imageUrl: linux ? `https://storage.invalid/capacity/${j}.jpg` : `/capacity-image.jpg?work=${j}`, orderIndex: j, description: 'Synthetic artwork description.' })) },
    }, include: { account: true } });
    const portfolio = await prisma.portfolioProject.create({ data: { artistAccountId: a.account.id, sourceArtistId: id, source: 'ARTBOARD_PROFILE', artistName: a.name, title: 'Capacity Portfolio', email, artworks: { create: Array.from({ length: 12 }, (_, j) => ({ title: `Work ${j}`, imageUrl: linux ? `https://storage.invalid/capacity/${j}.jpg` : '/capacity-image.jpg', orderIndex: j, isSelected: true })) } } });
    actors.push({ slug: a.slug, portfolioId: portfolio.id, token: signSessionToken({ sub: a.account.id, email, kind: 'artist', exp: Math.floor(Date.now()/1000) + 7200 }, process.env.ADMIN_AUTH_SECRET) });
  }
  await app.listen(4197, linux ? '0.0.0.0' : '127.0.0.1');
  fs.writeFileSync(path.join(dir, 'actors.json'), JSON.stringify(actors));
  const { minimalFixture } = require('../../test/portfolio-minimal.fixture.cjs');
  const { generatePortfolioPdf } = compiled('modules/portfolio-projects/portfolio-pdf.generator');
  const { PromotionGenerator } = compiled('modules/promotions/promotion.generator');
  const { QrCardGenerator } = compiled('modules/qr-cards/qr-card.generator');
  const { joinPromotionSlides } = compiled('modules/promotions/promotion-slide-strip');
  const { rendererVersionFor } = require('@artboard/promotion-renderer');
  const generator = app.get(PromotionGenerator), qr = app.get(QrCardGenerator);
  if (linux) {
    const generate = generator.generate.bind(generator);
    generator.generate = async (...args) => { try { return await generate(...args); } catch (error) { console.error('Capacity render diagnostic:', error); throw error; } };
    require('./linux-exports.cjs').attach(actors);
  }
  const source = { name: 'Capacity Artist', avatar: images[0], profileUrl: 'https://example.invalid/artist/capacity', shortUrl: 'example.invalid/artist/capacity', qrPath: 'M4 4h1v1h-1z', qrView: '0 0 29 29', form: 'f', year: 2026,
    works: images.slice(0, 9).map((url, i) => ({ id: `work-${i}`, title: `Capacity work ${i + 1}`, description: 'Synthetic description.', imageUrl: url })) };
  process.on('message', async message => {
    if (message.type === 'stats') { process.send({ id: message.id, apiMetrics: { ...apiMetrics, eventLoopP99Ms: +(eventLoop.percentile(99)/1e6).toFixed(1), eventLoopMaxMs: +(eventLoop.max/1e6).toFixed(1) } }); eventLoop.reset(); return; }
    if (message.type === 'shutdown') { await app.close(); process.exit(0); }
    if (message.type !== 'render') return;
    try {
      const jobs = await Promise.all(message.jobs.map(async kind => {
        const started = performance.now(); let files = [], pages = null;
        if (kind === 'portfolio' || kind === 'portfolio-small') {
          const project = await minimalFixture(images);
          Object.assign(project, { artistName: 'Capacity Artist', email: 'capacity@example.invalid', phone: '+382 60000000', artboardProfileUrl: source.profileUrl, instagramUrl: 'https://instagram.com/capacity', behanceUrl: null, biography: 'Synthetic capacity test biography. '.repeat(30), motto: 'Synthetic capacity test', mottoAuthor: 'Capacity fixture' });
          if (kind === 'portfolio') {
            project.artworks = Array.from({ length: 30 }, (_, i) => ({ ...project.artworks[i % 9], id: `capacity-${i}`, imageUrl: images[i], orderIndex: i, portfolioCollectionId: null }));
            project.collections = [];
          }
          files = [await generatePortfolioPdf(project, { onPageCount: n => { pages = n; } })];
          if (files[0].subarray(0, 4).toString() !== '%PDF') throw Error('Invalid PDF');
        } else if (kind === 'qr') {
          const result = await qr.generate({ config: { name: 'Capacity Artist', contacts: { email: 'capacity@example.invalid', phone: '+382 60000000', instagram: 'https://instagram.com/capacity', behance: '' }, selectedContacts: ['email','phone','instagram'], imageId: 'work-0', templateId: 'basic', variant: 'branded', cardColor: 'light', language: 'ME', backTitle: 'profile' }, profileUrl: source.profileUrl, avatar: images[0], cover: images[1] });
          files = [result.front, result.back, result.pdf];
        } else {
          const config = { artworkIds: kind === 'panorama' ? ['work-0'] : source.works.map(w => w.id), template: kind === 'panorama' ? 9 : 6, version: 0, color: 'light', language: 'ME', name: source.name, instagram: '@capacity', collectionTitle: 'Capacity collection', title: null, description: 'Synthetic description.', signature: 'instagram' };
          await generator.generate({ config, source, rendererVersion: rendererVersionFor(config) }, async b => { files.push(b); });
          files.push(await joinPromotionSlides(files));
          const meta = await sharp(files.at(-1)).metadata();
          if (meta.width !== (files.length - 1) * 1080 || meta.height !== 1440) throw Error('Invalid strip');
        }
        return { kind, elapsedMs: Math.round(performance.now() - started), files: files.length, bytes: files.reduce((n,b) => n + b.length, 0), pages };
      }));
      process.send({ id: message.id, jobs });
    } catch (e) { process.send({ id: message.id, error: e.message }); }
  });
  process.send({ ready: true, pid: process.pid, accounts: actors.length, artworks: actors.length * 30 });
})().catch(e => { console.error(e.message); process.exitCode = 1; });
