import { Module } from '@nestjs/common';
import { AuthModule } from '../modules/auth/auth.module';
import { ApplicationLogsController, ObservationReadGuard } from './application-logs.controller';
import { ObservationDatabase } from './database';

@Module({ imports: [AuthModule], providers: [ObservationDatabase, ObservationReadGuard], controllers: [ApplicationLogsController] })
export class ObservabilityModule {}
