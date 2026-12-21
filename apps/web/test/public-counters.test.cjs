// Synthetic, local source regression. No database, credentials or provider calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
const { renderToStaticMarkup } = require('react-dom/server');
require('reflect-metadata');
const root = path.resolve(__dirname, '../../..');
const output = path.join(root, '.tmp/public-counters');
const checks = [];

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const mocks = {
    stats: `export async function getArtBoardStats(){if(globalThis.__statsUnavailable)throw Error('Synthetic unavailable');return globalThis.__stats;}`,
    artists: `export async function getArtists(q){globalThis.__artistQueries.push(q);const all=globalThis.__artists.filter(a=>q.includeNsfw||!a.isNsfw);return {items:all.slice((q.page-1)*q.pageSize,q.page*q.pageSize),meta:{page:q.page,pageSize:q.pageSize,total:all.length,totalPages:Math.max(1,Math.ceil(all.length/q.pageSize))}};}export const getArtistBySlug=async()=>null;`,
    counter: `import React from 'react';export function ArtBoardAnimatedStat({value,suffix='',formatValue=false}){return <strong data-test-stat="true">{value===null?'—':(formatValue?new Intl.NumberFormat('sr-Latn-ME').format(value):String(value))+suffix}</strong>}`,
    prisma: `export class PrismaService {}`,
  };
  const entry = `export {default as ArtBoardPage} from './apps/web/app/artboard/page';export {default as ArtistsPage} from './apps/web/app/artists/page';export {HomePage} from './apps/web/components/home-page';export {HomeImpactStatsSection} from './apps/web/components/home-impact-stats-section';export {StatsService} from './apps/api/src/modules/stats/stats.service';`;
  await build({ stdin: { contents: entry, resolveDir: root, loader: 'tsx' }, bundle: true, platform: 'node', target: 'node22', format: 'cjs', packages: 'external', jsx: 'automatic',
    tsconfig: path.join(root, 'apps/web/tsconfig.json'), outfile: path.join(output, 'compiled.cjs'), loader: { '.css': 'empty', '.woff2': 'empty' }, logLevel: 'silent',
    plugins: [{ name: 'synthetic-boundaries', setup(b) {
      b.onResolve({ filter: /^@\/services\/(stats|artists)$/ }, args => ({ path: args.path.split('/').pop(), namespace: 'fixture' }));
      b.onResolve({ filter: /(?:^|\/)artboard-animated-stat$/ }, () => ({ path: 'counter', namespace: 'fixture' }));
      b.onResolve({ filter: /\/prisma\/prisma.service$/ }, () => ({ path: 'prisma', namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: mocks[args.path], loader: 'tsx', resolveDir: root }));
    } }],
  });
  const { ArtBoardPage, ArtistsPage, HomePage, HomeImpactStatsSection, StatsService } = require(path.join(output, 'compiled.cjs'));
  global.__artists = [];
  global.__artistQueries = [];
  const values = element => [...renderToStaticMarkup(element).matchAll(/data-test-stat="true">([^<]*)</g)].map(match => match[1]);
  for (const stats of [{ artists: 7, artworks: 12, disciplines: 3 }, { artists: 0, artworks: 0, disciplines: 0 }, { artists: 173, artworks: 2087, disciplines: 29 }]) {
    global.__stats = stats;
    const expected = Object.values(stats).map(value => new Intl.NumberFormat('sr-Latn-ME').format(value));
    assert.deepEqual(values(await ArtBoardPage()), expected);
    assert.deepEqual(values(await HomePage()), expected);
    assert.deepEqual(values(HomeImpactStatsSection({ stats })), expected);
  }
  checks.push('ArtBoard, Art Studio and legacy impact counters show identical exact values, including zero, with no artificial minimum or plus suffix');
  global.__statsUnavailable = true;
  const originalError = console.error;
  try { console.error = () => {};assert.deepEqual(values(await ArtBoardPage()), ['—', '—', '—']);assert.deepEqual(values(await HomePage()), ['—', '—', '—']); }
  finally { console.error = originalError;global.__statsUnavailable = false; }
  checks.push('Unavailable statistics never display historical fabricated numbers or partial artwork sums');
  global.__artists = Array.from({ length: 105 }, (_, index) => ({ id: 'artist-'+index, slug: 'artist-'+index, name: 'Synthetic '+index, isDraft: false, isArchived: false, isNsfw: false,
    artworks: [], disciplines: [], socialLinks: [], testimonials: [], profileImageUrl: null, createdAt: '2026-12-21T00:00:00Z', updatedAt: '2026-12-21T00:00:00Z' }));
  const catalogue = await ArtistsPage();
  assert.equal(catalogue.props.totalArtists, 105);assert.equal(catalogue.props.artists.length, 105);assert.equal(catalogue.props.artists[104].id, 'artist-104');
  checks.push('Artist browser loads beyond its first API page, so search/filter totals cover the full public catalogue');
  global.__artists[104] = {...global.__artists[104],isNsfw:true,name:'Adult Synthetic',coverImageUrl:'https://synthetic.invalid/adult-cover',profileImageUrl:'https://synthetic.invalid/adult-avatar',artworks:[{id:'adult-work',imageUrl:'https://synthetic.invalid/adult-work',isFeatured:true}]};
  global.__artistQueries=[];
  const inclusiveCatalogue=await ArtistsPage();
  assert.equal(inclusiveCatalogue.props.artists.length,105);assert(inclusiveCatalogue.props.artists[104].isNsfw);
  assert(global.__artistQueries.every(q=>q.includeNsfw===true),'Every catalog page must opt into NSFW identities');
  assert(!inclusiveCatalogue.props.communityAvatars.some(a=>a.id==='artist-104'));
  const landing=renderToStaticMarkup(await ArtBoardPage());assert(!landing.includes('https://synthetic.invalid/adult-'));
  const originalError2=console.error;
  try{global.__statsUnavailable=true;console.error=()=>{};assert.equal(values(await ArtBoardPage())[0],'—');}
  finally{global.__statsUnavailable=false;console.error=originalError2;}
  checks.push('NSFW profiles survive every catalogue page; unavailable stats show the same placeholder on both sites while landing media excludes adult previews');
  const calls = [];
  const prisma = { artist: { count: args => { calls.push(['artists', args]);return 7; } }, artwork: { count: args => { calls.push(['artworks', args]);return 12; } },
    artistDiscipline: { findMany: args => { calls.push(['disciplines', args]);return [{ disciplineId: 'a' }, { disciplineId: 'b' }, { disciplineId: 'c' }]; } }, $transaction: values => Promise.all(values) };
  assert.deepEqual(await new StatsService(prisma).getArtBoardStats(), { artists: 7, artworks: 12, disciplines: 3 });
  const publicWhere = { isArchived: false, isDraft: false };
  assert.deepEqual(calls[0][1].where, publicWhere);assert.deepEqual(calls[1][1].where.artist, publicWhere);assert.deepEqual(calls[2][1].where.artist, publicWhere);
  assert.deepEqual(calls[2][1].distinct, ['disciplineId']);
  checks.push('API counts every published artist, artwork and represented discipline, including NSFW profiles, while excluding drafts and archived profiles');
  const report = { result: 'PASS', checks, providerCalls: 0, databaseConnections: 0 };
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(report, null, 2));console.log(JSON.stringify(report, null, 2));
})().catch(error => { console.error(error);process.exitCode = 1; });
