import {
  Body,
  Controller,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import { IsOptional, IsString, Matches, MaxLength } from "class-validator";

import { GuestProcessingGuard } from "../portfolio-projects/portfolio-commerce.controller";
import { AllSecureCheckoutService } from "./allsecure-checkout.service";

class AllSecureCheckoutDto {
  @IsString()
  @Matches(/^\S+$/)
  @MaxLength(4096)
  transactionToken!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  returnOrigin?: string;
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
    );
  }
}
