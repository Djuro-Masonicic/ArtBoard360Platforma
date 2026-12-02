import { BillingClock, PremiumBillingService } from "./premium-billing.service";
import { PremiumBillingController } from "./premium-billing.controller";
import { MailModule } from "../../mail/mail.module";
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
import { AuthModule } from "../auth/auth.module";
@Module({
  controllers: [PremiumBillingController, AllSecureWebhookController, AllSecureCheckoutController],
  providers: [
    BillingClock, PremiumBillingService,
    AllSecureGatewayService,
    AllSecureWebhookGuard,
    AllSecureWebhookService,
    AllSecureCheckoutService,
    AllSecureAuditService,
    AllSecureAuditMiddleware,
    GuestProcessingGuard
  ],
  exports: [AllSecureGatewayService, PremiumBillingService],
  imports: [PortfolioProjectsModule, AuthModule, MailModule]
})
export class PaymentsModule {}
