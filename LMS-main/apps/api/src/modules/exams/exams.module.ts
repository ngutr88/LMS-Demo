import { Module } from '@nestjs/common';
import { ExamAnswerBufferService } from './exam-answer-buffer.service';
import { ExamAutoSubmitService } from './exam-auto-submit.service';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';

@Module({
  controllers: [ExamsController],
  providers: [ExamAnswerBufferService, ExamAutoSubmitService, ExamsService],
  exports: [ExamAnswerBufferService, ExamAutoSubmitService, ExamsService],
})
export class ExamsModule {}
