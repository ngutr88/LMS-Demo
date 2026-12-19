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
import { ClassesService, UploadedImportFile } from './classes.service';

@ApiTags('Classes & Enrollments')
@ApiBearerAuth()
@Controller('classes')
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Get()
  @RequirePermission('CLASS_MANAGE', 'COURSE_LEARN')
  @ApiOperation({
    summary: 'Danh sách lớp học (lọc theo DataScope A/T/O/S, tìm kiếm tiếng Việt, phân trang)',
  })
  listClasses(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.classesService.listClasses(query, user, scope);
  }

  @Get(':id')
  @RequirePermission('CLASS_MANAGE', 'COURSE_LEARN')
  @ApiOperation({
    summary: 'Chi tiết lớp học kèm sĩ số hiện tại, trọng số & ngưỡng hoàn thành',
  })
  getClassDetail(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.classesService.getClassDetail(id, user, scope);
  }

  @Post()
  @RequirePermission('CLASS_MANAGE')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'CLASS',
    label: 'Mở lớp học mới',
  })
  @ApiOperation({
    summary: 'Khởi tạo lớp học mới (kiểm tra tổng trọng số = 100% & DataScope đơn vị chủ trì)',
  })
  createClass(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.classesService.createClass(
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Patch(':id')
  @RequirePermission('CLASS_MANAGE')
  @Auditable({
    category: 'CLASS',
    action: 'UPDATE',
    targetType: 'CLASS',
    label: 'Cập nhật thông tin & cấu hình lớp học',
  })
  @ApiOperation({
    summary: 'Cập nhật cấu hình lớp học (kiểm tra tổng trọng số = 100% & Anti-IDOR DataScope)',
  })
  updateClass(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.classesService.updateClass(
      id,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post(':id/enroll')
  @RequirePermission('CLASS_ENROLL')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'CLASS_ENROLLMENT',
    label: 'Học viên tự đăng ký lớp học',
  })
  @ApiOperation({
    summary: 'Học viên tự đăng ký lớp học (kiểm tra tiên quyết, sĩ số, danh sách chờ Waitlist)',
  })
  enrollSelf(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.classesService.enrollSelf(
      id,
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }

  @Get(':id/enrollments')
  @RequirePermission('CLASS_MANAGE', 'CLASS_ENROLL')
  @ApiOperation({
    summary: 'Danh sách học viên ghi danh của lớp (lọc trạng thái, nguồn ghi danh, tìm kiếm)',
  })
  listEnrollments(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.classesService.listClassEnrollments(id, query, user, scope);
  }

  @Post(':id/enrollments/import')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('CLASS_ENROLL')
  @UseInterceptors(FileInterceptor('file'))
  @Auditable({
    category: 'CLASS',
    action: 'IMPORT',
    targetType: 'CLASS_ENROLLMENT',
    label: 'Ghi danh hàng loạt học viên vào lớp',
  })
  @ApiOperation({
    summary: 'Nhập danh sách ghi danh hàng loạt (JSON/CSV) có kiểm soát DataScope từng học viên',
  })
  importEnrollments(
    @Param('id') id: string,
    @Body() body: unknown,
    @UploadedFile() file: UploadedImportFile | undefined,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.classesService.importClassEnrollments(
      id,
      body,
      file,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post(':id/enrollments/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('CLASS_ENROLL')
  @Auditable({
    category: 'CLASS',
    action: 'APPROVE',
    targetType: 'CLASS_ENROLLMENT',
    label: 'Phê duyệt hoặc từ chối hồ sơ ghi danh lớp học',
  })
  @ApiOperation({
    summary: 'Phê duyệt / từ chối hồ sơ ghi danh chờ duyệt (tự động đôn Waitlist khi còn chỗ)',
  })
  approveEnrollments(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.classesService.approveOrRejectEnrollments(
      id,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }
}
