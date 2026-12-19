import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  AuditLogQueryParams,
  CatalogType,
  CatalogTypeSchema,
  CreateUserDto,
  CreateUserSchema,
  ImportUsersRequestDto,
  ImportUsersRequestSchema,
  UpdateSystemSettingsDto,
  UpdateSystemSettingsSchema,
  UpdateUserDto,
  UpdateUserSchema,
  UpsertCatalogItemDto,
  UpsertCatalogItemSchema,
  UserListQueryParams,
} from '@lms/shared-types';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  RawResponse,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  buildAuditActorFromRequest,
  paginated,
} from '../../common/request-context.util';
import { AuditLogService } from '../audit/audit-log.service';
import { IamOrgService } from './iam-org.service';

@ApiTags('Admin — Người dùng, Cây Tổ chức 42+ Đơn vị, RBAC & Audit Log (FR-ADM-02..06)')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly iamOrgService: IamOrgService,
    private readonly auditLogService: AuditLogService,
  ) {}

  // =========================================================================
  // NGƯỜI DÙNG & ĐỒNG BỘ HR-TKV (FR-ADM-02)
  // =========================================================================

  @Get('users')
  @RequirePermission('USER_ORG_MANAGE', 'CERT_COMPLETION')
  @ApiOperation({
    summary: 'Danh sách người dùng lọc theo cây đơn vị TKV, vai trò, nguồn xác thực & DataScope',
  })
  async listUsers(
    @Query() query: UserListQueryParams,
    @CurrentScope() scope: ScopeContext,
  ) {
    const result = await this.iamOrgService.listUsers(query, scope);
    return paginated(result.items, result.meta);
  }

  @Get('users/:id')
  @RequirePermission('USER_ORG_MANAGE', 'CERT_COMPLETION')
  @ApiOperation({ summary: 'Chi tiết tài khoản người dùng (kiểm tra chặt DataScope chống IDOR)' })
  async getUserById(
    @Param('id') id: string,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.iamOrgService.getUserById(id, scope);
  }

  @Post('users')
  @RequirePermission('USER_ORG_MANAGE', 'CERT_COMPLETION')
  @Auditable({
    category: 'USER',
    action: 'CREATE',
    targetType: 'USER_ACCOUNT',
    label: 'Tạo tài khoản người dùng',
  })
  @ApiOperation({ summary: 'Tạo tài khoản mới (mặc định bật MFA 2 lớp với tài khoản LOCAL)' })
  async createUser(
    @Body(new ZodValidationPipe(CreateUserSchema)) body: CreateUserDto,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.iamOrgService.createUser(body, scope, buildAuditActorFromRequest(req));
  }

  @Patch('users/:id')
  @RequirePermission('USER_ORG_MANAGE', 'CERT_COMPLETION')
  @Auditable({
    category: 'USER',
    action: 'UPDATE',
    targetType: 'USER_ACCOUNT',
    label: 'Cập nhật tài khoản người dùng',
  })
  @ApiOperation({
    summary: 'Cập nhật vai trò, khóa/mở khóa, reset MFA (kiểm tra DataScope & bảo vệ trường HR-TKV)',
  })
  async updateUser(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateUserSchema)) body: UpdateUserDto,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.iamOrgService.updateUser(id, body, scope, buildAuditActorFromRequest(req));
  }

  @Post('users/import')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('USER_ORG_MANAGE')
  @Auditable({
    category: 'USER',
    action: 'CREATE',
    targetType: 'USER_IMPORT',
    label: 'Nhập hàng loạt người dùng',
  })
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Nhập hàng loạt người dùng từ mảng JSON, CSV hoặc file Excel' })
  async importUsers(
    @Body() rawBody: Record<string, unknown>,
    @UploadedFile() file: { buffer: Buffer; originalname?: string } | undefined,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    const parsedBody: ImportUsersRequestDto = file
      ? { fileName: file.originalname }
      : ImportUsersRequestSchema.parse(rawBody ?? {});
    return this.iamOrgService.importUsers(
      parsedBody,
      file?.buffer,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('hr-sync/trigger')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('USER_ORG_MANAGE')
  @Auditable({
    category: 'USER',
    action: 'UPDATE',
    targetType: 'HR_SYNC',
    label: 'Đồng bộ nhân sự & cây tổ chức HR-TKV',
  })
  @ApiOperation({ summary: 'Kích hoạt HrSyncAdapter đồng bộ nhân sự & đơn vị từ HR-TKV' })
  async triggerHrSync(@Req() req: Request & { auth?: AuthenticatedUserContext }) {
    return this.iamOrgService.triggerHrSync(buildAuditActorFromRequest(req));
  }

  // =========================================================================
  // CÂY TỔ CHỨC 42+ ĐƠN VỊ TKV & DANH MỤC DÙNG CHUNG (FR-ADM-03)
  // =========================================================================

  @Get('organizations/tree')
  @RequirePermission('USER_ORG_MANAGE', 'PLAN_BUDGET')
  @ApiOperation({
    summary: 'Lấy cây tổ chức Tập đoàn TKV -> Trường VBS / 42+ đơn vị -> Phòng/Công trường theo DataScope',
  })
  getOrganizationsTree(@CurrentScope() scope: ScopeContext) {
    return this.iamOrgService.getOrganizationTreeForScope(scope);
  }

  @Get('catalogs/:type')
  @RequirePermission('USER_ORG_MANAGE')
  @ApiOperation({
    summary: 'Danh sách danh mục dùng chung (organizations, positions, topics, cost-types)',
  })
  listCatalogs(
    @Param('type', new ZodValidationPipe(CatalogTypeSchema)) type: CatalogType,
    @Query('search') search: string | undefined,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.iamOrgService.listCatalogItems(type, search, scope);
  }

  @Post('catalogs/:type')
  @RequirePermission('USER_ORG_MANAGE')
  @Auditable({
    category: 'SYSTEM',
    action: 'UPDATE',
    targetType: 'CATALOG',
    targetIdParam: 'type',
    label: 'Cập nhật danh mục dùng chung',
  })
  @ApiOperation({
    summary: 'Thêm/cập nhật danh mục dùng chung (tự động tính materialized_path & level cho organizations)',
  })
  async upsertCatalog(
    @Param('type', new ZodValidationPipe(CatalogTypeSchema)) type: CatalogType,
    @Body(new ZodValidationPipe(UpsertCatalogItemSchema)) body: UpsertCatalogItemDto,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.iamOrgService.upsertCatalogItem(
      type,
      body,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  // =========================================================================
  // MA TRẬN PHÂN QUYỀN RBAC 5×12 & CẤU HÌNH HỆ THỐNG (FR-ADM-04, FR-ADM-05)
  // =========================================================================

  @Get('rbac/matrix')
  @RequirePermission('RBAC_AUDIT_SYSTEM')
  @ApiOperation({ summary: 'Lấy ma trận phân quyền 5 vai trò × 12 nhóm quyền × A/T/O/S/NONE' })
  getRbacMatrix() {
    return this.iamOrgService.getRbacMatrixDto();
  }

  @Put('rbac/matrix')
  @RequirePermission('RBAC_AUDIT_SYSTEM')
  @Auditable({
    category: 'RBAC',
    action: 'UPDATE',
    targetType: 'RBAC_MATRIX',
    label: 'Cập nhật ma trận phân quyền RBAC 5×12',
  })
  @ApiOperation({
    summary: 'Cập nhật ma trận phân quyền RBAC 5×12 (áp dụng tức thời, khóa bất biến Audit Log)',
  })
  async updateRbacMatrix(
    @Body() rawBody: Record<string, unknown>,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.iamOrgService.updateRbacMatrix(rawBody ?? {}, buildAuditActorFromRequest(req));
  }

  @Get('settings')
  @RequirePermission('RBAC_AUDIT_SYSTEM')
  @ApiOperation({ summary: 'Đọc cấu hình nhận diện thương hiệu VBS, thang điểm & mẫu thông báo' })
  getSettings() {
    return this.iamOrgService.getSystemSettings();
  }

  @Put('settings')
  @RequirePermission('RBAC_AUDIT_SYSTEM')
  @Auditable({
    category: 'SYSTEM',
    action: 'UPDATE',
    targetType: 'SYSTEM_SETTINGS',
    label: 'Cập nhật thiết lập cấu hình hệ thống',
  })
  @ApiOperation({ summary: 'Cập nhật thiết lập cấu hình hệ thống' })
  async updateSettings(
    @Body(new ZodValidationPipe(UpdateSystemSettingsSchema)) body: UpdateSystemSettingsDto,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.iamOrgService.updateSystemSettings(body, buildAuditActorFromRequest(req));
  }

  // =========================================================================
  // NHẬT KÝ KIỂM TOÁN BẤT BIẾN (FR-ADM-06 — CHỈ ĐỌC & XUẤT CSV, KHÔNG SỬA/XÓA!)
  // =========================================================================

  @Get('audit-logs')
  @RequirePermission('RBAC_AUDIT_SYSTEM')
  @ApiOperation({
    summary: 'Tra cứu nhật ký kiểm toán bất biến (lọc theo danh mục, hành động, kết quả, thời gian)',
  })
  async listAuditLogs(@Query() query: AuditLogQueryParams) {
    const result = await this.auditLogService.query(query);
    return paginated(result.items, result.meta);
  }

  @Get('audit-logs/export')
  @RawResponse()
  @RequirePermission('RBAC_AUDIT_SYSTEM')
  @Auditable({
    category: 'SYSTEM',
    action: 'EXPORT',
    targetType: 'AUDIT_LOG',
    label: 'Xuất nhật ký kiểm toán CSV',
  })
  @ApiOperation({
    summary: 'Xuất nhật ký kiểm toán ra CSV UTF-8 (tự động ghi nhận thêm sự kiện EXPORT vào audit_logs)',
  })
  async exportAuditLogs(
    @Query() query: AuditLogQueryParams,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
    @Res() res: Response,
  ) {
    const csvContent = await this.auditLogService.exportCsv(
      query,
      buildAuditActorFromRequest(req),
    );
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="vbs-nhat-ky-kiem-toan-${dateStamp}.csv"`,
    );
    res.status(HttpStatus.OK).send(csvContent);
  }
}
