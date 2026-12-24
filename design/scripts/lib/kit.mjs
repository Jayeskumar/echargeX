/**
 * Illustration kit: reusable, brand-styled building blocks (pins, cards, devices,
 * connectors, chargers). Flat-geometric style, rounded corners, subtle 2-stop
 * gradients, soft shadows — designed to read on both light and dark backgrounds.
 */
import { palette as P, pinPath, boltPath } from './brand.mjs';
import { f, uid, linear, radial, blobPath, rng, textBar } from './svg.mjs';

export const VENDOR_COLORS = {
  volt: P.volt[500],
  blue: P.blue[500],
  amber: P.amber[500],
  violet: '#7C5CFF',
  teal: '#14B8A6',
  pink: '#E5489A',
  red: P.red[500],
};

/** Shared <defs> every illustration gets (ids are fixed per document). */
export function kitDefs() {
  return `
    <filter id="shSm" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#0A1628" flood-opacity="0.16"/></filter>
    <filter id="shMd" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0A1628" flood-opacity="0.20"/></filter>
    <filter id="shLg" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="26" stdDeviation="26" flood-color="#0A1628" flood-opacity="0.24"/></filter>
    <filter id="blur8" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
    <filter id="blur24" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="24"/></filter>
    ${linear('gVolt', [[0, P.volt[400]], [1, P.volt[600]]], { x1: 0, y1: 0, x2: 1, y2: 1 })}
    ${linear('gBlue', [[0, P.blue[400]], [1, P.blue[600]]], { x1: 0, y1: 0, x2: 1, y2: 1 })}
    ${linear('gAmber', [[0, P.amber[400]], [1, P.amber[600]]], { x1: 0, y1: 0, x2: 1, y2: 1 })}
    ${linear('gNavy', [[0, P.navy[700]], [1, P.navy[900]]], { x1: 0, y1: 0, x2: 0.4, y2: 1 })}
    ${linear('gCard', [[0, '#FFFFFF'], [1, '#F3F6FA']], { x1: 0, y1: 0, x2: 0, y2: 1 })}
    ${linear('gBackdrop', [[0, P.volt[500], 0.16], [1, P.blue[500], 0.12]], { x1: 0, y1: 0, x2: 1, y2: 1 })}
    ${linear('gBackdrop2', [[0, P.blue[500], 0.1], [1, P.volt[500], 0.06]], { x1: 1, y1: 0, x2: 0, y2: 1 })}
    ${linear('gTrack', [[0, P.blue[500]], [1, P.volt[500]]], { x1: 0, y1: 0, x2: 1, y2: 0 })}
    ${radial('gGlowVolt', [[0, P.volt[400], 0.55], [1, P.volt[400], 0]])}
  `;
}

/** Soft blob backdrop + a few floating particles. */
export function backdrop({ cx, cy, rx, ry, seed = 3, particles = 14, w, h, secondary = true }) {
  let out = `<path d="${blobPath(cx, cy, rx, ry, seed, 0.1, 8)}" fill="url(#gBackdrop)"/>`;
  if (secondary) {
    out += `<path d="${blobPath(cx + rx * 0.35, cy - ry * 0.25, rx * 0.55, ry * 0.5, seed + 7, 0.14, 7)}" fill="url(#gBackdrop2)"/>`;
  }
  const rand = rng(seed * 31 + 7);
  for (let i = 0; i < particles; i++) {
    const a = rand() * Math.PI * 2;
    const k = 0.75 + rand() * 0.45;
    const x = cx + Math.cos(a) * rx * k;
    const y = cy + Math.sin(a) * ry * k;
    if (x < 20 || y < 20 || x > w - 20 || y > h - 20) continue;
    const col = [P.volt[500], P.blue[500], P.amber[500]][i % 3];
    const kind = i % 4;
    if (kind === 0) out += plus(x, y, 9 + rand() * 6, col, 0.55);
    else if (kind === 1) out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(4 + rand() * 4)}" fill="${col}" opacity="0.45"/>`;
    else if (kind === 2) out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(6 + rand() * 4)}" fill="none" stroke="${col}" stroke-width="3" opacity="0.45"/>`;
    else out += spark(x, y, 10 + rand() * 6, col, 0.5);
  }
  return out;
}

export const plus = (x, y, s, color, opacity = 1) =>
  `<g opacity="${opacity}" stroke="${color}" stroke-width="${f(s * 0.32)}" stroke-linecap="round"><line x1="${f(x - s / 2)}" y1="${f(y)}" x2="${f(x + s / 2)}" y2="${f(y)}"/><line x1="${f(x)}" y1="${f(y - s / 2)}" x2="${f(x)}" y2="${f(y + s / 2)}"/></g>`;

/** Four-point sparkle. */
export const spark = (x, y, s, color, opacity = 1) => {
  const k = s * 0.22;
  return `<path opacity="${opacity}" fill="${color}" d="M${f(x)} ${f(y - s)}Q${f(x + k)} ${f(y - k)} ${f(x + s)} ${f(y)}Q${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + s)}Q${f(x - k)} ${f(y + k)} ${f(x - s)} ${f(y)}Q${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - s)}Z"/>`;
};

/** Small lightning bolt glyph centred at (cx, cy) with height h. */
export function bolt(cx, cy, h, color = '#fff', extra = '') {
  const r = h / 1.66 / 0.98; // BOLT_UNIT spans ≈166 units for r=100
  return `<path d="${boltPath({ cx: cx + h * 0.0, cy, r, scale: 1, round: 0.08 })}" fill="${color}" ${extra}/>`;
}

/**
 * Map pin with its tip at (x, tipY) and total height h.
 * glyph: 'bolt' | 'dot' | 'none'
 */
export function pin(x, tipY, h, color, { glyph = 'bolt', glyphColor = '#fff', shadow = true, ring = false } = {}) {
  const r = h / 2.62;
  const cy = tipY - 1.62 * r;
  const d = pinPath({ cx: x, cy, r, tipY, tipK: r * 0.16 });
  let out = '';
  if (shadow) out += `<ellipse cx="${f(x)}" cy="${f(tipY)}" rx="${f(r * 0.55)}" ry="${f(r * 0.16)}" fill="#0A1628" opacity="0.22" filter="url(#blur8)"/>`;
  if (ring) {
    out += `<ellipse cx="${f(x)}" cy="${f(tipY)}" rx="${f(r * 1.1)}" ry="${f(r * 0.34)}" fill="none" stroke="${color}" stroke-width="${f(r * 0.09)}" opacity="0.55"/>`;
    out += `<ellipse cx="${f(x)}" cy="${f(tipY)}" rx="${f(r * 1.9)}" ry="${f(r * 0.58)}" fill="none" stroke="${color}" stroke-width="${f(r * 0.07)}" opacity="0.25"/>`;
  }
  out += `<path d="${d}" fill="${color}"/>`;
  if (glyph === 'bolt') out += `<path d="${boltPath({ cx: x, cy, r, scale: 0.98 })}" fill="${glyphColor}"/>`;
  else if (glyph === 'dot') out += `<circle cx="${f(x)}" cy="${f(cy)}" r="${f(r * 0.42)}" fill="${glyphColor}"/>`;
  return out;
}

/** White rounded card with soft shadow. */
export function card(x, y, w, h, { rx = 20, fill = 'url(#gCard)', shadow = 'shMd', stroke = P.slate[200] } = {}) {
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}" fill="${fill}" filter="url(#${shadow})"/>
    ${stroke ? `<rect x="${f(x + 0.75)}" y="${f(y + 0.75)}" width="${f(w - 1.5)}" height="${f(h - 1.5)}" rx="${f(rx - 0.75)}" fill="none" stroke="${stroke}" stroke-width="1.5" opacity="0.7"/>` : ''}`;
}

/** Rounded-square icon tile with a white bolt. */
export function tile(x, y, s, gradOrColor, { glyph = 'bolt', rx } = {}) {
  const r = rx ?? s * 0.28;
  let inner = '';
  if (glyph === 'bolt') inner = bolt(x + s / 2, y + s / 2, s * 0.56, '#fff');
  else if (glyph === 'plug') inner = plugGlyph(x + s / 2, y + s / 2, s * 0.56, '#fff');
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(s)}" height="${f(s)}" rx="${f(r)}" fill="${gradOrColor}"/>${inner}`;
}

/** Simple two-prong plug glyph. */
export function plugGlyph(cx, cy, h, color) {
  const w = h * 0.62;
  return `<g fill="${color}">
    <rect x="${f(cx - w * 0.36)}" y="${f(cy - h * 0.5)}" width="${f(w * 0.16)}" height="${f(h * 0.3)}" rx="${f(w * 0.08)}"/>
    <rect x="${f(cx + w * 0.2)}" y="${f(cy - h * 0.5)}" width="${f(w * 0.16)}" height="${f(h * 0.3)}" rx="${f(w * 0.08)}"/>
    <path d="M${f(cx - w / 2)} ${f(cy - h * 0.22)}H${f(cx + w / 2)}V${f(cy + h * 0.02)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(cx + w * 0.12)} ${f(cy + h * 0.27)}V${f(cy + h * 0.5)}H${f(cx - w * 0.12)}V${f(cy + h * 0.27)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(cx - w / 2)} ${f(cy + h * 0.02)}Z"/>
  </g>`;
}

/** Text placeholder lines (language-neutral). */
export function lines(x, y, widths, { h = 12, gap = 12, colors = [P.navy[800], P.slate[300]] } = {}) {
  return widths
    .map((w, i) => textBar(x, y + i * (h + gap), w, i === 0 ? h : h * 0.85, colors[Math.min(i, colors.length - 1)], i === 0 ? 0.9 : 1))
    .join('');
}

/** Status pill: coloured dot + bar on tinted background. */
export function statusPill(x, y, w, h, color, tint) {
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(h / 2)}" fill="${tint}"/>
    <circle cx="${f(x + h / 2 + 2)}" cy="${f(y + h / 2)}" r="${f(h * 0.2)}" fill="${color}"/>
    ${textBar(x + h + 2, y + h * 0.36, w - h - 12, h * 0.28, color, 0.75)}`;
}

/** Phone device with a clipped screen. `screen(w,h)` returns the screen body. */
export function phone(x, y, w, h, screen, { frame = 'url(#gNavy)', id = uid('ph') } = {}) {
  const bez = w * 0.04;
  const sw = w - bez * 2;
  const sh = h - bez * 2;
  const rx = w * 0.16;
  return `
    <rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}" fill="${frame}" filter="url(#shLg)"/>
    <rect x="${f(x + 1.5)}" y="${f(y + 1.5)}" width="${f(w - 3)}" height="${f(h - 3)}" rx="${f(rx - 1.5)}" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="3"/>
    <clipPath id="${id}"><rect x="${f(x + bez)}" y="${f(y + bez)}" width="${f(sw)}" height="${f(sh)}" rx="${f(rx - bez)}"/></clipPath>
    <g clip-path="url(#${id})"><g transform="translate(${f(x + bez)} ${f(y + bez)})">${screen(sw, sh)}</g></g>
    <rect x="${f(x + w / 2 - w * 0.13)}" y="${f(y + bez + 10)}" width="${f(w * 0.26)}" height="${f(w * 0.07)}" rx="${f(w * 0.035)}" fill="${P.navy[950]}"/>`;
}

/** Stylised city map used inside device screens. */
export function mapTile(w, h, { seed = 4, dark = false } = {}) {
  const bg = dark ? '#132640' : '#E9F1EC';
  const park = dark ? '#173A35' : '#C2E8CF';
  const water = dark ? '#16355E' : '#C4DCFB';
  const road = dark ? '#24406A' : '#FFFFFF';
  const roadEdge = dark ? '#0E1D33' : '#D9E2EC';
  const minor = dark ? '#1D3557' : '#FFFFFF';
  const rand = rng(seed);
  let parks = '';
  for (let i = 0; i < 4; i++) {
    const px = w * (0.1 + rand() * 0.8);
    const py = h * (0.1 + rand() * 0.8);
    parks += `<path d="${blobPath(px, py, w * (0.1 + rand() * 0.08), h * (0.05 + rand() * 0.04), seed + i, 0.2, 6)}" fill="${park}"/>`;
  }
  const majors = [
    `M${-20} ${f(h * 0.36)}C${f(w * 0.3)} ${f(h * 0.31)} ${f(w * 0.55)} ${f(h * 0.45)} ${f(w + 20)} ${f(h * 0.38)}`,
    `M${f(w * 0.3)} -20C${f(w * 0.36)} ${f(h * 0.3)} ${f(w * 0.22)} ${f(h * 0.6)} ${f(w * 0.46)} ${f(h + 20)}`,
    `M${f(w * 0.74)} -20C${f(w * 0.7)} ${f(h * 0.35)} ${f(w * 0.84)} ${f(h * 0.7)} ${f(w * 0.78)} ${f(h + 20)}`,
  ];
  const minors = [];
  for (let i = 0; i < 7; i++) {
    const yy = h * (0.08 + i * 0.14) + rand() * 10;
    minors.push(`M-10 ${f(yy)}L${f(w + 10)} ${f(yy + (rand() - 0.5) * 50)}`);
  }
  for (let i = 0; i < 5; i++) {
    const xx = w * (0.08 + i * 0.22) + rand() * 10;
    minors.push(`M${f(xx)} -10L${f(xx + (rand() - 0.5) * 60)} ${f(h + 10)}`);
  }
  return `
    <rect width="${f(w)}" height="${f(h)}" fill="${bg}"/>
    ${parks}
    <path d="M-30 ${f(h * 0.6)}C${f(w * 0.3)} ${f(h * 0.52)} ${f(w * 0.62)} ${f(h * 0.8)} ${f(w + 30)} ${f(h * 0.66)}" fill="none" stroke="${water}" stroke-width="${f(w * 0.13)}" stroke-linecap="round"/>
    <g fill="none" stroke="${minor}" stroke-width="${f(w * 0.022)}" stroke-linecap="round" opacity="0.95">${minors.map((d) => `<path d="${d}"/>`).join('')}</g>
    <g fill="none" stroke="${roadEdge}" stroke-width="${f(w * 0.07)}" stroke-linecap="round">${majors.map((d) => `<path d="${d}"/>`).join('')}</g>
    <g fill="none" stroke="${road}" stroke-width="${f(w * 0.055)}" stroke-linecap="round">${majors.map((d) => `<path d="${d}"/>`).join('')}</g>`;
}

/* ------------------------------------------------------------------ */
/* EV connectors (front faces)                                         */
/* ------------------------------------------------------------------ */

const pinHole = (x, y, r, hole, rim) =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${rim}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.62)}" fill="${hole}"/>`;

/**
 * Connector socket face centred at (cx, cy), radius r.
 * type: 'type2' | 'ccs2' | 'chademo' | 'type1' | 'gbt'
 */
export function connectorFace(type, cx, cy, r, { body = P.navy[800], face = P.navy[700], hole = P.navy[950], rim = '#3A5277' } = {}) {
  if (type === 'type2') {
    const fr = r;
    // circle with flat top: chord at y = cy - 0.62r
    const yTop = cy - fr * 0.64;
    const dx = Math.sqrt(fr * fr - (fr * 0.64) ** 2);
    const shape = `M${f(cx - dx)} ${f(yTop)}H${f(cx + dx)}A${f(fr)} ${f(fr)} 0 1 1 ${f(cx - dx)} ${f(yTop)}Z`;
    return `<path d="${shape}" fill="${face}"/>
      ${pinHole(cx - fr * 0.3, cy - fr * 0.36, fr * 0.13, hole, rim)}${pinHole(cx + fr * 0.3, cy - fr * 0.36, fr * 0.13, hole, rim)}
      ${pinHole(cx - fr * 0.52, cy + fr * 0.02, fr * 0.17, hole, rim)}${pinHole(cx, cy + fr * 0.02, fr * 0.17, hole, rim)}${pinHole(cx + fr * 0.52, cy + fr * 0.02, fr * 0.17, hole, rim)}
      ${pinHole(cx - fr * 0.3, cy + fr * 0.45, fr * 0.17, hole, rim)}${pinHole(cx + fr * 0.3, cy + fr * 0.45, fr * 0.17, hole, rim)}`;
  }
  if (type === 'ccs2') {
    const top = connectorFace('type2', cx, cy - r * 0.34, r * 0.64, { body, face, hole, rim })
      .replace(/(<path d="[^"]+" fill=")[^"]+"/, `$1${face}"`);
    const by = cy + r * 0.58;
    const bw = r * 1.16;
    const bh = r * 0.5;
    return `${top}
      <rect x="${f(cx - bw / 2)}" y="${f(by - bh / 2)}" width="${f(bw)}" height="${f(bh)}" rx="${f(bh / 2)}" fill="${face}"/>
      ${pinHole(cx - bw * 0.25, by, bh * 0.34, hole, rim)}${pinHole(cx + bw * 0.25, by, bh * 0.34, hole, rim)}`;
  }
  if (type === 'chademo') {
    return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${face}"/>
      <rect x="${f(cx - r * 0.12)}" y="${f(cy - r * 1.02)}" width="${f(r * 0.24)}" height="${f(r * 0.22)}" rx="${f(r * 0.06)}" fill="${hole}"/>
      ${pinHole(cx - r * 0.42, cy + r * 0.08, r * 0.28, hole, rim)}${pinHole(cx + r * 0.42, cy + r * 0.08, r * 0.28, hole, rim)}
      ${pinHole(cx - r * 0.3, cy - r * 0.52, r * 0.1, hole, rim)}${pinHole(cx, cy - r * 0.6, r * 0.1, hole, rim)}${pinHole(cx + r * 0.3, cy - r * 0.52, r * 0.1, hole, rim)}
      ${pinHole(cx - r * 0.2, cy + r * 0.6, r * 0.1, hole, rim)}${pinHole(cx + r * 0.2, cy + r * 0.6, r * 0.1, hole, rim)}`;
  }
  if (type === 'type1') {
    // J1772: round with a latch bump at top
    return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${face}"/>
      <rect x="${f(cx - r * 0.22)}" y="${f(cy - r * 1.1)}" width="${f(r * 0.44)}" height="${f(r * 0.3)}" rx="${f(r * 0.1)}" fill="${face}"/>
      ${pinHole(cx - r * 0.42, cy - r * 0.12, r * 0.22, hole, rim)}${pinHole(cx + r * 0.42, cy - r * 0.12, r * 0.22, hole, rim)}
      ${pinHole(cx, cy + r * 0.48, r * 0.24, hole, rim)}
      ${pinHole(cx - r * 0.36, cy + r * 0.4, r * 0.1, hole, rim)}${pinHole(cx + r * 0.36, cy + r * 0.4, r * 0.1, hole, rim)}`;
  }
  // gbt
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${face}"/>
    ${pinHole(cx - r * 0.45, cy - r * 0.05, r * 0.24, hole, rim)}${pinHole(cx + r * 0.45, cy - r * 0.05, r * 0.24, hole, rim)}
    ${pinHole(cx, cy - r * 0.5, r * 0.13, hole, rim)}${pinHole(cx - r * 0.3, cy + r * 0.55, r * 0.13, hole, rim)}${pinHole(cx + r * 0.3, cy + r * 0.55, r * 0.13, hole, rim)}
    ${pinHole(cx, cy + r * 0.22, r * 0.11, hole, rim)}`;
}

/* ------------------------------------------------------------------ */
/* Charger pedestal (flat illustration style)                           */
/* ------------------------------------------------------------------ */

/**
 * Upright DC charger with screen, brand stripe and holstered cable.
 * (x = centre bottom, s = scale where 1 ≈ 300px tall)
 */
export function pedestal(x, y, s, { accent = P.volt[500], body = '#F4F7FB', side = '#D5DEEA', screen = P.navy[800], glow = true, cable = P.navy[700] } = {}) {
  const w = 130 * s;
  const h = 300 * s;
  const left = x - w / 2;
  const top = y - h;
  const id = uid('pd');
  return `
    <defs>${linear(`${id}b`, [[0, body], [1, side]], { x1: 0, y1: 0, x2: 1, y2: 0 })}
    ${linear(`${id}s`, [[0, screen], [1, P.navy[950]]])}</defs>
    <ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w * 0.75)}" ry="${f(12 * s)}" fill="#0A1628" opacity="0.16" filter="url(#blur8)"/>
    <rect x="${f(left - 8 * s)}" y="${f(y - 14 * s)}" width="${f(w + 16 * s)}" height="${f(16 * s)}" rx="${f(6 * s)}" fill="${P.slate[400]}"/>
    <rect x="${f(left)}" y="${f(top)}" width="${f(w)}" height="${f(h - 10 * s)}" rx="${f(22 * s)}" fill="url(#${id}b)" stroke="${P.slate[300]}" stroke-opacity="0.7" stroke-width="${f(2 * s)}"/>
    <rect x="${f(left)}" y="${f(top)}" width="${f(w)}" height="${f(46 * s)}" rx="${f(22 * s)}" fill="${accent}"/>
    <rect x="${f(left)}" y="${f(top + 24 * s)}" width="${f(w)}" height="${f(22 * s)}" fill="${accent}"/>
    ${bolt(x, top + 23 * s, 26 * s, '#fff')}
    <rect x="${f(left + 16 * s)}" y="${f(top + 62 * s)}" width="${f(w - 32 * s)}" height="${f(70 * s)}" rx="${f(10 * s)}" fill="url(#${id}s)"/>
    ${glow ? `<rect x="${f(left + 24 * s)}" y="${f(top + 74 * s)}" width="${f(46 * s)}" height="${f(8 * s)}" rx="${f(4 * s)}" fill="${accent}"/>
    <rect x="${f(left + 24 * s)}" y="${f(top + 90 * s)}" width="${f(66 * s)}" height="${f(6 * s)}" rx="${f(3 * s)}" fill="#fff" opacity="0.45"/>
    <rect x="${f(left + 24 * s)}" y="${f(top + 104 * s)}" width="${f(36 * s)}" height="${f(6 * s)}" rx="${f(3 * s)}" fill="#fff" opacity="0.3"/>` : ''}
    <rect x="${f(left + w - 34 * s)}" y="${f(top + 150 * s)}" width="${f(22 * s)}" height="${f(54 * s)}" rx="${f(8 * s)}" fill="${P.navy[800]}"/>
    <path d="M${f(left + w - 23 * s)} ${f(top + 200 * s)}C${f(left + w + 30 * s)} ${f(top + 270 * s)} ${f(left + w + 30 * s)} ${f(top + 140 * s)} ${f(left + w - 4 * s)} ${f(top + 120 * s)}" fill="none" stroke="${cable}" stroke-width="${f(9 * s)}" stroke-linecap="round"/>
    <rect x="${f(left + 18 * s)}" y="${f(top + 150 * s)}" width="${f(56 * s)}" height="${f(8 * s)}" rx="${f(4 * s)}" fill="${P.slate[300]}"/>
    <rect x="${f(left + 18 * s)}" y="${f(top + 166 * s)}" width="${f(40 * s)}" height="${f(8 * s)}" rx="${f(4 * s)}" fill="${P.slate[300]}"/>`;
}

/** Shield badge with a check mark. */
export function shieldCheck(cx, cy, s, { fill = 'url(#gVolt)', check = '#fff' } = {}) {
  const w = s;
  const h = s * 1.16;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const d = `M${f(cx)} ${f(y)}L${f(x + w)} ${f(y + h * 0.16)}V${f(y + h * 0.46)}C${f(x + w)} ${f(y + h * 0.74)} ${f(cx + w * 0.22)} ${f(y + h * 0.92)} ${f(cx)} ${f(y + h)}C${f(cx - w * 0.22)} ${f(y + h * 0.92)} ${f(x)} ${f(y + h * 0.74)} ${f(x)} ${f(y + h * 0.46)}V${f(y + h * 0.16)}Z`;
  return `<path d="${d}" fill="${fill}" filter="url(#shSm)"/>
    <path d="M${f(cx - w * 0.2)} ${f(cy + h * 0.0)}L${f(cx - w * 0.04)} ${f(cy + h * 0.14)}L${f(cx + w * 0.22)} ${f(cy - h * 0.14)}" fill="none" stroke="${check}" stroke-width="${f(s * 0.1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Round check badge. */
export function checkBadge(cx, cy, r, { fill = P.volt[500], ring = '#fff' } = {}) {
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r + r * 0.18)}" fill="${ring}"/>
    <circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}"/>
    <path d="M${f(cx - r * 0.42)} ${f(cy + r * 0.02)}L${f(cx - r * 0.1)} ${f(cy + r * 0.32)}L${f(cx + r * 0.44)} ${f(cy - r * 0.3)}" fill="none" stroke="#fff" stroke-width="${f(r * 0.24)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
