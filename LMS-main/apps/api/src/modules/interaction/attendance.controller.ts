import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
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
import { InteractionService } from './interaction.service';

@ApiTags('Attendance QR & Manual Records')
@ApiBearerAuth()
@Controller()
export class AttendanceController {
  constructor(private readonly interactionService: InteractionService) {}

  @Get('classes/:id/attendance-sessions')
  @RequirePermission('ATTENDANCE_GRADE')
  @ApiOperation({
    summary: 'Danh sách buổi điểm danh mã QR động của lớp học (GV Scope O, CBQL Scope T, AD Scope A)',
  })
  listClassAttendanceSessions(
    @Param('id') classId: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.interactionService.listClassAttendanceSessions(classId, user, scope);
  }

  @Post('classes/:id/attendance-sessions')
  @RequirePermission('ATTENDANCE_GRADE')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'ATTENDANCE_SESSION',
    label: 'Khởi tạo buổi điểm danh mã QR động',
  })
  @ApiOperation({
    summary: 'Tạo buổi học điểm danh mới kèm mã QR động ký HMAC-SHA256 có thời hạn',
  })
  createClassAttendanceSession(
    @Param('id') classId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.interactionService.createClassAttendanceSession(
      classId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('attendance-sessions/:id/refresh-qr')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('ATTENDANCE_GRADE')
  @Auditable({
    category: 'CLASS',
    action: 'UPDATE',
    targetType: 'ATTENDANCE_SESSION_QR',
    label: 'Xoay mới khóa mã QR điểm danh động',
  })
  @ApiOperation({
    summary: 'Xoay qrTokenSecret mới & gia hạn qrExpiresAt, vô hiệu hóa ngay ảnh chụp mã QR cũ',
  })
  refreshAttendanceSessionQr(
    @Param('id') sessionId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.interactionService.refreshAttendanceSessionQr(
      sessionId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('attendance/qr-checkin')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'ATTENDANCE_QR_CHECKIN',
    label: 'Học viên quét mã QR điểm danh buổi học',
  })
  @ApiOperation({
    summary: 'Học viên quét mã QR động điểm danh có mặt (400 QR không hợp lệ, 410 hết hạn, 403 chưa ghi danh ACTIVE)',
  })
  qrCheckinAttendance(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.interactionService.qrCheckinAttendance(
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }

  @Put('attendance-sessions/:id/records')
  @RequirePermission('ATTENDANCE_GRADE')
  @Auditable({
    category: 'GRADING',
    action: 'UPDATE',
    targetType: 'ATTENDANCE_RECORD',
    label: 'Cập nhật bảng điểm danh thủ công buổi học',
  })
  @ApiOperation({
    summary: 'Giảng viên / CBQL cập nhật điểm danh thủ công (PRESENT / LATE / ABSENT / EXCUSED)',
  })
  updateAttendanceSessionRecords(
    @Param('id') sessionId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.interactionService.updateAttendanceSessionRecords(
      sessionId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }
}
