import 'reflect-metadata';
import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

export function configureNestApp(app: INestApplication): INestApplication {
  app.use(cookieParser());

  app.enableCors({
    origin: (origin, callback) => {
      // Hỗ trợ localhost/127.0.0.1 & mạng Intranet VBS-TKV
      callback(null, origin || true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Active-Role',
      'X-Client-Platform',
      'X-Trace-Id',
      'Accept',
    ],
    exposedHeaders: ['X-Trace-Id', 'Content-Disposition'],
  });

  const prefix = (process.env.API_PREFIX || '/api/v1').replace(/^\/+/, '');
  app.setGlobalPrefix(prefix);

  if (process.env.SWAGGER_ENABLED !== 'false' && process.env.NODE_ENV !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('E-Learning VBS (TKV) — Core Backend API')
      .setDescription(
        'Đặc tả API Hệ thống Quản lý Đào tạo Trực tuyến Trường Quản trị Kinh doanh Vinacomin (VBS — Tập đoàn TKV) — Tuân thủ ATTT Cấp độ 2.',
      )
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  return app;
}

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  configureNestApp(app);

  const port = Number(process.env.API_PORT || process.env.PORT || 4000);
  const host = process.env.API_HOST || '0.0.0.0';

  await app.listen(port, host);
  logger.log(
    `E-Learning VBS Core API đang chạy tại http://127.0.0.1:${port}/api/v1 (Swagger: http://127.0.0.1:${port}/api/docs)`,
  );
}

if (require.main === module) {
  void bootstrap();
}
