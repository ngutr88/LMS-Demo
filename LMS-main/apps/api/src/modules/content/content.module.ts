import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { MediaWorkerService } from './media-worker.service';
import { MinioStorageService } from './minio-storage.service';
import { PlanningController } from './planning.controller';

@Module({
  controllers: [PlanningController, ContentController],
  providers: [MinioStorageService, MediaWorkerService, ContentService],
  exports: [MinioStorageService, MediaWorkerService, ContentService],
})
export class ContentModule {}
