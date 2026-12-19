import 'reflect-metadata';
import { INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { ExamPool } from './exam-pool';
import { installExamRouter } from './modules/exams/exam-router';
import { AppModule } from './app.module';

const DEFAULT_DEV_CORS_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5501',
  'http://127.0.0.1:5501',
  'https://*.vbs.edu.vn',
  'https://*.tkv.vn',
];

const DEFAULT_PROD_CORS_ORIGINS = ['https://*.vbs.edu.vn', 'https://*.tkv.vn'];

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, '').toLowerCase();
}

export function getAllowedCorsOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const configured = env.CORS_ORIGINS?.split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (configured && configured.length > 0) {
    return configured;
  }

  if (env.NODE_ENV === 'production') {
    const prodDefaults = [...DEFAULT_PROD_CORS_ORIGINS];
    if (env.PUBLIC_WEB_URL?.trim()) {
      prodDefaults.push(env.PUBLIC_WEB_URL.trim());
    }
    return prodDefaults;
  }

  return [...DEFAULT_DEV_CORS_ORIGINS];
}

export function isCorsOriginAllowed(
  origin: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  // Cho phép request không có Origin header (server-to-server, mobile native, healthcheck)
  if (!origin) {
    return true;
  }

  const normalizedOrigin = normalizeOrigin(origin);
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(normalizedOrigin);
  } catch {
    return false;
  }

  const allowedRules = getAllowedCorsOrigins(env);
  for (const rawRule of allowedRules) {
    const rule = normalizeOrigin(rawRule);
    if (!rule) continue;

    if (rule === normalizedOrigin) {
      return true;
    }

    // Hỗ trợ wildcard subdomain an toàn dạng https://*.vbs.edu.vn hoặc https://*.tkv.vn
    const wildcardMatch = rule.match(/^(https?):\/\/\*\.([a-z0-9.-]+)(?::(\d+))?$/);
    if (wildcardMatch) {
      const [, ruleProtocol, baseDomain, rulePort] = wildcardMatch;
      const protocolMatches = parsedOrigin.protocol === `${ruleProtocol}:`;
      const portMatches = rulePort ? parsedOrigin.port === rulePort : parsedOrigin.port === '';
      const hostMatches =
        parsedOrigin.hostname.endsWith(`.${baseDomain}`) &&
        parsedOrigin.hostname.length > baseDomain.length + 1;

      if (protocolMatches && portMatches && hostMatches) {
        return true;
      }
    }
  }

  return false;
}

export function configureNestApp(app: INestApplication): INestApplication {
  app.use(cookieParser());
  // WebSocket native (`ws`) cho kênh Giám sát thi realtime /ws/proctoring — dùng chung cổng HTTP
  app.useWebSocketAdapter(new WsAdapter(app));

  app.enableCors({
    origin: (origin, callback) => {
      if (isCorsOriginAllowed(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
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

  if (process.env.EXAM_CLUSTER_ID) {
    const pool = new ExamPool(app, Number(process.env.EXAM_WORKER_COUNT));
    installExamRouter(app, pool.urls, pool.transports);
    await app.init();
    try { await pool.start(); }
    catch (error) { await pool.close(); await app.close(); throw error; }
    const shutdown = async () => {
      await pool.close();
      await app.close();
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  }
  const port = Number(process.env.API_PORT || process.env.PORT || 4000);
  const host = process.env.API_HOST || '0.0.0.0';

  if (process.env.EXAM_CLUSTER_ID) {
    app.getHttpServer().keepAliveTimeout = 65000;
    const server = app.getHttpServer();
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen({ port, host, backlog: 2048 }, resolve);
    });
  } else {
    await app.listen(port, host);
  }
  logger.log(
    `E-Learning VBS Core API đang chạy tại http://127.0.0.1:${port}/api/v1 (Swagger: http://127.0.0.1:${port}/api/docs)`,
  );
}

if (require.main === module) {
  void bootstrap();
}
