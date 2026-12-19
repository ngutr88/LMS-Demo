import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  CreateCourseDto,
  CreateCourseSchema,
  FinalizeMaterialDto,
  FinalizeMaterialSchema,
  ListCoursesQueryDto,
  ListCoursesQuerySchema,
  ListMaterialsQueryDto,
  ListMaterialsQuerySchema,
  RequestUploadUrlDto,
  RequestUploadUrlSchema,
  UpdateCourseDto,
  UpdateCourseSchema,
  UpdateMaterialDto,
  UpdateMaterialSchema,
} from '@lms/shared-types';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  RawResponse,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ContentService } from './content.service';

@Controller()
export class ContentController {
  constructor(private readonly contentService: ContentService) {}

  // ===========================================================================
  // THƯ VIỆN HỌC LIỆU SỐ (/materials)
  // ===========================================================================

  @Post('materials/upload-url')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('MATERIAL_MANAGE')
  @Auditable({
    category: 'CONTENT',
    action: 'CREATE',
    targetType: 'MATERIAL',
    label: 'Khởi tạo Presigned Upload URL học liệu số',
  })
  public requestUploadUrl(
    @Body(new ZodValidationPipe(RequestUploadUrlSchema)) body: RequestUploadUrlDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.requestUploadUrl(body, auth, scope);
  }

  @Post('materials/:id/finalize')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('MATERIAL_MANAGE')
  @Auditable({
    category: 'CONTENT',
    action: 'UPDATE',
    targetType: 'MATERIAL',
    label: 'Hoàn tất tải lên & kích hoạt xử lý học liệu',
  })
  public finalizeMaterial(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(FinalizeMaterialSchema)) body: FinalizeMaterialDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.finalizeMaterial(id, body, scope);
  }

  @Get('materials')
  @RequirePermission('MATERIAL_MANAGE')
  public listMaterials(
    @Query(new ZodValidationPipe(ListMaterialsQuerySchema)) query: ListMaterialsQueryDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.listMaterials(query, scope);
  }

  @Get('materials/:id')
  @RequirePermission('MATERIAL_MANAGE')
  public getMaterial(@Param('id') id: string, @CurrentScope() scope: ScopeContext) {
    return this.contentService.getMaterial(id, scope);
  }

  @Patch('materials/:id')
  @RequirePermission('MATERIAL_MANAGE')
  @Auditable({
    category: 'CONTENT',
    action: 'UPDATE',
    targetType: 'MATERIAL',
    label: 'Cập nhật thông tin học liệu số',
  })
  public updateMaterial(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateMaterialSchema)) body: UpdateMaterialDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.updateMaterial(id, body, scope);
  }

  @Delete('materials/:id')
  @RequirePermission('MATERIAL_MANAGE')
  @Auditable({
    category: 'CONTENT',
    action: 'DELETE',
    targetType: 'MATERIAL',
    label: 'Xóa học liệu số',
  })
  public deleteMaterial(@Param('id') id: string, @CurrentScope() scope: ScopeContext) {
    return this.contentService.deleteMaterial(id, scope);
  }

  // ===========================================================================
  // SCORM SANDBOX (/scorm-sandbox/:materialId/*) — CSP cô lập (ATTT Cấp độ 2)
  // ===========================================================================

  @Get('scorm-sandbox/:materialId/*')
  @RawResponse()
  public serveScormSandboxAsset(
    @Param('materialId') materialId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const rawWildcard =
      (req.params as Record<string, string | undefined>)['0'] ??
      req.path.split(`/scorm-sandbox/${materialId}/`)[1] ??
      '';

    let decodedPath = rawWildcard;
    try {
      decodedPath = decodeURIComponent(rawWildcard);
    } catch {
      decodedPath = rawWildcard;
    }

    const asset = this.contentService.getScormSandboxAsset(materialId, decodedPath);

    res.setHeader(
      'Content-Security-Policy',
      'sandbox allow-scripts allow-same-origin allow-forms',
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Type', asset.contentType);
    return res.status(HttpStatus.OK).send(asset.buffer);
  }

  // ===========================================================================
  // DANH MỤC KHÓA HỌC & ĐỀ CƯƠNG (/courses)
  // ===========================================================================

  @Get('courses')
  public listCourses(
    @Query(new ZodValidationPipe(ListCoursesQuerySchema)) query: ListCoursesQueryDto,
    @CurrentUser() auth: AuthenticatedUserContext,
  ) {
    return this.contentService.listCourses(query, auth);
  }

  @Get('courses/:id')
  public getCourse(@Param('id') id: string, @CurrentUser() auth: AuthenticatedUserContext) {
    return this.contentService.getCourseDetail(id, auth);
  }

  @Post('courses')
  @RequirePermission('MATERIAL_MANAGE')
  @Auditable({
    category: 'CONTENT',
    action: 'CREATE',
    targetType: 'COURSE',
    label: 'Tạo mới khóa học gốc',
  })
  public createCourse(
    @Body(new ZodValidationPipe(CreateCourseSchema)) body: CreateCourseDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.createCourse(body, auth, scope);
  }

  @Patch('courses/:id')
  @RequirePermission('MATERIAL_MANAGE')
  @Auditable({
    category: 'CONTENT',
    action: 'UPDATE',
    targetType: 'COURSE',
    label: 'Cập nhật khóa học và đề cương chương/bài',
  })
  public updateCourse(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateCourseSchema)) body: UpdateCourseDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.contentService.updateCourse(id, body, auth, scope);
  }
}
