import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { buildAuditActorFromRequest } from '../../common/request-context.util';
import { Phase3Service } from './phase3.service';

@ApiTags('Phase 3 — Gamification XP & Offline Mining Mode (AES-256-GCM)')
@ApiBearerAuth()
@Controller('learning')
export class GamificationOfflineController {
  constructor(private readonly phase3Service: Phase3Service) {}

  @Get('leaderboard')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary:
      'Xếp hạng cá nhân trong đơn vị, tổng hợp theo đơn vị toàn TKV, huy hiệu và sổ cái XP',
  })
  getLearnerLeaderboard(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.phase3Service.getLearnerLeaderboard(query, user);
  }

  @Post('rewards/:rewardId/redeem')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'REWARD_REDEMPTION',
    targetIdParam: 'rewardId',
    label: 'Đổi điểm kinh nghiệm XP nhận phần thưởng học tập / voucher VBS–TKV',
  })
  @ApiOperation({
    summary:
      'Quy đổi điểm XP khả dụng sang phần thưởng / mã voucher VBS-RWD-YYYY-XXXX (chặn 409 REWARD_OUT_OF_STOCK / REWARD_INSUFFICIENT_XP)',
  })
  redeemReward(
    @Param('rewardId') rewardId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.phase3Service.redeemReward(
      rewardId,
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }

  @Get('offline/packages')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary:
      'Danh sách gói học liệu ngoại tuyến vùng mỏ đã mã hóa AES-256-GCM (chỉ mở cho HV có ghi danh ACTIVE/COMPLETED)',
  })
  listOfflinePackages(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.phase3Service.listOfflinePackages(query, user);
  }

  @Post('offline/packages/:packageId/lease')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'CONTENT',
    action: 'CREATE',
    targetType: 'OFFLINE_DEVICE_LEASE',
    targetIdParam: 'packageId',
    label: 'Cấp giấy phép khóa CEK mã hóa AES-256-GCM cho thiết bị học ngoại tuyến vùng mỏ',
  })
  @ApiOperation({
    summary:
      'Thuê gói học liệu ngoại tuyến: sinh khóa CEK phiên bọc AES-256-GCM gắn deviceId + learnerId (hạn mặc định 168 giờ)',
  })
  leaseOfflinePackage(
    @Param('packageId') packageId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.phase3Service.leaseOfflinePackage(
      packageId,
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('offline/leases/:leaseId/revoke')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'CONTENT',
    action: 'REVOKE',
    targetType: 'OFFLINE_DEVICE_LEASE',
    targetIdParam: 'leaseId',
    label: 'Thu hồi từ xa giấy phép khóa giải mã ngoại tuyến trên thiết bị di động',
  })
  @ApiOperation({
    summary:
      'Thu hồi ngay lập tức giấy phép ngoại tuyến trên thiết bị (khi mất máy hoặc chuyển thiết bị)',
  })
  revokeOfflineLease(
    @Param('leaseId') leaseId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.phase3Service.revokeOfflineLease(
      leaseId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('offline/sync-progress')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'CONTENT',
    action: 'SYNC',
    targetType: 'OFFLINE_PROGRESS_BATCH',
    label: 'Đồng bộ thời gian ôn tập ngoại tuyến',
  })
  @ApiOperation({
    summary:
      'Đồng bộ thời gian đọc bản tóm tắt theo giấy phép, tách khỏi kết quả học chính thức',
  })
  syncOfflineProgressBatch(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.phase3Service.syncOfflineProgressBatch(
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }
}
