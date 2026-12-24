import { type INestApplication, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { buildProblem, ProblemDetailsFilter } from './common/filters/problem-details.filter';
import { buildOpenApiDocument } from './common/http/openapi';
import { requestContextMiddleware } from './common/http/request-context';
import { createValidationPipe } from './common/http/validation';
import { AppConfigService } from './config/app-config.service';

/**
 * Builds a fully configured (but not listening) application. Shared by main.ts, the e2e suite and
 * the OpenAPI exporter so every entry point runs exactly the same middleware stack.
 */
export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, bodyParser: false });
  const config = app.get(AppConfigService);
  app.useLogger(app.get(Logger));
  app.flushLogs();

  app.set('trust proxy', config.get('TRUST_PROXY_HOPS'));
  app.disable('x-powered-by');
  app.use(requestContextMiddleware);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(compression());
  app.use(
    express.json({ limit: config.get('BODY_LIMIT'), strict: true, type: ['application/json', 'application/*+json'] }),
  );
  // Body-parser errors happen before Nest's router; render them with the same envelope.
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!err) return next();
    const { body } = buildProblem(err, config.get('PROBLEM_TYPE_BASE_URL'), (req as unknown as { id?: string }).id);
    res.status(body.status).json(body);
  });

  const origins = config.get('CORS_ORIGINS');
  app.enableCors({
    origin: origins.includes('*') ? true : origins.length ? origins : false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-API-Key', 'X-Request-Id', 'Accept-Language'],
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
    maxAge: 600,
  });

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ProblemDetailsFilter(config.get('PROBLEM_TYPE_BASE_URL')));
  app.enableShutdownHooks();

  if (config.get('SWAGGER_ENABLED')) setupSwagger(app, config.get('PUBLIC_BASE_URL'));
  return app;
}

export function setupSwagger(app: INestApplication, serverUrl: string): void {
  const document = buildOpenApiDocument(app, serverUrl);
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
    customSiteTitle: 'eChargeX API',
    swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
  });
}
