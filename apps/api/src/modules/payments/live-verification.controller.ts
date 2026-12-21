import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { Equals, IsUUID } from "class-validator";
import { ArtistAuthGuard, type ArtistRequest } from "../auth/artist-auth.guard";
import { GuestProcessingGuard } from "../portfolio-projects/portfolio-commerce.controller";
import { PrismaService } from "../../prisma/prisma.service";
import { PremiumBillingService } from "./premium-billing.service";
import { PremiumCardService } from "./premium-card.service";
import { PromotionPurchaseService } from "../promotions/promotion-purchase.service";
import { premiumCardSummary } from "./premium-card-registration";
import { requireLiveReviewer } from "./live-verification-policy";
import { readPaymentReceipt } from "./payment-receipt";

class VerificationDto {
  @IsUUID() operationKey!: string;
  @Equals(true) consent!: boolean;
  @Equals("PAY_2_EUR") acknowledgement!: string;
}
class PremiumVerificationDto extends VerificationDto {
  @Equals(true) cardStorageConsent!: boolean;
}
class ContinueRenewalDto {
  @Equals(true) consent!: boolean;
  @Equals("CONTINUE_EXISTING") acknowledgement!: string;
}
@Controller("artist-subscriptions/live-verification")
@UseGuards(ArtistAuthGuard)
export class LiveVerificationController {
  constructor(private readonly prisma: PrismaService, private readonly billing: PremiumBillingService, private readonly cards: PremiumCardService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  async state(@Req() r: ArtistRequest) {
    const owner = r.artistUser!.id;
    const account = await requireLiveReviewer(this.prisma, owner);
    // An operator can prepare a new verification round only after checking final
    // settlement and confirmed Deregister. Older financial/audit rows stay intact.
    const reset = await this.prisma.allSecureLog.findFirst({ where: { artistAccountId: owner,
      operation: "LIVE_VERIFICATION_RECOVERY", stage: "ROUND_RESET", sandbox: false },
      orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    const markers = await this.prisma.allSecureLog.findMany({ where: { artistAccountId: owner, operation: "LIVE_VERIFICATION", stage: "RESERVED", sandbox: false,
      ...(reset ? { createdAt: { gt: reset.createdAt } } : {}) }, orderBy: { createdAt: "desc" }, take: 12 });
    const operations = [];
    for (const m of markers) {
      const kind = (m.metadata as Record<string, unknown>)?.kind;
      if (kind === "GENERATOR_PACK") {
        const p = await this.prisma.portfolioPurchase.findUnique({ where: { id: m.correlationId } });
        if (p) operations.push({ id: p.id, kind, status: p.status, started: p.provider === "allsecure", receipt: await readPaymentReceipt(this.prisma, { purchaseId: p.id }) });
      } else {
        const a = await this.billing.getAttempt(owner, m.correlationId);
        operations.push({ id: a.id, kind: String(kind), status: a.status, started: a.allsecureStarted, receipt: a.receipt });
      }
    }
    const subscription = await this.prisma.artistSubscription.findUnique({ where: { artistAccountId: owner } });
    let card = await premiumCardSummary(this.prisma, subscription);
    if (card.cardRemoval && ["SUBMITTED", "PENDING", "UNKNOWN"].includes(card.cardRemoval.status)) {
      await this.cards.status(owner, card.cardRemoval.id);
      card = await premiumCardSummary(this.prisma, subscription);
    }
    const initial = operations.find(x => x.kind === "PREMIUM" && x.status === "PAID");
    const renewal = initial && subscription?.registeredTransactionId ? await this.billing.liveRenewalInfo(owner) : { canRun: false, previousId: null };
    return { mode: "live-verification", amountCents: 200, account: { name: account.name, email: account.email },
      operations, card, canStartPremium: !subscription?.registeredTransactionId && !initial, canRenew: renewal.canRun };
  }

  @Post("premium")
  @Header("Cache-Control", "private, no-store")
  @UseGuards(GuestProcessingGuard)
  premium(@Req() r: ArtistRequest, @Body() dto: PremiumVerificationDto) {
    return this.billing.createIntent(r.artistUser!.id, 200, dto.operationKey, dto.consent, dto.cardStorageConsent, true);
  }

  @Post("generator")
  @Header("Cache-Control", "private, no-store")
  @UseGuards(GuestProcessingGuard)
  generator(@Req() r: ArtistRequest, @Body() dto: VerificationDto) {
    return new PromotionPurchaseService(this.prisma).intent(r.artistUser!.id, dto.operationKey, true);
  }

  @Post("renewal")
  @Header("Cache-Control", "private, no-store")
  @UseGuards(GuestProcessingGuard)
  async renewal(@Req() r: ArtistRequest, @Body() dto: VerificationDto) {
    await requireLiveReviewer(this.prisma, r.artistUser!.id);
    return this.billing.runSandboxRenewal(r.artistUser!.id, dto.operationKey, 200, dto.consent, undefined, true);
  }

  @Post("renewal/:id/continue")
  @Header("Cache-Control", "private, no-store")
  @UseGuards(GuestProcessingGuard)
  continueRenewal(@Req() r: ArtistRequest, @Param("id", ParseUUIDPipe) id: string, @Body() _dto: ContinueRenewalDto) {
    return this.billing.continueLiveRenewal(r.artistUser!.id, id);
  }
}
