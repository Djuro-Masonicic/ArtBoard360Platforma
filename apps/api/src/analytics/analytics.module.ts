import { Module } from '@nestjs/common';
import { AuthModule } from '../modules/auth/auth.module';
import { AnalyticsController,AnalyticsIngestController,AnalyticsReadGuard } from './analytics.controller';
import { AnalyticsDatabase } from './database';
@Module({imports:[AuthModule],providers:[AnalyticsDatabase,AnalyticsReadGuard],controllers:[AnalyticsController,AnalyticsIngestController]})
export class AnalyticsModule {}
