import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import type { Env } from './config/env';

const SWAGGER_UI_CDN = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.34.1';

async function bootstrap(): Promise<void> {
  // rawBody is required so POST /webhooks/payment can verify HMAC-SHA256 signatures over the exact payload bytes.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const isVercel = Boolean(process.env.VERCEL);

  // Trust Vercel's reverse proxy hop so @ClientIp() and ThrottlerGuard read the real client IP.
  app.set('trust proxy', 1);
  app.use(
    helmet(
      isVercel
        ? {
            contentSecurityPolicy: {
              directives: {
                'script-src': ["'self'", 'https://cdn.jsdelivr.net'],
                'style-src': ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
                'img-src': ["'self'", 'data:', 'https://cdn.jsdelivr.net'],
              },
            },
          }
        : undefined,
    ),
  );
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: config
      .get('CORS_ORIGIN', { infer: true })
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    credentials: true,
  });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Inventory and POS System API')
    .setDescription('REST API for the Inventory and POS System (SRS v1.0, Group 6)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
    isVercel
      ? {
          customCssUrl: `${SWAGGER_UI_CDN}/swagger-ui.css`,
          customJs: [`${SWAGGER_UI_CDN}/swagger-ui-bundle.js`, `${SWAGGER_UI_CDN}/swagger-ui-standalone-preset.js`],
          customfavIcon: `${SWAGGER_UI_CDN}/favicon-32x32.png`,
        }
      : undefined,
  );

  await app.listen(config.get('PORT', { infer: true }));
}

void bootstrap();
