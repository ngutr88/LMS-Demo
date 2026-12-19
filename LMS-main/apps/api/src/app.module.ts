import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { DataScopeGuard } from './common/guards/data-scope.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { AssignmentsModule } from './modules/assignments/assignments.module';
import { AuditModule } from './modules/audit/audit-log.service';
import { AuthModule } from './modules/auth/auth.module';
import { CertificatesModule } from './modules/certificates/certificates.module';
import { ClassesModule } from './modules/classes/classes.module';
import { ContentModule } from './modules/content/content.module';
import { HealthModule } from './modules/health/health.module';
import { IamOrgModule } from './modules/iam-org/iam-org.module';
import { InteractionModule } from './modules/interaction/interaction.module';
import { LearningModule } from './modules/learning/learning.module';
import { StrategicPlanningModule } from './modules/planning/planning.module';
import { ExamsModule } from './modules/exams/exams.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { Phase3Module } from './modules/phase3/phase3.module';
import { ProctoringWsModule } from './modules/proctoring-ws/proctoring-ws.module';
import { ReportsModule } from './modules/reports/reports.module';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    StorageModule,
    AuditModule,
    AuthModule,
    // Express duyệt tuần tự. Đăng ký đường dẫn thi trước các nhóm quản trị.
    ExamsModule,
    IamOrgModule,
    ContentModule,
    ClassesModule,
    Phase3Module,
    LearningModule,
    ProctoringWsModule,
    AssignmentsModule,
    CertificatesModule,
    NotificationsModule,
    ReportsModule,
    StrategicPlanningModule,
    InteractionModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: DataScopeGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditLogInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseEnvelopeInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
