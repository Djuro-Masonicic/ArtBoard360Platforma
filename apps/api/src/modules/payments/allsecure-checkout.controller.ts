import {
  Body,
  BadRequestException,
  Controller,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Equals, IsDefined, IsOptional, IsString, Matches, MaxLength, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { AllSecureCustomerDto } from "./allsecure-customer";
import merchant from "../../config/payment-merchant.json";

import { GuestProcessingGuard } from "../portfolio-projects/portfolio-commerce.controller";
import { AllSecureCheckoutService } from "./allsecure-checkout.service";
import { ArtistAuthGuard, type ArtistRequest } from "../auth/artist-auth.guard";

class AllSecureCheckoutDto {
  @IsDefined() @ValidateNested() @Type(() => AllSecureCustomerDto)
  customer!: AllSecureCustomerDto;
  @Equals(true)
  consent!: boolean;

  @Equals(merchant.paymentTermsVersion)
  termsVersion!: string;

  @IsString()
  @Matches(/^\S+$/)
  @MaxLength(4096)
  transactionToken!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  returnOrigin?: string;
}

function emptyRetryBody(body: unknown) {
  if (body !== undefined && (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length)) {
    throw new BadRequestException("Ponovni pokušaj ne prihvata izmjenu cijene, vlasnika ili sadržaja.");
  }
}

@Controller("payments/allsecure")
export class AllSecureCheckoutController {
  constructor(
    private readonly checkout: AllSecureCheckoutService,
  ) {}

  @Post("purchases/:id/debit")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(GuestProcessingGuard)
  start(
    @Param("id", ParseUUIDPipe) purchaseId: string,
    @Headers("x-portfolio-delivery") deliverySecret: unknown,
    @Body() dto: AllSecureCheckoutDto,
  ) {
    return this.checkout.start(
      purchaseId,
      typeof deliverySecret === "string" ? deliverySecret : "",
      dto.transactionToken,
      dto.returnOrigin,
      dto.customer,
    );
  }

  @Post("generator/purchases/:id/debit")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(ArtistAuthGuard, GuestProcessingGuard)
  startGenerator(
    @Param("id", ParseUUIDPipe) purchaseId: string,
    @Req() request: ArtistRequest,
    @Body() dto: AllSecureCheckoutDto,
  ) {
    return this.checkout.startGenerator(purchaseId, request.artistUser!.id, dto.transactionToken, dto.returnOrigin, dto.customer);
  }

  @Post("purchases/:id/retry")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(GuestProcessingGuard)
  retry(@Param("id", ParseUUIDPipe) id: string, @Headers("x-portfolio-delivery") secret: unknown, @Body() body: unknown) {
    emptyRetryBody(body);
    return this.checkout.retry(id, { deliverySecret: typeof secret === "string" ? secret : "" });
  }

  @Post("generator/purchases/:id/retry")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(ArtistAuthGuard, GuestProcessingGuard)
  retryGenerator(@Param("id", ParseUUIDPipe) id: string, @Req() request: ArtistRequest, @Body() body: unknown) {
    emptyRetryBody(body);
    return this.checkout.retry(id, { owner: request.artistUser!.id });
  }
}
