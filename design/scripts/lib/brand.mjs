/**
 * eChargeX brand primitives: palette, logo geometry and logo/icon SVG builders.
 * Every brand raster in apps/mobile/assets is derived from these functions.
 */
import { WORDMARK } from './wordmark-glyphs.mjs';
import { uid } from './svg.mjs';

export const palette = {
  navy: { 950: '#060E1B', 900: '#0A1628', 800: '#10213A', 700: '#18304F', 600: '#22406A', 500: '#2F5487' },
  volt: { 300: '#6EF2BF', 400: '#2EE59D', 500: '#00C27A', 600: '#00A366', 700: '#00854F', 50: '#E6FAF2' },
  blue: { 300: '#8DB4FF', 400: '#4D8DFF', 500: '#1E6BFF', 600: '#1553D6', 700: '#0F3FA8', 50: '#EAF1FF' },
  amber: { 400: '#F8BB4F', 500: '#F5A524', 600: '#D98A0B', 50: '#FEF5E6' },
  red: { 400: '#EE6E72', 500: '#E5484D', 600: '#C8353A', 50: '#FDECEC' },
  slate: {
    50: '#F6F8FB',
    100: '#EEF2F7',
    200: '#DDE4EE',
    300: '#C3CDDB',
    400: '#94A3B8',
    500: '#64748B',
    600: '#475569',
    700: '#334155',
    800: '#1E293B',
  },
  white: '#FFFFFF',
};

const f = (n) => +n.toFixed(2);


/** Rounds every corner of a polygon with quadratic fillets. */
export function roundedPolygon(points, radius) {
  const n = points.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const cur = points[i];
    const next = points[(i + 1) % n];
    const v1 = [prev[0] - cur[0], prev[1] - cur[1]];
    const v2 = [next[0] - cur[0], next[1] - cur[1]];
    const l1 = Math.hypot(...v1);
    const l2 = Math.hypot(...v2);
    const r = Math.min(radius, l1 / 2.2, l2 / 2.2);
    const a = [cur[0] + (v1[0] / l1) * r, cur[1] + (v1[1] / l1) * r];
    const b = [cur[0] + (v2[0] / l2) * r, cur[1] + (v2[1] / l2) * r];
    d += `${i === 0 ? 'M' : 'L'}${f(a[0])} ${f(a[1])}Q${f(cur[0])} ${f(cur[1])} ${f(b[0])} ${f(b[1])}`;
  }
  return d + 'Z';
}

/**
 * Map-pin outline: circle head (cx, cy, r) with straight tangents converging on a
 * softly rounded tip `tipK` units from the tip.
 */
export function pinPath({ cx, cy, r, tipY, tipK = 0 }) {
  const dist = tipY - cy;
  const beta = Math.acos(r / dist);
  const L = [cx - r * Math.sin(beta), cy + r * Math.cos(beta)];
  const R = [cx + r * Math.sin(beta), cy + r * Math.cos(beta)];
  const P = [cx, tipY];
  const toward = (T, k) => {
    const dx = T[0] - P[0];
    const dy = T[1] - P[1];
    const l = Math.hypot(dx, dy);
    return [P[0] + (dx / l) * k, P[1] + (dy / l) * k];
  };
  if (!tipK) {
    return `M${f(L[0])} ${f(L[1])}A${f(r)} ${f(r)} 0 1 1 ${f(R[0])} ${f(R[1])}L${f(P[0])} ${f(P[1])}Z`;
  }
  const a = toward(R, tipK);
  const b = toward(L, tipK);
  return (
    `M${f(L[0])} ${f(L[1])}A${f(r)} ${f(r)} 0 1 1 ${f(R[0])} ${f(R[1])}` +
    `L${f(a[0])} ${f(a[1])}Q${f(P[0])} ${f(P[1])} ${f(b[0])} ${f(b[1])}Z`
  );
}

/** Lightning-bolt polygon in a unit space where the pin head radius = 100. */
export const BOLT_UNIT = [
  [28, -82],
  [-52, 16],
  [2, 16],
  [-24, 84],
  [54, -16],
  [0, -16],
];

export function boltPath({ cx, cy, r, scale = 1, round = 0.07 }) {
  const k = (r / 100) * scale;
  const pts = BOLT_UNIT.map(([x, y]) => [cx + x * k, cy + y * k]);
  return roundedPolygon(pts, r * round);
}

/**
 * Canonical mark geometry inside a 512×512 box. The pin is optically centred
 * (its visual centre sits slightly above the geometric centre).
 */
export function markGeometry(box = 512, { fill = 0.86 } = {}) {
  // Pin proportions: head radius r, tip at 1.62r below head centre.
  const r = 1;
  const tipDist = 1.62;
  const height = r + tipDist; // top of circle → tip
  const width = 2 * r;
  const s = (box * fill) / Math.max(height, width);
  const R = r * s;
  const top = (box - height * s) / 2;
  const cx = box / 2;
  const cy = top + R;
  return { cx, cy, r: R, tipY: cy + tipDist * s, tipK: R * 0.16, box };
}

const pinD = (g) => pinPath(g);
const boltD = (g) => boltPath({ cx: g.cx, cy: g.cy, r: g.r, scale: 0.98 });

function gradDefs(id) {
  return `
    <linearGradient id="${id}" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="${palette.volt[400]}"/>
      <stop offset="0.55" stop-color="${palette.volt[500]}"/>
      <stop offset="1" stop-color="${palette.volt[600]}"/>
    </linearGradient>`;
}

/**
 * Full-colour logo mark: volt-green pin, bolt knocked out (transparent) or filled.
 * @param {{box?:number, fill?:number, bolt?:'cutout'|string, shadow?:boolean}} o
 */
export function markSvg({ box = 512, fill = 0.86, bolt = palette.navy[900], shadow = false, flat = false } = {}) {
  const g = markGeometry(box, { fill });
  const pin = pinD(g);
  const b = boltD(g);
  const id = uid('mk');
  const fillRef = flat ? palette.volt[500] : `url(#${id}g)`;
  const shadowEl = shadow
    ? `<ellipse cx="${f(g.cx)}" cy="${f(g.tipY - g.r * 0.02)}" rx="${f(g.r * 0.42)}" ry="${f(g.r * 0.09)}" fill="#000" opacity="0.28" filter="url(#${id}s)"/>`
    : '';
  const body =
    bolt === 'cutout'
      ? `<mask id="${id}m"><rect width="${box}" height="${box}" fill="#fff"/><path d="${b}" fill="#000"/></mask>
         <path d="${pin}" fill="${fillRef}" mask="url(#${id}m)"/>`
      : `<path d="${pin}" fill="${fillRef}"/>
         <path d="${pin}" fill="url(#${id}h)"/>
         <path d="${b}" fill="${bolt}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">
  <defs>${gradDefs(`${id}g`)}
    <radialGradient id="${id}h" cx="0.35" cy="0.22" r="0.6">
      <stop offset="0" stop-color="#fff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
     <filter id="${id}s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f(box / 90)}"/></filter>
  </defs>
  ${shadowEl}
  ${body}
</svg>`;
}

/** Single-colour silhouette (bolt cut out). */
export function markMonoSvg({ box = 512, fill = 0.86, color = '#FFFFFF' } = {}) {
  const g = markGeometry(box, { fill });
  const id = uid('mm');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">
  <defs><mask id="${id}"><rect width="${box}" height="${box}" fill="#fff"/><path d="${boltD(g)}" fill="#000"/></mask></defs>
  <path d="${pinD(g)}" fill="${color}" mask="url(#${id})"/>
</svg>`;
}

/** Navy app-icon background (full bleed) with a subtle electric glow. */
export function iconBackground(box = 1024, { glow = true } = {}) {
  return `
    <defs>
      <linearGradient id="bgGrad" x1="0" y1="0" x2="0.6" y2="1">
        <stop offset="0" stop-color="#12284A"/>
        <stop offset="0.55" stop-color="${palette.navy[900]}"/>
        <stop offset="1" stop-color="${palette.navy[950]}"/>
      </linearGradient>
      <radialGradient id="bgGlow" cx="0.5" cy="0.44" r="0.46">
        <stop offset="0" stop-color="${palette.volt[500]}" stop-opacity="0.30"/>
        <stop offset="0.55" stop-color="${palette.blue[500]}" stop-opacity="0.10"/>
        <stop offset="1" stop-color="${palette.blue[500]}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${box}" height="${box}" fill="url(#bgGrad)"/>
    ${glow ? `<rect width="${box}" height="${box}" fill="url(#bgGlow)"/>` : ''}`;
}

/** Embeds an inner SVG (string with its own viewBox) at x,y with size w,h. */
export function nest(svg, x, y, w, h) {
  return svg.replace(/<svg\b([^>]*)>/, (_m, attrs) => {
    const cleaned = attrs.replace(/\s(width|height|x|y)="[^"]*"/g, '');
    return `<svg${cleaned} x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}">`;
  });
}

/** "Location ping" ripples drawn under the pin tip (icon & splash decoration). */
export function ripples({ cx, cy, rx, color = palette.volt[400], opacity = 0.55, rings = 2 }) {
  let out = '';
  for (let i = 0; i < rings; i++) {
    const k = 1 + i * 0.75;
    out += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx * k)}" ry="${f(rx * k * 0.3)}" fill="none" stroke="${color}" stroke-width="${f(rx * 0.085)}" opacity="${f(opacity / (1 + i * 1.6))}"/>`;
  }
  return out;
}

/** iOS / store icon: full-bleed navy with the colour mark. */
export function appIconSvg(box = 1024, { ping = true } = {}) {
  const markBox = box * 0.74;
  const off = (box - markBox) / 2;
  const dy = -box * 0.012;
  const g = markGeometry(512);
  const k = markBox / 512;
  const tipX = off + g.cx * k;
  const tipY = off + dy + g.tipY * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">
  ${iconBackground(box)}
  ${ping ? ripples({ cx: tipX, cy: tipY - box * 0.004, rx: box * 0.085 }) : ''}
  ${nest(markSvg({ box: 512, shadow: !ping }), off, off + dy, markBox, markBox)}
</svg>`;
}

/**
 * Wordmark "eChargeX" as outlined paths.
 * @param {{text?:string, accent?:string, height?:number}} o  height = output cap-height-based box height
 */
export function wordmarkSvg({ text = palette.navy[900], accent = palette.volt[500], pad = 0 } = {}) {
  const { bbox, glyphs } = WORDMARK;
  const w = bbox.x2 - bbox.x1 + pad * 2;
  const h = bbox.y2 - bbox.y1 + pad * 2;
  const paths = glyphs
    .map((g, i) => `<path d="${g.d}" fill="${i === glyphs.length - 1 ? accent : text}"/>`)
    .join('');
  return {
    width: w,
    height: h,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(bbox.x1 - pad)} ${f(bbox.y1 - pad)} ${f(w)} ${f(h)}">${paths}</svg>`,
  };
}

/** Horizontal lockup: mark + wordmark. */
export function lockupSvg({ text = palette.navy[900], accent = palette.volt[500], bolt = palette.navy[900] } = {}) {
  const { bbox, glyphs } = WORDMARK;
  const cap = WORDMARK.capHeight; // ≈72.75
  const markH = cap * 1.55;
  const markW = markH; // square box, pin fills 0.86 of the height
  const gap = cap * 0.28;
  const textX0 = markW + gap - bbox.x1;
  const baseline = (markH + cap) / 2 + 1;
  const width = markW + gap + (bbox.x2 - bbox.x1);
  const height = Math.max(markH, baseline + bbox.y2);
  const paths = glyphs
    .map(
      (g, i) =>
        `<path transform="translate(${f(textX0)} ${f(baseline)})" d="${g.d}" fill="${i === glyphs.length - 1 ? accent : text}"/>`,
    )
    .join('');
  return {
    width,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(width)} ${f(height)}">
    ${nest(markSvg({ box: 512, fill: 0.98, bolt }), 0, 0, markW, markH)}
    ${paths}
  </svg>`,
  };
}
