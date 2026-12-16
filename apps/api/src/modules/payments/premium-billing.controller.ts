import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { Equals, IsDefined, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { AllSecureCustomerDto } from "./allsecure-customer";
import { ArtistAuthGuard, type ArtistRequest } from "../auth/artist-auth.guard";
import { GuestProcessingGuard } from "../portfolio-projects/portfolio-commerce.controller";
import { PremiumBillingService } from "./premium-billing.service";
import merchant from "../../config/payment-merchant.json";

class IntentDto {
  @IsInt() amountCents!: number;
  @IsUUID() operationKey!: string;
  @Equals(true) consent!: boolean;
  @Equals(true) cardStorageConsent!: boolean;
}
class AmountDto { @IsInt() amountCents!: number; }
class SandboxRenewalDto {
  @IsUUID() operationKey!: string;
  @IsInt() amountCents!: number;
  @Equals(true) consent!: boolean;
  @IsOptional() @IsUUID() afterAttemptId?: string;
}
class PayDto {
  @IsDefined() @ValidateNested() @Type(() => AllSecureCustomerDto) customer!: AllSecureCustomerDto;
  @Equals(true) consent!: boolean;
  @Equals(true) cardStorageConsent!: boolean;
  @Equals(merchant.paymentTermsVersion) termsVersion!: string;
  @IsString() @Matches(/^\S+$/) @MaxLength(4096) transactionToken!: string;
  @IsOptional() @IsString() @MaxLength(300) returnOrigin?: string;
}
@Controller()
@UseGuards(ArtistAuthGuard)
export class PremiumBillingController {
  constructor(private readonly billing: PremiumBillingService) {}
  @Header("Cache-Control", "private, no-store")
  @Post("artist-subscriptions/billing/intents")
  @UseGuards(GuestProcessingGuard)
  intent(@Req() r: ArtistRequest, @Body() dto: IntentDto) { return this.billing.createIntent(r.artistUser!.id, dto.amountCents, dto.operationKey, dto.consent, dto.cardStorageConsent); }
  @Header("Cache-Control", "private, no-store")
  @Get("artist-subscriptions/billing/attempts/:id")
  status(@Req() r: ArtistRequest, @Param("id", ParseUUIDPipe) id: string) { return this.billing.getAttempt(r.artistUser!.id, id); }
  @Header("Cache-Control", "private, no-store")
  @Get("artist-subscriptions/billing/attempts/:id/checkout-context")
  context(@Req() r: ArtistRequest, @Param("id", ParseUUIDPipe) id: string) { return this.billing.context(r.artistUser!.id, id); }
  @Header("Cache-Control", "private, no-store")
  @Post("artist-subscriptions/billing/amount")
  amount(@Req() r: ArtistRequest, @Body() dto: AmountDto) { return this.billing.changeAmount(r.artistUser!.id, dto.amountCents); }
  @Header("Cache-Control", "private, no-store")
  @Get("artist-subscriptions/billing/sandbox-renewal")
  sandboxInfo(@Req() r: ArtistRequest) { return this.billing.sandboxRenewalInfo(r.artistUser!.id); }
  @Header("Cache-Control", "private, no-store")
  @Post("artist-subscriptions/billing/sandbox-renewal")
  @UseGuards(GuestProcessingGuard)
  sandboxRenewal(@Req() r: ArtistRequest, @Body() dto: SandboxRenewalDto) { return this.billing.runSandboxRenewal(r.artistUser!.id, dto.operationKey, dto.amountCents, dto.consent, dto.afterAttemptId); }
  @Header("Cache-Control", "private, no-store")
  @Post("payments/allsecure/premium/attempts/:id/debit")
  @HttpCode(200)
  @UseGuards(GuestProcessingGuard)
  pay(@Req() r: ArtistRequest, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PayDto) { return this.billing.pay(r.artistUser!.id, id, dto.transactionToken, dto.returnOrigin, dto.cardStorageConsent, dto.customer); }
}
