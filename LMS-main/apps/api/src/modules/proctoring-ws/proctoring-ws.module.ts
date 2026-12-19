import { Global, Module } from '@nestjs/common';
import { ExamsModule } from '../exams/exams.module';
import { ProctoringEventBus } from './proctoring-event-bus.service';
import { ProctoringWsAuthService } from './proctoring-ws-auth.service';
import { ProctoringGateway } from './proctoring.gateway';

/**
 * Module WebSocket Giám sát thi `/ws/proctoring` (FR-EXM-04).
 * `@Global` để `ExamsService` (ExamsModule) inject được `ProctoringEventBus` mà không tạo phụ thuộc
 * vòng giữa 2 module (Gateway phụ thuộc ExamsService; ExamsService chỉ phụ thuộc Bus).
 */
@Global()
@Module({
  imports: [ExamsModule],
  providers: [ProctoringEventBus, ProctoringWsAuthService, ProctoringGateway],
  exports: [ProctoringEventBus],
})
export class ProctoringWsModule {}
