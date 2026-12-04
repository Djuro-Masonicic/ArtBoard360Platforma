import { Optional } from "@nestjs/common";
import { PremiumBillingService } from "../payments/premium-billing.service";
import { BadRequestException, NotFoundException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { canManageLocalSubscription, hasPremiumAccess } from "./subscription-access";
import { SubscriptionPlan, SubscriptionStatus } from "@prisma/client";

import { PrismaService } from "../../prisma/prisma.service";
import { CompleteDemoCheckoutDto } from "./artist-subscriptions.dto";

@Injectable()
export class ArtistSubscriptionsService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly billing?: PremiumBillingService) {}

  async getForArtistAccount(artistAccountId: string) {
    const subscription = await this.ensureSubscription(artistAccountId);
    return this.serialize(subscription);
  }

  async requestPlatinum(artistAccountId: string) {
    const currentSubscription = await this.ensureSubscription(artistAccountId);

    if (hasPremiumAccess(currentSubscription)) {
      throw new BadRequestException("Platinum pretplata je vec aktivna.");
    }

    const subscription = await this.prisma.artistSubscription.update({
      where: {
        artistAccountId,
      },
      data: {
        requestedPlan: SubscriptionPlan.PLATINUM,
        requestedAt: currentSubscription.requestedAt ?? new Date(),
      },
    });

    return this.serialize(subscription);
  }

  async cancelPlatinumRequest(artistAccountId: string) {
    return this.setRenewal(artistAccountId, false, true);
  }

  async setRenewal(artistAccountId: string, renew: boolean, allowRequestOnly = false) {
    const existing = await this.prisma.artistSubscription.findUnique({ where: { artistAccountId } });
    if (existing?.provider === "allsecure" && this.billing) return this.billing.setRenewal(artistAccountId, renew);
    return this.prisma.$transaction(async tx => {
      // Serialize against exports as well as other membership operations.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`portfolio-quota:${artistAccountId}`},0))`;
      const current = await tx.artistSubscription.findUnique({ where: { artistAccountId } });
      if (!current || !hasPremiumAccess(current)) {
        if (allowRequestOnly && current) return this.serialize(await tx.artistSubscription.update({ where: { artistAccountId }, data: { requestedPlan: null, requestedAt: null } }));
        throw new BadRequestException("Nema aktivnog Premium perioda.");
      }
      // A local flag cannot cancel a remote recurring charge. Fail closed until
      // a verified provider adapter can confirm the operation.
      if (!canManageLocalSubscription(current)) throw new ServiceUnavailableException("Upravljanje naplatom još nije povezano. Obnavljanje nije promijenjeno.");
      const canceled = current.cancelAtPeriodEnd || current.status === SubscriptionStatus.CANCELED;
      if (canceled === !renew) return this.serialize(current);
      return this.serialize(await tx.artistSubscription.update({ where: { artistAccountId }, data: {
        cancelAtPeriodEnd: !renew, canceledAt: renew ? null : new Date(), requestedPlan: null, requestedAt: null,
        ...(renew && current.status === SubscriptionStatus.CANCELED ? { status: SubscriptionStatus.ACTIVE } : {}),
      } }));
    });
  }

  // Retain the legacy route as a closed endpoint; no browser token can activate Premium.
  async completeDemoCheckout(_artistAccountId: string, _dto: CompleteDemoCheckoutDto): Promise<never> {
    throw new NotFoundException("Simulirano plaćanje više nije dostupno.");
  }

  private async ensureSubscription(artistAccountId: string) {
    const subscription = await this.prisma.artistSubscription.upsert({
      where: {
        artistAccountId,
      },
      create: {
        artistAccountId,
        plan: SubscriptionPlan.BASIC,
        status: SubscriptionStatus.ACTIVE,
      },
      update: {},
    });

    // Expiry changes effective access, not the historical billing record.
    return subscription;
  }

  private serialize(subscription: {
    id: string;
    artistAccountId: string;
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
    requestedPlan: SubscriptionPlan | null;
    requestedAt: Date | null;
    currentPeriodStart: Date;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd: boolean;
    canceledAt: Date | null;
    provider: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: subscription.id,
      artistAccountId: subscription.artistAccountId,
      plan: subscription.plan,
      status: subscription.status,
      requestedPlan: subscription.requestedPlan,
      requestedAt: subscription.requestedAt,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      canceledAt: subscription.canceledAt,
      provider: subscription.provider,
      createdAt: subscription.createdAt,
      updatedAt: subscription.updatedAt,
    };
  }
}
