#!/usr/bin/env node
/**
 * Copies the third-party emoji artwork used by the illustrations out of the
 * Iconify JSON package into design/vendor/ so renders are reproducible offline.
 *
 * Source: @iconify-json/fluent-emoji-flat — Microsoft Fluent Emoji (Flat), MIT licence,
 * https://github.com/microsoft/fluentui-emoji
 *
 *   ASSET_TOOLS=/path/with/node_modules node design/scripts/vendor-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTool } from './lib/tools.mjs';

export const FLUENT_ICONS = [
  'automobile',
  'sport-utility-vehicle',
  'delivery-truck',
  'deciduous-tree',
  'evergreen-tree',
  'palm-tree',
  'potted-plant',
  'office-worker',
  'woman-office-worker',
  'high-voltage',
  'sparkles',
  'hourglass-not-done',
  'magnifying-glass-tilted-left',
  'green-heart',
  'shield',
  'office-building',
  'convenience-store',
  'house',
];

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'vendor', 'fluent-emoji-flat');
const set = resolveTool('@iconify-json/fluent-emoji-flat/icons.json');
const pkg = resolveTool('@iconify-json/fluent-emoji-flat/package.json');
mkdirSync(outDir, { recursive: true });
for (const name of FLUENT_ICONS) {
  const icon = set.icons[name];
  if (!icon) throw new Error(`fluent-emoji-flat: missing icon ${name}`);
  const w = icon.width ?? set.width ?? 32;
  const h = icon.height ?? set.height ?? 32;
  writeFileSync(
    join(outDir, `${name}.svg`),
    `<!-- Microsoft Fluent Emoji (Flat) "${name}" — MIT License, (c) Microsoft Corporation. via @iconify-json/fluent-emoji-flat@${pkg.version} -->\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${icon.body}</svg>\n`,
  );
}
console.log(`vendored ${FLUENT_ICONS.length} icons → ${outDir}`);
