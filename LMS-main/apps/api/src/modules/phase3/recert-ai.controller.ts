import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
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
import { extractAiPdfText } from './pdf-text.util';

@ApiTags('Phase 3 — Safety Recertification (30/60d) & Intranet AI Tutor')
@ApiBearerAuth()
@Controller()
export class RecertAiController {
  constructor(private readonly phase3Service: Phase3Service) {}

  @Get('certificates/recertification-alerts')
  @RequirePermission('CERT_COMPLETION', 'EXAM_MANAGE')
  @ApiOperation({
    summary:
      'Danh sách cảnh báo chứng chỉ ATVSLĐ sắp hết hạn 30/60 ngày kèm lớp tái sát hạch gợi ý (lọc DataScopeGuard)',
  })
  listRecertificationAlerts(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.phase3Service.listRecertificationAlerts(query, user, scope);
  }

  @Post('certificates/recertification-alerts/scan')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('CERT_COMPLETION')
  @Auditable({
    category: 'CERTIFICATE',
    action: 'SYNC',
    targetType: 'CERT_RECERTIFICATION_SCAN',
    label: 'Quét chứng chỉ ATVSLĐ sắp hết hạn 30/60 ngày & phát thông báo nhắc tái sát hạch',
  })
  @ApiOperation({
    summary:
      'Quét chứng chỉ VALID sắp hết hạn <= 60 / <= 30 ngày, gợi ý lớp đang mở & gửi thông báo (chỉ CBQL Scope T / AD Scope A)',
  })
  runRecertificationScan(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.phase3Service.runRecertificationScan(
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Get('ai/courses')
  @RequirePermission('COURSE_LEARN', 'EXAM_MANAGE')
  listAiCourses(@CurrentUser() user: AuthenticatedUserContext, @CurrentScope() scope: ScopeContext) {
    return this.phase3Service.listAiCourses(user, scope);
  }

  @Post('ai/tutor/ask')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN', 'EXAM_MANAGE')
  @ApiOperation({
    summary:
      'Hỏi đáp AI Trợ giảng Nội bộ (BM25/TF-IDF Local RAG quy chuẩn QCVN 01:2011/BCT — 0 gọi Internet ngoài)',
  })
  askAiTutor(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.phase3Service.askAiTutor(body, user, scope);
  }

  @Post('ai/authoring/extract-pdf')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('EXAM_MANAGE')
  @UseInterceptors(FileInterceptor('file', { limits: { files: 1, fields: 0, fileSize: 10 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Trích xuất văn bản PDF tại máy chủ nội bộ để giảng viên duyệt.' })
  extractPdf(@UploadedFile() file?: Express.Multer.File) {
    return extractAiPdfText(file);
  }

  @Post('ai/authoring/generate-questions')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('EXAM_MANAGE')
  @ApiOperation({
    summary:
      'Sinh tối đa 10 câu hỏi nháp từ văn bản giáo trình để giảng viên duyệt',
  })
  generateAiQuestions(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.phase3Service.generateAiQuestions(
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }
}
