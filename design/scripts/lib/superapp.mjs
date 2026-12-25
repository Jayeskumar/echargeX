/**
 * Super-app onboarding illustrations (1200×900, transparent): original flat-geometric artwork
 * built from kit.mjs primitives. No third-party brands or logos.
 *   superAppServices — one app for every EV brand & service (service grid + orbiting category tiles)
 *   superAppWallet   — pay in-app & earn rewards (wallet card, coins, reward badge, receipt)
 *   superAppPartners — for brands: list your business, pay only when you earn (storefront + earnings)
 */
import { palette as P } from './brand.mjs';
import { f, svgDoc, place, emoji, textBar, linear, uid } from './svg.mjs';
import { kitDefs, backdrop, card, lines, phone, bolt, spark, plus, checkBadge, plugGlyph, VENDOR_COLORS as V } from './kit.mjs';

/** Category accents — mirror apps/mobile theme `colors.category`. */
const CAT = {
  charging: P.volt[500],
  swap: P.blue[500],
  service: '#F97316',
  home: V.violet,
  roadside: P.red[500],
  rental: V.teal,
  insurance: '#4F5BD5',
  accessories: V.pink,
};

/* ---------- tiny white glyphs (centred at cx,cy, size s) ---------- */
const glyphs = {
  charging: (cx, cy, s) => bolt(cx, cy, s * 0.9),
  swap: (cx, cy, s) => `<g fill="none" stroke="#fff" stroke-width="${f(s * 0.11)}" stroke-linecap="round" stroke-linejoin="round">
      <rect x="${f(cx - s * 0.26)}" y="${f(cy - s * 0.36)}" width="${f(s * 0.52)}" height="${f(s * 0.72)}" rx="${f(s * 0.08)}"/>
      <path d="M${f(cx - s * 0.08)} ${f(cy - s * 0.46)}h${f(s * 0.16)}"/></g>
      <path d="M${f(cx + s * 0.04)} ${f(cy - s * 0.2)}l${f(-s * 0.14)} ${f(s * 0.22)}h${f(s * 0.12)}l${f(-s * 0.06)} ${f(s * 0.2)}l${f(s * 0.16)} ${f(-s * 0.24)}h${f(-s * 0.12)}z" fill="#fff"/>`,
  service: (cx, cy, s) => `<g transform="rotate(-45 ${f(cx)} ${f(cy)})" fill="#fff">
      <rect x="${f(cx - s * 0.07)}" y="${f(cy - s * 0.18)}" width="${f(s * 0.14)}" height="${f(s * 0.58)}" rx="${f(s * 0.07)}"/>
      <path d="M${f(cx - s * 0.2)} ${f(cy - s * 0.42)}a${f(s * 0.2)} ${f(s * 0.2)} 0 1 0 ${f(s * 0.4)} 0h${f(-s * 0.12)}v${f(s * 0.1)}h${f(-s * 0.16)}v${f(-s * 0.1)}z"/></g>`,
  home: (cx, cy, s) => `<path d="M${f(cx)} ${f(cy - s * 0.4)}L${f(cx + s * 0.4)} ${f(cy - s * 0.04)}V${f(cy + s * 0.38)}H${f(cx - s * 0.4)}V${f(cy - s * 0.04)}Z" fill="#fff" stroke="#fff" stroke-width="${f(s * 0.06)}" stroke-linejoin="round"/>${bolt(cx, cy + s * 0.08, s * 0.42, CAT.home)}`,
  roadside: (cx, cy, s) => `<g fill="#fff">
      <rect x="${f(cx - s * 0.42)}" y="${f(cy - s * 0.16)}" width="${f(s * 0.5)}" height="${f(s * 0.32)}" rx="${f(s * 0.05)}"/>
      <path d="M${f(cx + s * 0.1)} ${f(cy - s * 0.06)}h${f(s * 0.18)}l${f(s * 0.14)} ${f(s * 0.12)}v${f(s * 0.1)}h${f(-s * 0.32)}z"/>
      <circle cx="${f(cx - s * 0.24)}" cy="${f(cy + s * 0.22)}" r="${f(s * 0.1)}"/><circle cx="${f(cx + s * 0.22)}" cy="${f(cy + s * 0.22)}" r="${f(s * 0.1)}"/></g>
      <path d="M${f(cx - s * 0.3)} ${f(cy - s * 0.16)}l${f(s * 0.22)} ${f(-s * 0.24)}" stroke="#fff" stroke-width="${f(s * 0.08)}" stroke-linecap="round"/>`,
  rental: (cx, cy, s) => `<g fill="none" stroke="#fff" stroke-width="${f(s * 0.11)}" stroke-linecap="round">
      <circle cx="${f(cx - s * 0.16)}" cy="${f(cy - s * 0.06)}" r="${f(s * 0.18)}"/>
      <path d="M${f(cx)} ${f(cy + s * 0.06)}l${f(s * 0.3)} ${f(s * 0.3)}M${f(cx + s * 0.18)} ${f(cy + s * 0.24)}l${f(s * 0.1)} ${f(-s * 0.1)}"/></g>`,
  insurance: (cx, cy, s) => `<path d="M${f(cx)} ${f(cy - s * 0.42)}L${f(cx + s * 0.34)} ${f(cy - s * 0.28)}V${f(cy + s * 0.02)}C${f(cx + s * 0.34)} ${f(cy + s * 0.24)} ${f(cx + s * 0.18)} ${f(cy + s * 0.36)} ${f(cx)} ${f(cy + s * 0.44)}C${f(cx - s * 0.18)} ${f(cy + s * 0.36)} ${f(cx - s * 0.34)} ${f(cy + s * 0.24)} ${f(cx - s * 0.34)} ${f(cy + s * 0.02)}V${f(cy - s * 0.28)}Z" fill="#fff"/>
      <path d="M${f(cx - s * 0.13)} ${f(cy + s * 0.01)}l${f(s * 0.09)} ${f(s * 0.1)}l${f(s * 0.18)} ${f(-s * 0.2)}" fill="none" stroke="${CAT.insurance}" stroke-width="${f(s * 0.08)}" stroke-linecap="round" stroke-linejoin="round"/>`,
  accessories: (cx, cy, s) => `${plugGlyph(cx, cy - s * 0.08, s * 0.58, '#fff')}<path d="M${f(cx)} ${f(cy + s * 0.2)}q0 ${f(s * 0.2)} ${f(s * 0.22)} ${f(s * 0.2)}" fill="none" stroke="#fff" stroke-width="${f(s * 0.08)}" stroke-linecap="round"/>`,
};

const catTile = (key, x, y, s, { shadow = true } = {}) =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(s)}" height="${f(s)}" rx="${f(s * 0.3)}" fill="${CAT[key]}" ${shadow ? 'filter="url(#shSm)"' : ''}/>${glyphs[key](x + s / 2, y + s / 2, s * 0.62)}`;

/* ------------------------------------------------------------------ */
export function superAppServices() {
  const W = 1200;
  const H = 900;
  const px = 440;
  const py = 90;
  const pw = 320;
  const ph = 690;
  const order = ['charging', 'swap', 'service', 'home', 'roadside', 'rental', 'insurance', 'accessories'];

  const screen = (sw, sh) => {
    let grid = '';
    const s = 58;
    const gap = (sw - 32 - s * 4) / 3;
    order.forEach((k, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = 16 + col * (s + gap);
      const y = 296 + row * (s + 46);
      grid += catTile(k, x, y, s, { shadow: false });
      grid += textBar(x + 6, y + s + 12, s - 12, 9, P.slate[300]);
    });
    return `
      <rect width="${f(sw)}" height="${f(sh)}" fill="${P.slate[50]}"/>
      <!-- greeting -->
      ${textBar(18, 62, 96, 12, P.slate[300])}
      ${textBar(18, 84, 150, 18, P.navy[800], 0.9)}
      <circle cx="${f(sw - 38)}" cy="84" r="20" fill="${P.volt[50]}"/>${bolt(sw - 38, 84, 18, P.volt[600])}
      <!-- hero balance card -->
      <rect x="16" y="124" width="${f(sw - 32)}" height="142" rx="24" fill="url(#gHeroCard)"/>
      <circle cx="${f(sw - 44)}" cy="142" r="56" fill="#fff" opacity="0.12"/>
      ${textBar(36, 150, 70, 10, '#fff', 0.7)}
      ${textBar(36, 172, 140, 24, '#fff', 0.95)}
      <rect x="36" y="216" width="96" height="30" rx="15" fill="#fff" opacity="0.22"/>
      <rect x="142" y="216" width="70" height="30" rx="15" fill="#fff" opacity="0.22"/>
      ${grid}
      <!-- nearby card -->
      <rect x="16" y="${f(sh - 128)}" width="${f(sw - 32)}" height="96" rx="20" fill="#fff" filter="url(#shSm)"/>
      ${catTile('charging', 30, sh - 112, 52, { shadow: false })}
      ${lines(96, sh - 106, [118, 78], { h: 12, gap: 12 })}
      <rect x="${f(sw - 92)}" y="${f(sh - 98)}" width="62" height="26" rx="13" fill="${P.volt[50]}"/>
      ${textBar(sw - 80, sh - 89, 38, 8, P.volt[600])}
    `;
  };

  // Orbiting category tiles (original geometric glyphs)
  const orbit = [
    ['swap', 150, 150, 104],
    ['service', 92, 400, 96],
    ['roadside', 170, 640, 100],
    ['home', 930, 120, 100],
    ['rental', 980, 380, 92],
    ['insurance', 920, 620, 104],
  ];
  const tether = (x1, y1, x2, y2) =>
    `<path d="M${f(x1)} ${f(y1)}C${f((x1 + x2) / 2)} ${f(y1)} ${f((x1 + x2) / 2)} ${f(y2)} ${f(x2)} ${f(y2)}" fill="none" stroke="${P.slate[400]}" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round" opacity="0.7"/>`;

  const extraDefs = linear('gHeroCard', [[0, P.navy[900]], [0.55, '#123B5E'], [1, P.volt[600]]], { x1: 0, y1: 0, x2: 1, y2: 1 });
  const body = `
    ${backdrop({ cx: 600, cy: 450, rx: 530, ry: 370, seed: 9, w: W, h: H })}
    <ellipse cx="600" cy="${py + ph + 8}" rx="210" ry="20" fill="#0A1628" opacity="0.16" filter="url(#blur8)"/>
    ${tether(254, 202, 470, 300)}${tether(188, 448, 470, 440)}${tether(270, 690, 470, 600)}
    ${tether(930, 170, 730, 260)}${tether(980, 426, 730, 440)}${tether(920, 672, 730, 600)}
    ${phone(px, py, pw, ph, screen)}
    ${orbit.map(([k, x, y, s]) => `<g>${catTile(k, x, y, s)}</g>`).join('')}
    ${catTile('accessories', 1040, 230, 70)}
    ${place(emoji('automobile', { recolor: { '#f8312f': V.teal, '#ca0b4a': '#0F8F81', '#26c9fc': '#BBD3FF', '#321b41': '#1B2638', '#9b9b9b': '#5B6B82' } }), 70, 700, 140)}
    ${spark(395, 118, 16, P.volt[500])}${spark(836, 96, 12, P.amber[500])}${plus(1100, 560, 18, P.blue[500], 0.7)}${plus(70, 300, 14, V.violet, 0.6)}
  `;
  return svgDoc(W, H, body, kitDefs() + extraDefs);
}

/* ------------------------------------------------------------------ */
export function superAppWallet() {
  const W = 1200;
  const H = 900;
  const coin = (cx, cy, r) => `
    <ellipse cx="${f(cx)}" cy="${f(cy + r * 0.18)}" rx="${f(r)}" ry="${f(r * 0.36)}" fill="${P.amber[600]}"/>
    <rect x="${f(cx - r)}" y="${f(cy)}" width="${f(r * 2)}" height="${f(r * 0.18)}" fill="${P.amber[600]}"/>
    <ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r)}" ry="${f(r * 0.36)}" fill="url(#gAmber)"/>
    <ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r * 0.68)}" ry="${f(r * 0.24)}" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="${f(r * 0.06)}"/>`;
  const coinStack = (cx, baseY, r, n) => Array.from({ length: n }, (_, i) => coin(cx, baseY - i * r * 0.26, r)).join('');
  const cardId = uid('wc');
  const wallet = (x, y, w, h, rot) => `
    <g transform="rotate(${rot} ${f(x + w / 2)} ${f(y + h / 2)})" filter="url(#shLg)">
      <clipPath id="${cardId}"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="40"/></clipPath>
      <g clip-path="url(#${cardId})">
        <rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#gWallet)"/>
        <circle cx="${f(x + w - 40)}" cy="${f(y + 20)}" r="170" fill="#fff" opacity="0.10"/>
        <circle cx="${f(x + w - 150)}" cy="${f(y + h + 30)}" r="120" fill="#fff" opacity="0.08"/>
      </g>
      <rect x="${f(x + 44)}" y="${f(y + 52)}" width="74" height="56" rx="12" fill="${P.amber[400]}"/>
      <path d="M${f(x + 44)} ${f(y + 80)}h74M${f(x + 81)} ${f(y + 52)}v56" stroke="${P.amber[600]}" stroke-width="3"/>
      ${textBar(x + 44, y + 150, 120, 14, '#fff', 0.65)}
      ${textBar(x + 44, y + 180, 250, 34, '#fff', 0.95)}
      ${textBar(x + 44, y + h - 62, 160, 14, '#fff', 0.55)}
      <circle cx="${f(x + w - 92)}" cy="${f(y + h - 56)}" r="26" fill="#fff" opacity="0.5"/>
      <circle cx="${f(x + w - 60)}" cy="${f(y + h - 56)}" r="26" fill="#fff" opacity="0.8"/>
      ${bolt(x + w - 76, y + 78, 40, '#fff')}
    </g>`;
  const receipt = (x, y) => `
    ${card(x, y, 260, 300, { rx: 26 })}
    <circle cx="${f(x + 130)}" cy="${f(y + 64)}" r="34" fill="${P.volt[50]}"/>
    ${checkBadge(x + 130, y + 64, 24)}
    ${textBar(x + 70, y + 118, 120, 14, P.navy[800], 0.9)}
    ${textBar(x + 90, y + 144, 80, 10, P.slate[300])}
    <path d="M${f(x + 24)} ${f(y + 178)}h212" stroke="${P.slate[200]}" stroke-width="2" stroke-dasharray="6 8"/>
    ${[0, 1, 2].map((i) => `${textBar(x + 28, y + 202 + i * 30, 96 - i * 14, 10, P.slate[300])}${textBar(x + 176, y + 202 + i * 30, 56, 10, P.navy[800], 0.75)}`).join('')}`;
  const reward = (cx, cy, r) => `
    <g filter="url(#shMd)">
      <circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="url(#gReward)"/>
      <circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.8)}" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round"/>
      <path d="${starPath(cx, cy, r * 0.46, r * 0.2)}" fill="#fff"/>
    </g>`;
  const extraDefs =
    linear('gWallet', [[0, P.blue[700]], [0.55, P.blue[500]], [1, P.volt[600]]], { x1: 0, y1: 0, x2: 1, y2: 1 }) +
    linear('gReward', [[0, V.violet], [0.6, '#C2417F'], [1, P.amber[500]]], { x1: 0, y1: 0, x2: 1, y2: 1 });
  const body = `
    ${backdrop({ cx: 600, cy: 460, rx: 520, ry: 360, seed: 13, w: W, h: H })}
    <ellipse cx="560" cy="740" rx="300" ry="26" fill="#0A1628" opacity="0.16" filter="url(#blur8)"/>
    ${receipt(820, 330)}
    ${wallet(210, 250, 560, 340, -8)}
    ${coinStack(300, 730, 66, 5)}
    ${coinStack(420, 760, 54, 3)}
    ${reward(880, 220, 92)}
    ${place(emoji('sparkles'), 960, 120, 90)}
    <g filter="url(#shSm)"><rect x="560" y="640" width="230" height="78" rx="39" fill="url(#gCard)"/>
      <circle cx="600" cy="679" r="24" fill="${P.volt[500]}"/>${plus(600, 679, 22, '#fff')}
      ${textBar(636, 664, 120, 12, P.navy[800], 0.85)}${textBar(636, 686, 80, 10, P.slate[300])}</g>
    ${spark(190, 180, 16, P.volt[500])}${spark(1090, 520, 14, P.amber[500])}${plus(130, 520, 16, P.blue[500], 0.7)}
  `;
  return svgDoc(W, H, body, kitDefs() + extraDefs);
}

function starPath(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? R : r;
    d += `${i === 0 ? 'M' : 'L'}${f(cx + Math.cos(a) * rad)} ${f(cy + Math.sin(a) * rad)}`;
  }
  return `${d}Z`;
}

/* ------------------------------------------------------------------ */
export function superAppPartners() {
  const W = 1200;
  const H = 900;
  // Storefront (original geometry)
  const sx = 150;
  const sy = 300;
  const sw = 420;
  const sh = 400;
  const stripes = Array.from({ length: 7 }, (_, i) => {
    const w = sw / 7;
    const x = sx + i * w;
    return `<path d="M${f(x)} ${f(sy + 40)}h${f(w)}v54a${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(-w)} 0z" fill="${i % 2 ? '#fff' : P.volt[500]}"/>`;
  }).join('');
  const store = `
    <g filter="url(#shLg)">
      <rect x="${f(sx + 16)}" y="${f(sy + 80)}" width="${f(sw - 32)}" height="${f(sh - 80)}" rx="10" fill="url(#gCard)"/>
      <rect x="${f(sx - 8)}" y="${f(sy)}" width="${f(sw + 16)}" height="52" rx="14" fill="url(#gNavy)"/>
      ${stripes}
    </g>
    ${textBar(sx + 150, sy + 18, 120, 16, '#fff', 0.85)}
    <rect x="${f(sx + 50)}" y="${f(sy + 160)}" width="150" height="130" rx="12" fill="${P.blue[50]}" stroke="${P.slate[200]}" stroke-width="3"/>
    <path d="M${f(sx + 70)} ${f(sy + 270)}l40 -50 30 30 40 -56" fill="none" stroke="${P.blue[500]}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="${f(sx + 240)}" y="${f(sy + 160)}" width="130" height="${f(sh - 160)}" rx="10" fill="${P.navy[800]}"/>
    <rect x="${f(sx + 252)}" y="${f(sy + 172)}" width="106" height="120" rx="6" fill="${P.navy[700]}"/>
    <circle cx="${f(sx + 345)}" cy="${f(sy + 320)}" r="6" fill="${P.amber[400]}"/>
    <rect x="${f(sx - 20)}" y="${f(sy + sh - 6)}" width="${f(sw + 40)}" height="14" rx="7" fill="${P.slate[300]}"/>
    <g filter="url(#shMd)"><rect x="${f(sx + 30)}" y="${f(sy + 120)}" width="100" height="40" rx="20" fill="${P.volt[500]}"/></g>
    <circle cx="${f(sx + 52)}" cy="${f(sy + 140)}" r="8" fill="#fff"/>${textBar(sx + 66, sy + 135, 50, 10, '#fff', 0.9)}`;

  // Earnings dashboard card
  const dx = 640;
  const dy = 210;
  const bars = [0.35, 0.5, 0.42, 0.66, 0.58, 0.82, 1].map((v, i) => {
    const bh = 150 * v;
    return `<rect x="${f(dx + 40 + i * 52)}" y="${f(dy + 330 - bh)}" width="32" height="${f(bh)}" rx="9" fill="${i === 6 ? 'url(#gVolt)' : P.blue[500]}" opacity="${i === 6 ? 1 : 0.35 + i * 0.07}"/>`;
  }).join('');
  const dash = `
    ${card(dx, dy, 430, 380, { rx: 30, shadow: 'shLg' })}
    ${textBar(dx + 40, dy + 44, 110, 12, P.slate[300])}
    ${textBar(dx + 40, dy + 68, 200, 30, P.navy[800], 0.92)}
    <rect x="${f(dx + 300)}" y="${f(dy + 46)}" width="90" height="32" rx="16" fill="${P.volt[50]}"/>
    <path d="M${f(dx + 318)} ${f(dy + 68)}l10 -10 8 8 12 -12" fill="none" stroke="${P.volt[600]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    ${textBar(dx + 354, dy + 58, 26, 9, P.volt[600])}
    <path d="M${f(dx + 40)} ${f(dy + 336)}h350" stroke="${P.slate[200]}" stroke-width="2"/>
    ${bars}`;

  // "pay only when you earn" — percent badge + payout coin
  const pct = (cx, cy, r) => `
    <g filter="url(#shMd)"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="url(#gBlue)"/></g>
    <circle cx="${f(cx - r * 0.3)}" cy="${f(cy - r * 0.3)}" r="${f(r * 0.14)}" fill="none" stroke="#fff" stroke-width="${f(r * 0.1)}"/>
    <circle cx="${f(cx + r * 0.3)}" cy="${f(cy + r * 0.3)}" r="${f(r * 0.14)}" fill="none" stroke="#fff" stroke-width="${f(r * 0.1)}"/>
    <path d="M${f(cx + r * 0.36)} ${f(cy - r * 0.4)}L${f(cx - r * 0.36)} ${f(cy + r * 0.4)}" stroke="#fff" stroke-width="${f(r * 0.12)}" stroke-linecap="round"/>`;
  const payout = (x, y) => `
    ${card(x, y, 250, 92, { rx: 46 })}
    <circle cx="${f(x + 46)}" cy="${f(y + 46)}" r="28" fill="url(#gAmber)"/>
    <path d="M${f(x + 34)} ${f(y + 36)}h24M${f(x + 34)} ${f(y + 46)}h24M${f(x + 40)} ${f(y + 36)}c14 0 14 18 0 18l14 14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    ${textBar(x + 88, y + 30, 120, 12, P.navy[800], 0.88)}${textBar(x + 88, y + 54, 80, 10, P.slate[300])}`;

  const body = `
    ${backdrop({ cx: 600, cy: 450, rx: 540, ry: 360, seed: 21, w: W, h: H })}
    <ellipse cx="360" cy="${sy + sh + 14}" rx="260" ry="22" fill="#0A1628" opacity="0.16" filter="url(#blur8)"/>
    ${store}
    ${dash}
    ${pct(1060, 200, 64)}
    ${payout(700, 640)}
    ${catTile('swap', 560, 160, 76)}${catTile('service', 90, 190, 70)}${catTile('home', 1010, 520, 76)}
    ${place(emoji('high-voltage'), 470, 110, 70)}
    ${spark(620, 760, 14, P.volt[500])}${spark(110, 720, 12, P.amber[500])}${plus(1120, 380, 16, V.violet, 0.7)}
  `;
  return svgDoc(W, H, body, kitDefs());
}
