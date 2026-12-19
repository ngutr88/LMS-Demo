import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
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
import { CertificatesService } from './certificates.service';

@ApiTags('Class Completion & Approval')
@ApiBearerAuth()
@Controller('classes')
export class CompletionController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get(':id/completion')
  @RequirePermission('CERT_COMPLETION')
  @ApiOperation({
    summary:
      'Bảng đối chiếu xét hoàn thành lớp học (chỉ CBQL Scope T / AD Scope A — chặn GV thuần túy 403)',
  })
  listClassCompletion(
    @Param('id') classId: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.certificatesService.getClassCompletionOverview(classId, user, scope);
  }

  @Post(':id/completion/evaluate')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('CERT_COMPLETION')
  @ApiOperation({
    summary:
      'Chạy Engine đối chiếu tự động Tiến độ + Chuyên cần + Quiz/Bài tập + Điểm thi và đề xuất PASS/REVIEW/FAIL',
  })
  evaluateClassCompletion(
    @Param('id') classId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.certificatesService.evaluateClassCompletion(classId, body, user, scope);
  }

  @Post(':id/completion/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('CERT_COMPLETION')
  @Auditable({
    category: 'CERTIFICATE',
    action: 'APPROVE',
    targetType: 'CLASS_COMPLETION',
    label: 'Phê duyệt xét hoàn thành lớp học & phát hành chứng chỉ VBS-YYYY-XXXX',
  })
  @ApiOperation({
    summary:
      'CBQL/AD phê duyệt kết quả xét hoàn thành & cấp mã chứng chỉ tuần tự VBS-YYYY-XXXX kèm SHA-256 + QR',
  })
  approveClassCompletion(
    @Param('id') classId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.certificatesService.approveClassCompletion(
      classId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }
}
