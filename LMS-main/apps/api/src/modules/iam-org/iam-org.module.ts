import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { HR_SYNC_ADAPTER_TOKEN, TkvHrSyncAdapter } from './adapters/hr-sync.adapter';
import { IamOrgService } from './iam-org.service';

@Module({
  controllers: [AdminController],
  providers: [
    IamOrgService,
    {
      provide: HR_SYNC_ADAPTER_TOKEN,
      useClass: TkvHrSyncAdapter,
    },
  ],
  exports: [IamOrgService],
})
export class IamOrgModule {}
