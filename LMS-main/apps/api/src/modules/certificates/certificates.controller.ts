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
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  Public,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { buildAuditActorFromRequest } from '../../common/request-context.util';
import { CertificatesService } from './certificates.service';

@ApiTags('Certificates & Public QR Verification')
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get('templates')
  @ApiBearerAuth()
  @RequirePermission('CERT_COMPLETION')
  @ApiOperation({
    summary: 'Danh sách mẫu phôi chứng chỉ điện tử VBS (ATLĐ 24 tháng, Quản trị vô thời hạn...)',
  })
  listTemplates() {
    return this.certificatesService.listCertificateTemplates();
  }

  @Post('templates')
  @ApiBearerAuth()
  @RequirePermission('CERT_COMPLETION')
  @Auditable({
    category: 'CERTIFICATE',
    action: 'CREATE',
    targetType: 'CERTIFICATE_TEMPLATE',
    label: 'Khởi tạo mẫu phôi chứng chỉ điện tử mới',
  })
  @ApiOperation({
    summary: 'Tạo mẫu phôi chứng chỉ điện tử mới',
  })
  createTemplate(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.certificatesService.createCertificateTemplate(
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }

  @Patch('templates/:id')
  @ApiBearerAuth()
  @RequirePermission('CERT_COMPLETION')
  @Auditable({
    category: 'CERTIFICATE',
    action: 'UPDATE',
    targetType: 'CERTIFICATE_TEMPLATE',
    label: 'Cập nhật mẫu phôi chứng chỉ điện tử',
  })
  @ApiOperation({
    summary: 'Cập nhật cấu hình mẫu phôi chứng chỉ điện tử',
  })
  updateTemplate(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.certificatesService.updateCertificateTemplate(
      id,
      body,
      buildAuditActorFromRequest(req),
    );
  }

  @Public()
  @Get('verify/:certCode')
  @ApiOperation({
    summary:
      'Tra cứu xác thực công khai mã QR chứng chỉ VBS-YYYY-XXXX (không cần JWT, che mã nhân viên)',
  })
  verifyCertificatePublic(@Param('certCode') certCode: string) {
    return this.certificatesService.verifyCertificatePublic(certCode);
  }

  @Get()
  @ApiBearerAuth()
  @RequirePermission('CERT_COMPLETION', 'COURSE_LEARN')
  @ApiOperation({
    summary:
      'Danh sách chứng chỉ điện tử (HV chỉ thấy của chính mình; CBQL/AD lọc theo DataScope T/A)',
  })
  listCertificates(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.certificatesService.listCertificates(query, user, scope);
  }

  @Get(':id/download')
  @ApiBearerAuth()
  @RequirePermission('CERT_COMPLETION', 'COURSE_LEARN')
  @ApiOperation({
    summary:
      'Tải tệp PDF 1.4 chứng chỉ điện tử kèm QR & SHA-256 (chặn 403 CERTIFICATE_REVOKED_DOWNLOAD_BLOCKED nếu đã thu hồi)',
  })
  downloadCertificatePdf(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.certificatesService.downloadCertificatePdf(id, user, scope);
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @RequirePermission('CERT_COMPLETION')
  @Auditable({
    category: 'CERTIFICATE',
    action: 'REVOKE',
    targetType: 'CERTIFICATE',
    label: 'Thu hồi chứng chỉ điện tử VBS-YYYY-XXXX',
  })
  @ApiOperation({
    summary: 'Thu hồi chứng chỉ điện tử kèm lý do & ghi Audit Log bất biến',
  })
  revokeCertificate(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.certificatesService.revokeCertificate(
      id,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Get(':id')
  @ApiBearerAuth()
  @RequirePermission('CERT_COMPLETION', 'COURSE_LEARN')
  @ApiOperation({
    summary: 'Chi tiết chứng chỉ điện tử VBS-YYYY-XXXX (chống IDOR chéo người dùng/đơn vị)',
  })
  getCertificateDetail(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.certificatesService.getCertificateDetail(id, user, scope);
  }
}
