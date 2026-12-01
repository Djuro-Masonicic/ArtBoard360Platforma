import {
  BadRequestException,
  Controller,
  Header,
  HttpCode,
  Post,
  Req,
  UseGuards,
  type RawBodyRequest,
} from "@nestjs/common";
import type { Request } from "express";

import { AllSecureWebhookGuard } from "./allsecure-webhook.guard";
import { AllSecureWebhookService } from "./allsecure-webhook.service";

@Controller("payments/allsecure")
@UseGuards(AllSecureWebhookGuard)
export class AllSecureWebhookController {
  constructor(
    private readonly webhookService: AllSecureWebhookService,
  ) {}

  @Post("webhook")
  @HttpCode(200)
  @Header("Content-Type", "text/plain; charset=utf-8")
  @Header("Cache-Control", "no-store")
  async webhook(
    @Req() request: RawBodyRequest<Request>,
  ): Promise<string> {
    const rawBody = request.rawBody;

    if (!Buffer.isBuffer(rawBody)) {
      throw new BadRequestException(
        "Nedostaje originalni sadržaj webhook poruke.",
      );
    }

    await this.webhookService.handle(rawBody);

    return "OK";
  }
}