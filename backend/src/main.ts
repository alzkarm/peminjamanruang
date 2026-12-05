import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { join } from 'path';
import * as fs from 'fs';
import helmet from 'helmet';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Trust proxy for reverse proxies (Next.js rewrites, Nginx, Docker)
  app.getHttpAdapter().getInstance().set('trust proxy', true);

  // Disable X-Powered-By to prevent technology stack leakage
  app.getHttpAdapter().getInstance().disable('x-powered-by');

  // Security Headers via Helmet
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // Ensure persistent uploads directory exists
  const configuredUploadPath =
    process.env.STORAGE_LOCAL_PATH ||
    process.env.STORAGE_PATH ||
    process.env.UPLOAD_DIR;
  const uploadDir = configuredUploadPath
    ? join(process.cwd(), configuredUploadPath)
    : join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  // Compatibility for reverse proxies (e.g. Apache ProxyPass /api/ -> :4000/)
  // that strip the '/api' prefix before forwarding to NestJS.
  app.use((req: any, _res: any, next: () => void) => {
    if (typeof req.url === 'string') {
      const normalized = req.url.replace(/^\/+/, '/');
      if (
        normalized !== '/api' &&
        !normalized.startsWith('/api/') &&
        !normalized.startsWith('/api?')
      ) {
        req.url = `/api${normalized === '/' ? '' : normalized}`;
      } else if (normalized !== req.url) {
        req.url = normalized;
      }
    }
    next();
  });

  // Global Prefix
  app.setGlobalPrefix('api');

  // CORS: explicit allowlist only. An empty CORS_ORIGINS falls back to the
  // local dev frontend so credentials are never reflected to arbitrary origins.
  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  const allowedOrigins =
    configuredOrigins.length > 0
      ? configuredOrigins
      : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  logger.log(`🔐 CORS allowed origins: ${allowedOrigins.join(', ')}`);

  // CORS
  app.enableCors({
    origin: allowedOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global Exception Filter
  app.useGlobalFilters(new AllExceptionsFilter());

  const port = process.env.PORT || 4000;
  await app.listen(port, '0.0.0.0');

  const currentEnv = process.env.NODE_ENV || 'development';
  logger.log(`=======================================================`);
  logger.log(`🚀 SIPERU YARSI Backend running on: http://localhost:${port}/api`);
  logger.log(`🌐 Mode: ${currentEnv.toUpperCase()}`);
  logger.log(`📦 Database ORM: Prisma Client (MariaDB / MySQL)`);
  logger.log(`🔐 Authentication: Passport-JWT & LDAP YARSI SSO`);
  logger.log(`=======================================================`);
}

bootstrap();
