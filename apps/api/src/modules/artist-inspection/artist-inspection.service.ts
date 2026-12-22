import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ArtistsService } from '../artists/artists.service';
import { SubscriptionOverviewService } from '../artist-subscriptions/subscription-overview.service';
import { getDocumentSelection, getMinimalDesign, portfolioCvBlocks } from '@artboard/portfolio-document-plan';

// Deliberate allowlists: no auth material, storage keys, delivery/share grants,
// provider payloads, registered transactions, card data, or job lease tokens.
const portfolioSummary = { id: true, title: true, status: true, paymentStatus: true, template: true,
  language: true, pageFormat: true, updatedAt: true, createdAt: true, _count: { select: { artworks: true, versions: true } } } satisfies Prisma.PortfolioProjectSelect;
const workSelect = { id: true, title: true, imageUrl: true, year: true, technique: true, dimensions: true,
  description: true, isSelected: true, orderIndex: true, portfolioCollectionId: true } satisfies Prisma.PortfolioArtworkSelect;
const pageSize = 24;
const configFields = ['template','version','color','name','instagram','title','description','language','signature',
  'artworkIds','collectionId','imageId','fit','zoom','positionX','positionY','format','layout','theme','palette',
  'email','phone','behance','website','showEmail','showInstagram','showBehance','showPhone'];
export function supportConfig(value: unknown): Record<string, unknown> {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return Object.fromEntries(configFields.filter(k => k in input).map(k => [k, input[k]]).filter(([,v]) =>
    typeof v === 'string' && v.length <= 4000 || typeof v === 'number' && Number.isFinite(v) || typeof v === 'boolean' || v === null ||
    Array.isArray(v) && v.length <= 64 && v.every(x => typeof x === 'string' && x.length <= 128)));
}
function profileProjection(artist: Awaited<ReturnType<ArtistsService['getOwnedArtist']>>) {
  return { ...artist, collections: artist.collections.map(c => ({ id: c.id, title: c.title,
    year: c.year, description: c.description, coverImageUrl: c.coverImageUrl, orderIndex: c.orderIndex })),
    artworks: artist.artworks.map(w => ({ id: w.id, artistId: w.artistId, title: w.title,
    altText: w.altText, description: w.description, imageUrl: w.imageUrl,
    isFeatured: w.isFeatured, isBackground: w.isBackground, orderIndex: w.orderIndex, artistCollectionId: w.artistCollectionId,
    collectionOrderIndex: w.collectionOrderIndex, createdAt: w.createdAt, updatedAt: w.updatedAt })) };
}
@Injectable()
export class ArtistInspectionService {
  constructor(private readonly db: PrismaService, private readonly artists: ArtistsService,
    private readonly subscriptions: SubscriptionOverviewService) {}
  async get(id: string, view: string, page: number) {
    // getOwnedArtist is a SELECT by ID, with no public visibility predicate.
    const artist = profileProjection(await this.artists.getOwnedArtist(id));
    if (view === 'profile') return { artist };
    const account = await this.db.artistAccount.findUnique({ where: { artistId: id }, select: {
      id: true, email: true, name: true, isActive: true, uiTheme: true, createdAt: true, lastLoginAt: true } });
    if (!account) return { artist, account: null, subscription: null, projects: null, page };
    // Existing business quota/window readers are reused without reserve/cleanup,
    // generation, billing, analytics, or session mutation calls.
    const subscription = await this.subscriptions.get(account.id, true);
    subscription.billing.paymentMethod = null;
    subscription.billing.cardRemoval = null;
    for (const key of Object.keys(subscription.capabilities) as Array<keyof typeof subscription.capabilities>) subscription.capabilities[key] = false;
    const projects = await this.db.$transaction(async tx => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      const pagination = { take: pageSize, skip: (page - 1) * pageSize, orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }] };
      const where = { artistAccountId: account.id };
      const [portfolios, portfolioTotal, generations, generationTotal, qrCards, qrTotal, promotionDraft, qrDraft, purchases, purchaseTotal, invoices, invoiceTotal] = await Promise.all([
        tx.portfolioProject.findMany({ where, ...pagination, select: portfolioSummary }), tx.portfolioProject.count({ where }),
        tx.promotionGeneration.findMany({ where, ...pagination, select: { id: true, status: true, kind: true, versionNumber: true, createdAt: true, completedAt: true, snapshot: true } }), tx.promotionGeneration.count({ where }),
        tx.qrCardExport.findMany({ where, ...pagination, select: { id: true, status: true, kind: true, versionNumber: true, createdAt: true, completedAt: true, snapshot: true } }), tx.qrCardExport.count({ where }),
        tx.promotionDraft.findUnique({ where, select: { id: true, revision: true, config: true, updatedAt: true } }),
        tx.qrCardDraft.findUnique({ where, select: { id: true, revision: true, config: true, updatedAt: true } }),
        tx.portfolioPurchase.findMany({ where, ...pagination, select: { id: true, product: true, status: true, amountCents: true, currency: true, createdAt: true, paidAt: true } }), tx.portfolioPurchase.count({ where }),
        tx.subscriptionInvoice.findMany({ where: { subscription: where }, ...pagination, select: { id: true, status: true, amountCents: true, currency: true, periodStart: true, periodEnd: true, createdAt: true, paidAt: true,
          attempts: { orderBy: { createdAt: 'desc' }, select: { id: true, kind: true, status: true, createdAt: true, settledAt: true } } } }), tx.subscriptionInvoice.count({ where: { subscription: where } }),
      ]);
      const configOnly = ({snapshot,...row}: (typeof generations)[number] | (typeof qrCards)[number]) => ({...row,
        config: supportConfig(snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot) ? snapshot.config : null)});
      return { portfolios, portfolioTotal, generations: generations.map(configOnly), generationTotal, qrCards: qrCards.map(configOnly), qrTotal,
        promotionDraft: promotionDraft ? { ...promotionDraft, config: supportConfig(promotionDraft.config) } : null,
        qrDraft: qrDraft ? { ...qrDraft, config: supportConfig(qrDraft.config) } : null,
        purchases, purchaseTotal, invoices, invoiceTotal, pageSize };
    }, { isolationLevel: 'RepeatableRead', maxWait: 10_000, timeout: 15_000 });
    return { artist, account, subscription, projects, page };
  }
  async project(artistId: string, projectId: string) {
    // Scope by account relation, never by caller-provided account ID alone.
    const project = await this.db.portfolioProject.findFirst({ where: { id: projectId, artistAccount: { artistId } }, select: {
      ...portfolioSummary, artistName: true, biography: true, artistStatement: true, collectionName: true,
      collectionYear: true, collectionDescription: true, includeCv: true, cvSections: true, designConfig: true,
      artworks: { orderBy: { orderIndex: 'asc' }, select: workSelect },
      collections: { orderBy: { orderIndex: 'asc' }, select: { id: true, title: true, description: true, year: true, orderIndex: true } },
    } });
    if (!project) throw new NotFoundException('Portfolio nije pronađen.');
    const {cvSections,designConfig,...safe} = project;
    const {qrUrl,...design} = getMinimalDesign({designConfig});
    return {...safe, cv: portfolioCvBlocks(cvSections,project.language), design,
      documentSelection: getDocumentSelection({includeCv:project.includeCv,designConfig})};
  }
}
