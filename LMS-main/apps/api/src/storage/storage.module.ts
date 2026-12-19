import { Global, Module } from '@nestjs/common';
import { LmsStoreService } from './lms-store.service';
import { Sprint2StoreService } from './sprint2-store.service';
import { Sprint3StoreService } from './sprint3-store.service';
import { ExamStoreService } from './exam-store.service';
import { Sprint5StoreService } from './sprint5-store.service';
import { Phase2StoreService } from './phase2-store.service';
import { Phase3StoreService } from './phase3-store.service';

@Global()
@Module({
  providers: [
    LmsStoreService,
    Sprint2StoreService,
    Sprint3StoreService,
    ExamStoreService,
    Sprint5StoreService,
    Phase2StoreService,
    Phase3StoreService,
  ],
  exports: [
    LmsStoreService,
    Sprint2StoreService,
    Sprint3StoreService,
    ExamStoreService,
    Sprint5StoreService,
    Phase2StoreService,
    Phase3StoreService,
  ],
})
export class StorageModule {}
