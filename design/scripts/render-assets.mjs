#!/usr/bin/env node
/**
 * eChargeX asset pipeline — builds every brand SVG source into design/svg/ and
 * renders the app rasters into apps/mobile/assets/ at their exact sizes.
 *
 * Usage (from the repo root):
 *   ASSET_TOOLS=/path/to/dir/with/node_modules node design/scripts/render-assets.mjs [groups…]
 *   groups: brand logos markers illustrations scenes   (default: all except scenes)
 *
 * Tools: playwright (Chromium) is required; sharp is optional but strongly recommended
 * (PNG palette quantisation + mozjpeg). Neither is an app dependency.
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer } from './lib/render.mjs';
import * as B from './lib/brand.mjs';
import { ILLUSTRATIONS } from './lib/illustrations.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const SVG_DIR = join(ROOT, 'design', 'svg');
const ASSETS = join(ROOT, 'apps', 'mobile', 'assets');
const IMAGES = join(ASSETS, 'images');

const args = process.argv.slice(2);
const groups = new Set(args.length ? args : ['brand', 'logos', 'markers', 'illustrations']);

const r = await createRenderer();
if (!r.hasSharp) console.warn('⚠ sharp not found — PNGs will not be palette-optimised.');

function save(file, buf) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, buf);
  console.log(`  ${file.replace(ROOT + '/', '')}  ${(buf.length / 1024).toFixed(1)} KB`);
}
function saveSvg(rel, svg) {
  const file = join(SVG_DIR, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, svg.trim() + '\n');
}

/** Renders an SVG at @1x/@2x/@3x (base = @1x size). */
async function renderScaled(svg, base, w, h, opts = {}) {
  for (const [scale, suffix] of [
    [1, ''],
    [2, '@2x'],
    [3, '@3x'],
  ]) {
    const png = await r.render(svg, { width: Math.round(w * scale), height: Math.round(h * scale) });
    save(join(IMAGES, `${base}${suffix}.png`), await r.optimisePng(png, opts));
  }
}

const NAVY = B.palette.navy[900];

/* ------------------------------------------------------------------ */
/* Brand: app icon, adaptive icon layers, splash, favicon               */
/* ------------------------------------------------------------------ */
if (groups.has('brand')) {
  console.log('brand');
  const S = 1024;

  // iOS / store icon — full bleed, opaque.
  const icon = B.appIconSvg(S);
  saveSvg('brand/app-icon.svg', icon);
  save(join(ASSETS, 'icon.png'), await r.optimisePng(await r.render(icon, { width: S, height: S, transparent: false }), { opaque: true, palette: false }));

  // Android adaptive icon. Foreground content must stay inside the 66dp-of-108dp
  // safe circle (radius ≈ 0.306 × 1024 = 313 px).
  const fgMarkBox = 640; // pin height = 0.86 × 640 ≈ 550 px
  const fgOff = (S - fgMarkBox) / 2;
  const g = B.markGeometry(512);
  const k = fgMarkBox / 512;
  const tipY = fgOff + g.tipY * k;
  const foreground = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
    ${B.ripples({ cx: S / 2, cy: tipY - 4, rx: 70 })}
    ${B.nest(B.markSvg({ box: 512 }), fgOff, fgOff, fgMarkBox, fgMarkBox)}
  </svg>`;
  saveSvg('brand/android-icon-foreground.svg', foreground);
  save(join(ASSETS, 'android-icon-foreground.png'), await r.optimisePng(await r.render(foreground, { width: S, height: S })));

  const background = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">${B.iconBackground(S)}</svg>`;
  saveSvg('brand/android-icon-background.svg', background);
  save(join(ASSETS, 'android-icon-background.png'), await r.optimisePng(await r.render(background, { width: S, height: S, transparent: false }), { opaque: true }));

  const mono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
    ${B.nest(B.markMonoSvg({ box: 512, color: '#FFFFFF' }), fgOff, fgOff, fgMarkBox, fgMarkBox)}
  </svg>`;
  saveSvg('brand/android-icon-monochrome.svg', mono);
  save(join(ASSETS, 'android-icon-monochrome.png'), await r.optimisePng(await r.render(mono, { width: S, height: S }), { colors: 64 }));

  // Splash: mark + wordmark, all content inside the inscribed circle (Android 12+
  // splash API masks the icon to a circle).
  const wm = B.wordmarkSvg({ text: '#FFFFFF', accent: B.palette.volt[500] });
  const wmW = 560;
  const wmH = (wmW * wm.height) / wm.width;
  const markBox = 500;
  const markTop = 150;
  const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
    ${B.nest(B.markSvg({ box: 512, bolt: NAVY }), (S - markBox) / 2, markTop, markBox, markBox)}
    ${B.nest(wm.svg, (S - wmW) / 2, markTop + markBox + 40, wmW, wmH)}
  </svg>`;
  saveSvg('brand/splash-icon.svg', splash);
  save(join(ASSETS, 'splash-icon.png'), await r.optimisePng(await r.render(splash, { width: S, height: S })));

  // Favicon (web) — rounded app icon, rendered natively at 48 px.
  const fav = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
    <defs><clipPath id="favClip"><rect width="${S}" height="${S}" rx="${S * 0.22}"/></clipPath></defs>
    <g clip-path="url(#favClip)">${B.iconBackground(S, { glow: true })}
    ${B.nest(B.markSvg({ box: 512 }), S * 0.08, S * 0.07, S * 0.84, S * 0.84)}</g>
  </svg>`;
  saveSvg('brand/favicon.svg', fav);
  save(join(ASSETS, 'favicon.png'), await r.optimisePng(await r.render(fav, { width: 48, height: 48 }), { palette: false }));
}

/* ------------------------------------------------------------------ */
/* Logos                                                                */
/* ------------------------------------------------------------------ */
if (groups.has('logos')) {
  console.log('logos');
  const mark = B.markSvg({ box: 512, fill: 0.96, bolt: NAVY });
  saveSvg('brand/logo-mark.svg', mark);
  saveSvg('brand/logo-mark-mono.svg', B.markMonoSvg({ box: 512, fill: 0.96, color: NAVY }));
  await renderScaled(mark, 'logo-mark', 128, 128);

  const H = 48;
  const light = B.wordmarkSvg({ text: NAVY, accent: B.palette.volt[600], pad: 2 });
  const dark = B.wordmarkSvg({ text: '#FFFFFF', accent: B.palette.volt[500], pad: 2 });
  saveSvg('brand/wordmark-light-bg.svg', light.svg);
  saveSvg('brand/wordmark-dark-bg.svg', dark.svg);
  await renderScaled(light.svg, 'logo-wordmark-light', Math.round((H * light.width) / light.height), H);
  await renderScaled(dark.svg, 'logo-wordmark-dark', Math.round((H * dark.width) / dark.height), H);

  const LH = 56;
  const lockL = B.lockupSvg({ text: NAVY, accent: B.palette.volt[600] });
  const lockD = B.lockupSvg({ text: '#FFFFFF', accent: B.palette.volt[500] });
  saveSvg('brand/lockup-light-bg.svg', lockL.svg);
  saveSvg('brand/lockup-dark-bg.svg', lockD.svg);
  await renderScaled(lockL.svg, 'logo-lockup-light', Math.round((LH * lockL.width) / lockL.height), LH);
  await renderScaled(lockD.svg, 'logo-lockup-dark', Math.round((LH * lockD.width) / lockD.height), LH);
}

/* ------------------------------------------------------------------ */
/* Map markers                                                          */
/* ------------------------------------------------------------------ */
if (groups.has('markers')) {
  console.log('markers');
  // White silhouette with the bolt knocked out → tintable (iconColor / SDF).
  const station = B.markMonoSvg({ box: 512, fill: 0.94, color: '#FFFFFF' });
  saveSvg('markers/marker-station.svg', station);
  await renderScaled(station, 'marker-station', 96, 96, { colors: 64 });

  // Ready-made full-colour variant (white keyline so it reads on any map style).
  const gm = B.markGeometry(512, { fill: 0.9 });
  const filled = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="mf" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${B.palette.volt[400]}"/><stop offset="1" stop-color="${B.palette.volt[600]}"/></linearGradient>
      <filter id="ms" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#0A1628" flood-opacity="0.35"/></filter>
    </defs>
    <path d="${B.pinPath(gm)}" fill="url(#mf)" stroke="#FFFFFF" stroke-width="22" stroke-linejoin="round" filter="url(#ms)" transform="translate(0 -6) scale(1) "/>
    <path d="${B.boltPath({ cx: gm.cx, cy: gm.cy - 6, r: gm.r, scale: 0.98 })}" fill="#FFFFFF"/>
  </svg>`;
  saveSvg('markers/marker-station-filled.svg', filled);
  await renderScaled(filled, 'marker-station-filled', 96, 96);

  const cluster = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <circle cx="48" cy="48" r="46" fill="#FFFFFF" opacity="0.32"/>
    <circle cx="48" cy="48" r="36" fill="#FFFFFF"/>
  </svg>`;
  saveSvg('markers/marker-cluster.svg', cluster);
  await renderScaled(cluster, 'marker-cluster', 96, 96, { colors: 32 });
}

/* ------------------------------------------------------------------ */
/* Illustrations                                                        */
/* ------------------------------------------------------------------ */
if (groups.has('illustrations')) {
  console.log('illustrations');
  // Optional name filter: node render-assets.mjs illustrations onboarding-1 onboarding-2
  const onlyIllustrations = args.filter((a) => a in ILLUSTRATIONS);
  for (const [name, it] of Object.entries(ILLUSTRATIONS)) {
    if (onlyIllustrations.length && !onlyIllustrations.includes(name)) continue;
    const svg = it.build();
    saveSvg(`illustrations/${name}.svg`, svg);
    const png = await r.render(svg, { width: it.width, height: it.height });
    save(join(IMAGES, `${name}.png`), await r.optimisePng(png, { colors: 256 }));
  }
}

/* ------------------------------------------------------------------ */
/* Station placeholder scenes (JPEG 1200×800). Pass names to limit:    */
/*   node render-assets.mjs scenes station-03 station-07                */
/* ------------------------------------------------------------------ */
if (groups.has('scenes')) {
  console.log('scenes');
  const { SCENES, buildScene, W, H } = await import('./lib/scenes.mjs');
  const only = args.filter((a) => a.startsWith('station-'));
  // Slots listed in design/photos.json are real CC photos — never overwrite them
  // unless explicitly asked with --force.
  const photosFile = join(ROOT, 'design', 'photos.json');
  const realPhotos = existsSync(photosFile) ? Object.keys(JSON.parse(readFileSync(photosFile, 'utf8'))) : [];
  const force = args.includes('--force');
  const names = (only.length ? only : Object.keys(SCENES)).filter((n) => force || !realPhotos.includes(n));
  if (!names.length) console.log('  (all slots use real photos — nothing to render; pass --force to override)');
  for (const name of names) {
    const svg = buildScene(name);
    saveSvg(`scenes/${name}.svg`, svg);
    let q = 80;
    let jpg = await r.render(svg, { width: W, height: H, transparent: false, format: 'jpeg', quality: q });
    while (jpg.length > 180 * 1024 && q > 50) {
      q -= 6;
      jpg = await r.render(svg, { width: W, height: H, transparent: false, format: 'jpeg', quality: q });
    }
    const out = join(IMAGES, 'stations', `${name}.jpg`);
    save(out, jpg);
  }
}

await r.close();
if (!existsSync(IMAGES)) mkdirSync(IMAGES, { recursive: true });
