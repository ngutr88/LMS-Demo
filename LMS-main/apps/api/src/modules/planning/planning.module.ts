import { Module } from '@nestjs/common';
import { StrategicPlanningController } from './strategic-planning.controller';
import { StrategicPlanningService } from './strategic-planning.service';

@Module({
  controllers: [StrategicPlanningController],
  providers: [StrategicPlanningService],
  exports: [StrategicPlanningService],
})
export class StrategicPlanningModule {}
