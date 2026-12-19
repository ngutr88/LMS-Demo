import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  ChangePasswordDto,
  ChangePasswordSchema,
} from '@lms/shared-types';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  RequireDynamicPermissionParam,
  ScopeContext,
} from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp, extractUserAgent } from '../../common/request-context.util';
import { LmsStoreService } from '../../storage/lms-store.service';
import { AuthService } from './auth.service';

@ApiTags('Me — Hồ sơ Cá nhân & Ma trận Quyền Hiệu lực (FR-ADM-01/02)')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly authService: AuthService,
    private readonly store: LmsStoreService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Lấy hồ sơ người dùng, cây đơn vị, danh sách vai trò và ma trận quyền hiệu lực',
  })
  getMe(@CurrentUser() user: AuthenticatedUserContext) {
    return this.authService.getMeProfile(user.userId, user.activeRole);
  }

  @Patch('profile')
  @Auditable({
    category: 'USER',
    action: 'UPDATE',
    targetType: 'USER_PROFILE',
    label: 'Cập nhật hồ sơ cá nhân',
  })
  @ApiOperation({
    summary: 'Cập nhật SĐT/Ảnh đại diện (chặn 403 HR_SYNCED_FIELD_READONLY với trường gốc HR-TKV)',
  })
  async updateProfile(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() rawBody: Record<string, unknown>,
    @Req() req: Request,
  ) {
    return this.authService.updateMyProfile(user.userId, user.activeRole, rawBody, {
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @Auditable({
    category: 'AUTH',
    action: 'UPDATE',
    targetType: 'USER_PASSWORD',
    label: 'Đổi mật khẩu tài khoản cá nhân',
  })
  @ApiOperation({
    summary: 'Đổi mật khẩu chuẩn ATTT Cấp độ 2 (>= 10 ký tự, chỉ dành cho auth_source = LOCAL)',
  })
  async changePassword(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body(new ZodValidationPipe(ChangePasswordSchema)) body: ChangePasswordDto,
    @Req() req: Request,
  ) {
    return this.authService.changeMyPassword(user.userId, body, {
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
  }

  @Get('permissions/:permissionCode')
  @RequireDynamicPermissionParam('permissionCode')
  @ApiOperation({
    summary: 'Kiểm tra trực tiếp quyền RBAC & DataScope (A/T/O/S) đối với một mã quyền cụ thể',
  })
  async checkPermissionScope(
    @Param('permissionCode') _permissionCode: string,
    @CurrentScope() scope: ScopeContext,
    @Query('targetOrgId') targetOrgId?: string,
    @Query('targetUserId') targetUserId?: string,
  ) {
    if (targetUserId) {
      const targetUser = this.store.findUserRecordById(targetUserId);
      if (!targetUser) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy người dùng mục tiêu.');
      }
      const targetOrg = this.store.getOrganizationById(targetUser.orgId);
      await scope.assertCanAccessUser(
        targetUser.id,
        targetUser.orgId,
        targetOrg?.materializedPath ?? '/TKV/',
      );
    } else if (targetOrgId) {
      const targetOrg = this.store.getOrganizationById(targetOrgId);
      if (!targetOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị mục tiêu.');
      }
      await scope.assertCanAccessOrg(targetOrg.id, targetOrg.materializedPath);
    }

    return {
      activeRole: scope.activeRole,
      permissionCode: scope.permissionCode,
      dataScope: scope.dataScope,
      actorScopeOrgId: scope.actorScopeOrgId,
      actorScopeOrgPath: scope.actorScopeOrgPath,
    };
  }
}
