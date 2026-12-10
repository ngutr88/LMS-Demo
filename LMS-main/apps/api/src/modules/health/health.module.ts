import { Controller, Get, Module } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthStatusDto } from '@lms/shared-types';
import { Public } from '../../common/decorators';
import { LmsStoreService } from '../../storage/lms-store.service';

@ApiTags('Health — Giám sát Sức khỏe Hệ thống')
@Controller('health')
export class HealthController {
  constructor(private readonly store: LmsStoreService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Kiểm tra trạng thái API, chế độ lưu trữ DB và số lượng đơn vị TKV đã nạp' })
  check(): HealthStatusDto {
    return {
      status: 'ok',
      service: 'vbs-lms-api',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      storageMode: this.store.getStorageMode(),
      organizationCount: this.store.getOrganizationCount(),
      userCount: this.store.getActiveUserCount(),
    };
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
