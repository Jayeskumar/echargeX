#!/usr/bin/env node
/**
 * Turns downloaded Wikimedia Commons originals into the app's station photos.
 * Provenance + licences live in design/photos.json (slot → source, author, licence, crop).
 *
 *   1. Download each `original` (or a ≥1280 px thumbnail from upload.wikimedia.org) into a
 *      folder as <slot>.jpg, e.g. downloads/station-01.jpg
 *   2. ASSET_TOOLS=… node design/scripts/process-photos.mjs downloads/
 *
 * Output: apps/mobile/assets/images/stations/<slot>.jpg — 1200×800, ≤ 180 KB, metadata stripped.
 * Remember to update apps/mobile/assets/ATTRIBUTIONS.md when photos change.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTool } from './lib/tools.mjs';

const sharp = resolveTool('sharp');
const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const OUT = join(ROOT, 'apps', 'mobile', 'assets', 'images', 'stations');
const LIMIT = 178 * 1024;
const inDir = resolve(process.argv[2] ?? 'downloads');
const photos = JSON.parse(readFileSync(join(ROOT, 'design', 'photos.json'), 'utf8'));

async function encode(src, crop, soften) {
  const base = sharp(src).rotate().resize(1200, 800, { fit: 'cover', position: crop }).modulate({ saturation: 1.04 });
  const tuned = soften ? base.blur(0.75) : base.sharpen({ sigma: 0.5 });
  let q = soften ? 76 : 80;
  let buf;
  do {
    buf = await tuned.clone().jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
    q -= 3;
  } while (buf.length > LIMIT && q >= (soften ? 55 : 62));
  return buf;
}

for (const [slot, meta] of Object.entries(photos)) {
  const src = join(inDir, `${slot}.jpg`);
  if (!existsSync(src)) {
    console.log(`${slot}: missing ${src} — skipped`);
    continue;
  }
  let buf = await encode(src, meta.crop ?? 'centre', false);
  if (buf.length > LIMIT) buf = await encode(src, meta.crop ?? 'centre', true);
  writeFileSync(join(OUT, `${slot}.jpg`), buf);
  console.log(`${slot}: ${(buf.length / 1024).toFixed(1)} KB  ${meta.license}  ${meta.title}`);
}
