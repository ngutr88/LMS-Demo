import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CreateProgramDto,
  CreateProgramSchema,
  ListProgramsQueryDto,
  ListProgramsQuerySchema,
  UpdateProgramDto,
  UpdateProgramSchema,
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
import { ContentService } from './content.service';

@Controller('planning')
export class PlanningController {
  constructor(private readonly contentService: ContentService) {}

  @Get('programs')
  public listPrograms(
    @Query(new ZodValidationPipe(ListProgramsQuerySchema)) query: ListProgramsQueryDto,
  ) {
    return this.contentService.listPrograms(query);
  }

  @Post('programs')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'CATALOG',
    action: 'CREATE',
    targetType: 'PROGRAM',
    label: 'Tạo mới chương trình đào tạo',
  })
  public createProgram(
    @Body(new ZodValidationPipe(CreateProgramSchema)) body: CreateProgramDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.createProgram(body, auth, scope);
  }

  @Patch('programs/:id')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'CATALOG',
    action: 'UPDATE',
    targetType: 'PROGRAM',
    label: 'Cập nhật chương trình đào tạo',
  })
  public updateProgram(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateProgramSchema)) body: UpdateProgramDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.updateProgram(id, body, scope);
  }
}
