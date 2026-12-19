import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  LoginRequestDto,
  LoginRequestSchema,
  MfaVerifyDto,
  MfaVerifySchema,
  SsoCallbackDto,
  SsoCallbackSchema,
} from '@lms/shared-types';
import { REFRESH_TOKEN_COOKIE_NAME } from '../../common/constants';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentUser,
  Public,
} from '../../common/decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { extractClientIp, extractUserAgent } from '../../common/request-context.util';
import { AuthService } from './auth.service';

@ApiTags('Auth — Xác thực AD-SSO & Local MFA (FR-ADM-01)')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 7 * 24 * 3600 * 1000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
    });
  }

  private extractRefreshToken(
    req: Request,
    body: { refreshToken?: string } | undefined,
  ): string | undefined {
    const cookieToken = (req.cookies as Record<string, string | undefined> | undefined)?.[
      REFRESH_TOKEN_COOKIE_NAME
    ];
    if (cookieToken && cookieToken.trim().length > 0) {
      return cookieToken.trim();
    }

    // Hỗ trợ fallback đọc refreshToken từ body cho Mobile client (X-Client-Platform: MOBILE / mobile-ios / mobile-android)
    // và các client không dùng cookie jar
    const bodyToken = body?.refreshToken?.trim();
    if (bodyToken && bodyToken.length > 0) {
      return bodyToken;
    }

    return undefined;
  }

  @Public()
  @Get('sso/initiate')
  @ApiOperation({ summary: 'Khởi tạo luồng đăng nhập SSO qua AD-Domain TKV' })
  async initiateSso(@Query('redirectUri') redirectUri?: string) {
    return this.authService.initiateSso(redirectUri);
  }

  @Public()
  @Post('sso/callback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xử lý callback SSO AD-Domain TKV và cấp phiên LMS' })
  async ssoCallback(
    @Body(new ZodValidationPipe(SsoCallbackSchema)) body: SsoCallbackDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.handleSsoCallback(body, {
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    this.setRefreshCookie(res, issued.rawRefreshToken);
    return issued.response;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng nhập tài khoản cục bộ (tự khóa 15p sau 5 lần sai, trả mfaChallengeToken khi bật MFA)',
  })
  async login(
    @Body(new ZodValidationPipe(LoginRequestSchema)) body: LoginRequestDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginLocal(body, {
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    if (result.rawRefreshToken) {
      this.setRefreshCookie(res, result.rawRefreshToken);
    }
    return result.response;
  }

  @Public()
  @Post('mfa/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác thực mã OTP 6 chữ số (TOTP RFC 6238) hoàn tất đăng nhập' })
  async verifyMfa(
    @Body(new ZodValidationPipe(MfaVerifySchema)) body: MfaVerifyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.verifyMfa(body, {
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    this.setRefreshCookie(res, issued.rawRefreshToken);
    return issued.response;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Làm mới Access Token với cơ chế Refresh Token Rotation' })
  async refresh(
    @Body() body: { refreshToken?: string } | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = this.extractRefreshToken(req, body);
    const issued = await this.authService.refreshSession(rawToken, {
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    this.setRefreshCookie(res, issued.rawRefreshToken);
    return issued.response;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @Auditable({
    category: 'AUTH',
    action: 'LOGOUT',
    targetType: 'SESSION',
    label: 'Đăng xuất và thu hồi phiên làm việc',
  })
  @ApiOperation({ summary: 'Đăng xuất, thu hồi Refresh Token và ghi Audit Log' })
  async logout(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() body: { refreshToken?: string } | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = this.extractRefreshToken(req, body);
    this.clearRefreshCookie(res);
    return this.authService.logout(user.userId, rawToken, {
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
  }
}
