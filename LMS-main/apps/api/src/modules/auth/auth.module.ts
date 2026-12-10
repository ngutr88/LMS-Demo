import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MeController } from './me.controller';
import { TkvAdDomainAuthProvider } from './providers/ad-domain.provider';
import { AUTH_PROVIDER_TOKEN } from './providers/auth-provider.interface';

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret:
        process.env.JWT_ACCESS_SECRET ||
        'vbs_tkv_attt_level2_jwt_access_secret_change_in_prod',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    {
      provide: AUTH_PROVIDER_TOKEN,
      useClass: TkvAdDomainAuthProvider,
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
