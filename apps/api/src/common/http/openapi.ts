import { type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { ApiErrorBodyDto } from '../dto/api-error.dto';

export function buildOpenApiDocument(app: INestApplication, serverUrl?: string): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('eChargeX API')
    .setDescription(
      [
        'Cross-vendor EV charging-station discovery platform.',
        '',
        '* **Drivers** search & review stations of every approved charging-point operator.',
        '* **Vendors (CPOs)** manage their organisation, stations, connectors and API keys.',
        '* **Vendor systems** push real-time connector status with an `X-API-Key` (OCPI-inspired).',
        '* **Platform admins** verify vendors.',
        '',
        'All errors use the `ApiErrorBody` envelope (RFC 7807 inspired). Every response carries `X-Request-Id`.',
      ].join('\n'),
    )
    .setVersion('1.0.0')
    .setContact('eChargeX Platform Team', 'https://echargex.app', 'platform@echargex.app')
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description: 'Access token from /v1/auth/login',
    })
    .addApiKey(
      { type: 'apiKey', in: 'header', name: 'X-API-Key', description: 'Vendor integration key (ecx_live_…)' },
      'ApiKey',
    )
    .addTag('Auth')
    .addTag('Stations')
    .addTag('Vendors')
    .addTag('Me')
    .addTag('Vendor portal')
    .addTag('Integrations (vendor API keys)')
    .addTag('Admin')
    .addTag('Health');
  if (serverUrl) builder.addServer(serverUrl);
  return SwaggerModule.createDocument(app, builder.build(), { extraModels: [ApiErrorBodyDto] });
}
