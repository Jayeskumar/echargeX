/**
 * Writes the OpenAPI 3 document generated from the live route/DTO metadata.
 *   npm run openapi:export            → ../../docs/api/openapi.json
 *   node dist/cli/export-openapi.js <file> [serverUrl]
 * No database connection is opened (the pool is lazy).
 */
import 'reflect-metadata';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

process.env.DATABASE_URL ??= 'postgres://openapi:openapi@localhost:5432/openapi';
process.env.JWT_ACCESS_SECRET ??= 'openapi-export-placeholder-secret-0123456789';
process.env.LOG_LEVEL = 'silent';
process.env.SWAGGER_ENABLED = 'false';

async function main(): Promise<void> {
  const out = path.resolve(process.argv[2] ?? '../../docs/api/openapi.json');
  const serverUrl = process.argv[3] ?? 'http://localhost:3000';
  const { createApp } = await import('../app.factory');
  const { buildOpenApiDocument } = await import('../common/http/openapi');
  const app = await createApp();
  const doc = buildOpenApiDocument(app, serverUrl);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  await app.close();
  console.log(`✔ OpenAPI ${doc.openapi} with ${Object.keys(doc.paths).length} paths written to ${out}`);
}

main().catch((err: unknown) => {
  console.error('✖ OpenAPI export failed', err);
  process.exit(1);
});
