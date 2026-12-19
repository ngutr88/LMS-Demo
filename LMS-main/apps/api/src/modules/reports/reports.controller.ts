import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  type ExecutiveReportQueryDto,
  ExecutiveReportQuerySchema,
  type ExportReportDto,
  ExportReportSchema,
  type ReportDateRangeQueryDto,
  ReportDateRangeQuerySchema,
} from '@lms/shared-types';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { buildAuditActorFromRequest } from '../../common/request-context.util';
import { ReportsService } from './reports.service';

@ApiTags('Reports — Báo cáo Quản trị Đa chiều & So sánh Đơn vị TKV (FR-RPT)')
@ApiBearerAuth()
@Controller('reports')
@RequirePermission('REPORT_VIEW')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('executive/overview')
  @ApiOperation({
    summary:
      'Dashboard Tổng hợp Lãnh đạo (KPIs chiến lược, Kế hoạch vs Thực hiện Q1–Q4, Ngân sách vs Thực chi, Cảnh báo ATLĐ) lọc chặt theo DataScope',
  })
  getExecutiveOverview(
    @Query(new ZodValidationPipe(ExecutiveReportQuerySchema))
    query: ExecutiveReportQueryDto,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.reportsService.getExecutiveOverview(
      query,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Get('executive/kpis')
  @ApiOperation({
    summary:
      'Báo cáo KPI Chiến lược & Phân tích ROI Lãnh đạo (Giờ ĐT/người, % đạt chuẩn chức danh, Chi phí/giờ học, Hài lòng /5.0 & ROI)',
  })
  getExecutiveKpis(
    @Query(new ZodValidationPipe(ExecutiveReportQuerySchema))
    query: ExecutiveReportQueryDto,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.reportsService.getExecutiveKpis(
      query,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Get('analytics')
  @ApiOperation({
    summary:
      'Tổng hợp báo cáo phân tích 3 góc nhìn (OVERVIEW / UNIT / LEARNER) lọc chặt theo DataScope A/T chống IDOR',
  })
  getAnalytics(
    @Query(new ZodValidationPipe(ReportDateRangeQuerySchema))
    query: ReportDateRangeQueryDto,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.reportsService.getAnalytics(
      query,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Get('units/comparison')
  @ApiOperation({
    summary:
      'Bảng so sánh kết quả đào tạo & chứng chỉ giữa các đơn vị thành viên Tập đoàn TKV trong phạm vi DataScope',
  })
  getUnitsComparison(
    @Query(new ZodValidationPipe(ReportDateRangeQuerySchema))
    query: ReportDateRangeQueryDto,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.reportsService.getUnitComparison(
      query,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('export')
  @HttpCode(HttpStatus.OK)
  @Auditable({
    category: 'SYSTEM',
    action: 'EXPORT',
    targetType: 'REPORT_EXPORT',
    label: 'Xuất báo cáo quản trị đào tạo (CSV / XLSX / PDF)',
  })
  @ApiOperation({
    summary:
      'Kết xuất báo cáo quản trị định dạng CSV (UTF-8 BOM), XLSX hoặc PDF 1.4 theo bộ lọc DataScope & ghi Audit Log EXPORT',
  })
  exportReport(
    @Body(new ZodValidationPipe(ExportReportSchema))
    body: ExportReportDto,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.reportsService.exportReport(
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }
}
