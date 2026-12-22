import { ArtistInspectionModule } from "./modules/artist-inspection/artist-inspection.module";
import { Module } from "@nestjs/common";
import { ObservabilityModule } from "./observability/observability.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { HealthModule } from "./health/health.module";
import { PromotionsModule } from "./modules/promotions/promotions.module";
import { QrCardsModule } from "./modules/qr-cards/qr-cards.module";
import { ContactModule } from "./modules/contact/contact.module";
import { ArtistDashboardModule } from "./modules/artist-dashboard/artist-dashboard.module";
import { ArtistCollectionsModule } from "./modules/artist-collections/artist-collections.module";

import { ArtworksModule } from "./modules/artworks/artworks.module";
import { ArtistsModule } from "./modules/artists/artists.module";
import { ArtistSubmissionsModule } from "./modules/artist-submissions/artist-submissions.module";
import { ArtistSubscriptionsModule } from "./modules/artist-subscriptions/artist-subscriptions.module";
import { AuthModule } from "./modules/auth/auth.module";
import { FaqsModule } from "./modules/faqs/faqs.module";
import { OpportunitiesModule } from "./modules/opportunities/opportunities.module";
import { PortfolioProjectsModule } from "./modules/portfolio-projects/portfolio-projects.module";
import { StatsModule } from "./modules/stats/stats.module";
import { TestimonialsModule } from "./modules/testimonials/testimonials.module";
import { PrismaModule } from "./prisma/prisma.module";
import { StorageModule } from "./storage/storage.module";
import { PaymentsModule } from "./modules/payments/payments.module";

/**
 * The root module is intentionally small.
 * We wire shared infrastructure here and keep feature logic inside modules.
 */
@Module({
  imports: [
    ObservabilityModule,
    AnalyticsModule,
    HealthModule,
    PromotionsModule,
    QrCardsModule,
    ArtistDashboardModule,
    ArtistInspectionModule,
    ContactModule,
    PrismaModule,
    StorageModule,
    AuthModule,
    ArtistsModule,
    ArtistSubmissionsModule,
    ArtistSubscriptionsModule,
    ArtworksModule,
    ArtistCollectionsModule,
    FaqsModule,
    OpportunitiesModule,
    PortfolioProjectsModule,
    StatsModule,
    TestimonialsModule,
    PaymentsModule
  ],
})
export class AppModule {}
