import { Module } from "@nestjs/common";
import { AllSecureGatewayService } from "./allsecure-gateway.service";
import { AllSecureWebhookGuard } from "./allsecure-webhook.guard";
import { AllSecureWebhookService } from "./allsecure-webhook.service";
import { AllSecureWebhookController } from "./allsecure-webhook.controller";
import { PortfolioProjectsModule } from "../portfolio-projects/portfolio-projects.module";
import { AllSecureCheckoutService } from "./allsecure-checkout.service";
import { AllSecureCheckoutController } from "./allsecure-checkout.controller";
import { GuestProcessingGuard } from "../portfolio-projects/portfolio-commerce.controller";
import { AllSecureAuditService } from "./allsecure-audit.service";
import { AllSecureAuditMiddleware } from "./allsecure-audit.middleware";
@Module({
  controllers: [AllSecureWebhookController, AllSecureCheckoutController],
  providers: [
    AllSecureGatewayService,
    AllSecureWebhookGuard,
    AllSecureWebhookService,
    AllSecureCheckoutService,
    AllSecureAuditService,
    AllSecureAuditMiddleware,
    GuestProcessingGuard
  ],
  exports: [AllSecureGatewayService],
  imports: [PortfolioProjectsModule]
})
export class PaymentsModule {}
