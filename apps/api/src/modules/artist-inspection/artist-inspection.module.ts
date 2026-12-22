import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ArtistsModule } from '../artists/artists.module';
import { ArtistSubscriptionsModule } from '../artist-subscriptions/artist-subscriptions.module';
import { ArtistInspectionController } from './artist-inspection.controller';
import { ArtistInspectionService } from './artist-inspection.service';
import { ArtistInspectionGuard } from './artist-inspection.guard';
@Module({ imports: [AuthModule, ArtistsModule, ArtistSubscriptionsModule],
  controllers: [ArtistInspectionController], providers: [ArtistInspectionService, ArtistInspectionGuard] })
export class ArtistInspectionModule {}
