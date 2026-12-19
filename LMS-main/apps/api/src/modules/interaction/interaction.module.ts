import { Module } from '@nestjs/common';
import { AttendanceController } from './attendance.controller';
import { DiscussionsFeedbackController } from './discussions-feedback.controller';
import { InteractionService } from './interaction.service';

@Module({
  controllers: [AttendanceController, DiscussionsFeedbackController],
  providers: [InteractionService],
  exports: [InteractionService],
})
export class InteractionModule {}
