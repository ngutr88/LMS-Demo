import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { createJwtKeyProvider } from './jwt-key.provider';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MeController } from './me.controller';
import { TkvAdDomainAuthProvider } from './providers/ad-domain.provider';
import { AUTH_PROVIDER_TOKEN } from './providers/auth-provider.interface';

@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({
        secretOrKeyProvider: createJwtKeyProvider(),
        signOptions: {
          expiresIn: process.env.JWT_ACCESS_TTL || '15m',
        },
      }),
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
