import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module';
import { LearningModule } from '../learning/learning.module';
import { GamificationModule } from './gamification.module';
import { OfflineMediaController } from './offline-media.controller';
import { OfflineMediaService } from './offline-media.service';
import { GamificationOfflineController } from './gamification-offline.controller';
import { RecertificationScheduler } from './recertification.scheduler';
import { Phase3Service } from './phase3.service';
import { RecertAiController } from './recert-ai.controller';

@Module({
  imports: [GamificationModule, ContentModule, LearningModule],
  controllers: [GamificationOfflineController, RecertAiController, OfflineMediaController],
  providers: [Phase3Service, RecertificationScheduler, OfflineMediaService],
  exports: [Phase3Service],
})
export class Phase3Module {}
