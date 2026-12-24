/**
 * Tiny SVG authoring helpers shared by the illustration and scene builders.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const VENDOR = join(here, '..', '..', 'vendor');

export const f = (n) => +Number(n).toFixed(2);

let counter = 0;
export const uid = (p = 'u') => `${p}${(++counter).toString(36)}`;

export const svgDoc = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;

export const rect = (x, y, w, h, rx, fill, extra = '') =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}" fill="${fill}" ${extra}/>`;
export const circle = (cx, cy, r, fill, extra = '') =>
  `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" ${extra}/>`;
export const ellipse = (cx, cy, rx, ry, fill, extra = '') =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" ${extra}/>`;
export const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const g = (body, transform = '', extra = '') =>
  `<g${transform ? ` transform="${transform}"` : ''} ${extra}>${body}</g>`;

export function linear(id, stops, { x1 = 0, y1 = 0, x2 = 0, y2 = 1 } = {}) {
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops
    .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
    .join('')}</linearGradient>`;
}
export function radial(id, stops, { cx = 0.5, cy = 0.5, r = 0.5, fx, fy } = {}) {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${fx !== undefined ? ` fx="${fx}" fy="${fy}"` : ''}>${stops
    .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
    .join('')}</radialGradient>`;
}
export const blur = (id, sd) =>
  `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`;

/** Soft drop shadow filter (works on any background; low alpha navy). */
export const dropShadow = (id, { dy = 10, sd = 14, opacity = 0.18, color = '#0A1628' } = {}) =>
  `<filter id="${id}" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="${dy}" stdDeviation="${sd}" flood-color="${color}" flood-opacity="${opacity}"/></filter>`;

/** Loads a vendored emoji SVG, optionally recolouring it via a {from: to} map. */
export function emoji(name, { set = 'fluent-emoji-flat', recolor = {} } = {}) {
  let svg = readFileSync(join(VENDOR, set, `${name}.svg`), 'utf8').replace(/<!--[\s\S]*?-->\s*/g, '').trim();
  for (const [from, to] of Object.entries(recolor)) {
    svg = svg.replace(new RegExp(from.replace('#', '#'), 'gi'), to);
  }
  // make internal ids unique
  const ids = [...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  for (const id of ids) {
    const nid = uid(`e${id}`);
    svg = svg.replaceAll(`id="${id}"`, `id="${nid}"`).replaceAll(`#${id})`, `#${nid})`).replaceAll(`"#${id}"`, `"#${nid}"`);
  }
  return svg;
}

/** Places an SVG document string at x,y with width w (height from aspect or h). */
export function place(svg, x, y, w, h = w, extra = '') {
  return svg.replace(/<svg\b([^>]*)>/, (_m, attrs) => {
    const cleaned = attrs.replace(/\s(width|height|x|y)="[^"]*"/g, '');
    return `<svg${cleaned} x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" ${extra} overflow="visible">`;
  });
}

/** Grey rounded bar used as a language-neutral "text" placeholder. */
export const textBar = (x, y, w, h, fill, opacity = 1) =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(h / 2)}" fill="${fill}" opacity="${opacity}"/>`;

/** Deterministic PRNG (mulberry32) so renders are reproducible. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Organic blob path around (cx, cy) — used as soft illustration backdrops. */
export function blobPath(cx, cy, rx, ry, seed = 1, wobble = 0.12, points = 7) {
  const rand = rng(seed);
  const pts = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const k = 1 + (rand() * 2 - 1) * wobble;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  // Catmull-Rom → cubic Bézier, closed
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < points; i++) {
    const p0 = pts[(i - 1 + points) % points];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % points];
    const p3 = pts[(i + 2) % points];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}
