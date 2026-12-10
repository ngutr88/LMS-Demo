import { Global, Module } from '@nestjs/common';
import { LmsStoreService } from './lms-store.service';

@Global()
@Module({
  providers: [LmsStoreService],
  exports: [LmsStoreService],
})
export class StorageModule {}
