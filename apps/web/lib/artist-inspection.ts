import type { Artist } from '@/types/api';
import type { SubscriptionOverview } from './subscription-overview';
export type InspectionItem = { id: string; title?: string; status: string; updatedAt?: string; createdAt: string;
  template?: string; versionNumber?: number; kind?: string; amountCents?: number; currency?: string; product?: string;
  config?:Record<string,unknown>; _count?: { artworks: number; versions: number }; attempts?: Array<{id:string;kind:string;status:string}> };
export type InspectionDraft = { id:string; revision:number; updatedAt:string; config:Record<string,unknown> };
export interface ArtistInspection {
  artist: Artist;
  account: { id:string;email:string;name:string;isActive:boolean;uiTheme:string;createdAt:string;lastLoginAt:string|null } | null;
  subscription: SubscriptionOverview | null;
  projects: { portfolios:InspectionItem[];portfolioTotal:number;generations:InspectionItem[];generationTotal:number;
    qrCards:InspectionItem[];qrTotal:number;purchases:InspectionItem[];purchaseTotal:number;invoices:InspectionItem[];invoiceTotal:number;
    promotionDraft:InspectionDraft|null;qrDraft:InspectionDraft|null;pageSize:number } | null;
  page:number;
}
