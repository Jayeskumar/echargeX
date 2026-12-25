/**
 * Onboarding (1200×900) and empty-state (600×450) illustrations.
 * Transparent backgrounds; every element is legible on white and on navy.
 */
import { palette as P } from './brand.mjs';
import { f, svgDoc, emoji, place, textBar, linear, uid } from './svg.mjs';
import { superAppServices, superAppWallet, superAppPartners } from './superapp.mjs';
import {
  kitDefs,
  backdrop,
  pin,
  card,
  tile,
  lines,
  statusPill,
  phone,
  mapTile,
  connectorFace,
  pedestal,
  shieldCheck,
  checkBadge,
  bolt,
  spark,
  plus,
  VENDOR_COLORS as V,
} from './kit.mjs';

const carRecolor = (body, dark, glass = '#BBD3FF') => ({
  '#f8312f': body,
  '#ca0b4a': dark,
  '#26c9fc': glass,
  '#321b41': '#1B2638',
  '#9b9b9b': '#5B6B82',
});

/* ------------------------------------------------------------------ */
/* Onboarding 1 — "Every charger, one app"                              */
/* ------------------------------------------------------------------ */
export function onboarding1() {
  const W = 1200;
  const H = 900;
  const px = 440;
  const py = 92;
  const pw = 320;
  const ph = 690;

  const screen = (sw, sh) => {
    const pins = [
      [60, 214, V.blue],
      [232, 150, V.amber],
      [70, 372, V.violet],
      [244, 330, V.teal],
      [196, 420, V.pink],
    ];
    return `
      ${mapTile(sw, sh, { seed: 11 })}
      ${pins.map(([x, y, c]) => pin(x, y, 46, c)).join('')}
      ${pin(sw / 2 - 4, 300, 96, 'url(#gVolt)', { ring: true })}
      <!-- search bar -->
      <rect x="16" y="52" width="${f(sw - 32)}" height="48" rx="24" fill="#fff" filter="url(#shSm)"/>
      <circle cx="44" cy="76" r="9" fill="none" stroke="${P.slate[400]}" stroke-width="3.5"/>
      <line x1="50.5" y1="82.5" x2="56" y2="88" stroke="${P.slate[400]}" stroke-width="3.5" stroke-linecap="round"/>
      ${textBar(68, 70, 120, 12, P.slate[300])}
      <circle cx="${f(sw - 40)}" cy="76" r="15" fill="url(#gVolt)"/>
      ${bolt(sw - 40, 76, 15)}
      <!-- bottom sheet -->
      <rect x="0" y="${f(sh - 214)}" width="${f(sw)}" height="240" rx="28" fill="#fff" filter="url(#shMd)"/>
      <rect x="${f(sw / 2 - 22)}" y="${f(sh - 202)}" width="44" height="6" rx="3" fill="${P.slate[200]}"/>
      ${tile(18, sh - 178, 54, 'url(#gVolt)')}
      ${lines(86, sh - 172, [112, 74], { h: 13, gap: 12 })}
      ${statusPill(sw - 92, sh - 176, 74, 26, P.volt[600], P.volt[50])}
      <rect x="18" y="${f(sh - 106)}" width="${f(sw - 36)}" height="1.5" fill="${P.slate[100]}"/>
      ${tile(18, sh - 90, 54, 'url(#gBlue)')}
      ${lines(86, sh - 84, [96, 64], { h: 13, gap: 12 })}
      ${statusPill(sw - 92, sh - 88, 74, 26, P.amber[600], P.amber[50])}
    `;
  };

  const vendorCard = (x, y, color, widths, glyph = 'bolt') => `
    ${card(x, y, 236, 84, { rx: 22 })}
    ${tile(x + 16, y + 16, 52, color, { glyph })}
    ${lines(x + 82, y + 24, widths, { h: 13, gap: 12 })}
    <circle cx="${f(x + 212)}" cy="${f(y + 42)}" r="7" fill="${P.volt[500]}"/>`;

  const connector = (x1, y1, x2, y2) =>
    `<path d="M${f(x1)} ${f(y1)}C${f((x1 + x2) / 2)} ${f(y1)} ${f((x1 + x2) / 2)} ${f(y2)} ${f(x2)} ${f(y2)}" fill="none" stroke="${P.slate[400]}" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round" opacity="0.8"/>`;

  const body = `
    ${backdrop({ cx: 600, cy: 450, rx: 520, ry: 370, seed: 5, w: W, h: H })}
    <ellipse cx="600" cy="${py + ph + 8}" rx="210" ry="20" fill="#0A1628" opacity="0.16" filter="url(#blur8)"/>
    ${connector(326, 236, 470, 300)}${connector(314, 492, 470, 420)}${connector(250, 686, 470, 560)}
    ${connector(900, 194, 730, 260)}${connector(890, 530, 730, 470)}
    ${phone(px, py, pw, ph, screen)}
    ${vendorCard(90, 194, 'url(#gBlue)', [104, 70])}
    ${vendorCard(64, 450, V.violet, [92, 62], 'plug')}
    ${vendorCard(110, 640, 'url(#gAmber)', [110, 56])}
    ${vendorCard(870, 150, V.teal, [98, 66], 'plug')}
    ${vendorCard(880, 488, V.pink, [86, 72])}
    ${place(emoji('deciduous-tree', { recolor: { '#44911b': '#2FAE6B', '#6d4534': '#6B4A3A' } }), 806, 650, 124)}
    ${place(emoji('evergreen-tree', { recolor: { '#44911b': '#1E8C5A', '#6d4534': '#6B4A3A' } }), 900, 700, 84)}
    ${place(emoji('automobile', { recolor: carRecolor(P.blue[500], P.blue[700]) }), 960, 676, 170)}
    ${spark(395, 120, 16, P.volt[500])}${spark(820, 96, 12, P.amber[500])}${plus(1010, 380, 18, P.blue[500], 0.7)}
  `;
  return svgDoc(W, H, body, kitDefs());
}

/* ------------------------------------------------------------------ */
/* Onboarding 2 — "Filter by your plug & speed"                         */
/* ------------------------------------------------------------------ */
export function onboarding2() {
  const W = 1200;
  const H = 900;
  const cx0 = 340;
  const cy0 = 160;
  const cw = 640;
  const ch = 600;
  const types = ['ccs2', 'type2', 'chademo', 'type1'];
  let tokens = '';
  types.forEach((t, i) => {
    const tx = cx0 + 96 + i * 146;
    const ty = cy0 + 140;
    const sel = i === 0;
    tokens += `<circle cx="${tx}" cy="${ty}" r="62" fill="${sel ? P.volt[50] : P.slate[50]}" stroke="${sel ? P.volt[500] : P.slate[200]}" stroke-width="${sel ? 5 : 2.5}"/>
      ${connectorFace(t, tx, ty, t === 'ccs2' ? 46 : 38, { face: sel ? P.navy[800] : P.navy[600], hole: P.navy[950], rim: sel ? '#4A6A96' : '#56719A' })}
      ${textBar(tx - 34, ty + 82, 68, 12, sel ? P.navy[800] : P.slate[300])}
      ${sel ? checkBadge(tx + 46, ty - 46, 17) : ''}`;
  });

  // speed slider
  const sx = cx0 + 48;
  const sy = cy0 + 360;
  const sw = cw - 96;
  const knob = sx + sw * 0.68;
  const ticks = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => `<rect x="${f(sx + sw * t - 2)}" y="${sy + 30}" width="4" height="12" rx="2" fill="${P.slate[300]}"/>`)
    .join('');
  const slider = `
    ${textBar(sx, sy - 70, 150, 16, P.navy[800])}
    ${textBar(sx + sw - 90, sy - 70, 90, 16, P.volt[600])}
    <rect x="${sx}" y="${sy - 7}" width="${sw}" height="14" rx="7" fill="${P.slate[100]}"/>
    <rect x="${sx}" y="${sy - 7}" width="${f(knob - sx)}" height="14" rx="7" fill="url(#gTrack)"/>
    ${ticks}
    <circle cx="${f(knob)}" cy="${sy}" r="24" fill="#fff" filter="url(#shSm)"/>
    <circle cx="${f(knob)}" cy="${sy}" r="15" fill="url(#gVolt)"/>
    ${bolt(knob, sy, 16)}`;

  // chips
  const chips = [
    [true, 150],
    [false, 120],
    [false, 136],
  ];
  let cx = cx0 + 48;
  let chipEls = '';
  for (const [active, w] of chips) {
    chipEls += active
      ? `<rect x="${cx}" y="${cy0 + 490}" width="${w}" height="52" rx="26" fill="url(#gVolt)"/>${bolt(cx + 28, cy0 + 516, 20)}${textBar(cx + 46, cy0 + 510, w - 66, 12, '#fff')}`
      : `<rect x="${cx}" y="${cy0 + 490}" width="${w}" height="52" rx="26" fill="#fff" stroke="${P.slate[200]}" stroke-width="2.5"/>${textBar(cx + 24, cy0 + 510, w - 48, 12, P.slate[400])}`;
    cx += w + 16;
  }

  // gauge badge (top-right)
  const gx = 1030;
  const gy = 168;
  const gr = 96;
  const arc = (a0, a1, r) => {
    const p = (a) => [gx + Math.cos(a) * r, gy + Math.sin(a) * r];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(x1)} ${f(y1)}`;
  };
  const a0 = Math.PI * 0.8;
  const a1 = Math.PI * 2.2;
  const aN = a0 + (a1 - a0) * 0.82;
  const gauge = `
    <circle cx="${gx}" cy="${gy}" r="${gr + 16}" fill="url(#gNavy)" filter="url(#shMd)"/>
    <path d="${arc(a0, a1, gr - 14)}" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="16" stroke-linecap="round"/>
    <path d="${arc(a0, aN, gr - 14)}" fill="none" stroke="url(#gTrack)" stroke-width="16" stroke-linecap="round"/>
    <line x1="${gx}" y1="${gy}" x2="${f(gx + Math.cos(aN) * (gr - 42))}" y2="${f(gy + Math.sin(aN) * (gr - 42))}" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
    <circle cx="${gx}" cy="${gy}" r="14" fill="#fff"/>
    ${bolt(gx, gy + 54, 30, P.volt[400])}`;

  // charging gun (side view) pointing at the filter card
  const handle = `
    <g transform="translate(232 586) rotate(-12) scale(0.95)">
      <path d="M-222 200C-232 280 -300 330 -340 470" fill="none" stroke="${P.navy[800]}" stroke-width="30" stroke-linecap="round"/>
      <path d="M-222 200C-232 280 -300 330 -340 470" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="8" stroke-linecap="round" transform="translate(-7 2)"/>
      <path d="M-176 18H-106L-180 196Q-186 210 -200 210H-236Q-256 208 -250 188Z" fill="url(#gNavy)"/>
      <path d="M-108 40Q-64 130 -164 162" fill="none" stroke="${P.slate[300]}" stroke-width="14" stroke-linecap="round"/>
      <rect x="-234" y="-66" width="236" height="108" rx="46" fill="url(#gCard)" stroke="${P.slate[200]}" stroke-width="2"/>
      <rect x="-70" y="-66" width="24" height="108" fill="${P.volt[500]}"/>
      ${bolt(-150, -12, 46, P.volt[500])}
      <rect x="-6" y="-78" width="72" height="132" rx="24" fill="${P.navy[700]}"/>
      <rect x="-6" y="-78" width="72" height="40" rx="20" fill="#fff" fill-opacity="0.08"/>
      <ellipse cx="66" cy="-12" rx="18" ry="62" fill="${P.navy[900]}"/>
      <ellipse cx="68" cy="-34" rx="6" ry="9" fill="#3A5277"/><ellipse cx="68" cy="-6" rx="6" ry="9" fill="#3A5277"/><ellipse cx="68" cy="28" rx="7" ry="11" fill="#3A5277"/>
    </g>`;

  const body = `
    ${backdrop({ cx: 620, cy: 460, rx: 520, ry: 380, seed: 9, w: W, h: H })}
    ${card(cx0, cy0, cw, ch, { rx: 36, shadow: 'shLg' })}
    ${textBar(cx0 + 48, cy0 + 48, 210, 20, P.navy[800])}
    ${textBar(cx0 + 48, cy0 + 80, 140, 12, P.slate[300])}
    ${tokens}
    ${slider}
    ${chipEls}
    ${gauge}
    ${handle}
    ${spark(1090, 420, 16, P.volt[500])}${spark(300, 120, 12, P.amber[500])}${plus(1080, 760, 18, P.blue[500], 0.7)}
  `;
  return svgDoc(W, H, body, kitDefs());
}

/* ------------------------------------------------------------------ */
/* Onboarding 3 — "Charging operators: list your stations"              */
/* ------------------------------------------------------------------ */
export function onboarding3() {
  const W = 1200;
  const H = 900;
  // Tablet dashboard
  const tx = 330;
  const ty = 150;
  const tw = 740;
  const th = 520;
  const clip = uid('tb');
  const bars = [0.45, 0.62, 0.5, 0.78, 0.66, 0.92, 0.84];
  const chartX = tx + 250;
  const chartY = ty + 310;
  const barsEl = bars
    .map(
      (b, i) =>
        `<rect x="${chartX + i * 40}" y="${f(chartY + 150 - b * 190)}" width="24" height="${f(b * 190)}" rx="8" fill="${i === bars.length - 2 ? 'url(#gVolt)' : '#D3E2FF'}"/>`,
    )
    .join('');
  const rows = [
    [P.volt[500], P.volt[50], 150],
    [P.amber[500], P.amber[50], 120],
    [P.volt[500], P.volt[50], 140],
  ];
  let rowEls = '';
  rows.forEach(([c, t, w], i) => {
    const ry = ty + 224 + i * 92;
    rowEls += `<rect x="${tx + 588}" y="${ry}" width="128" height="80" rx="16" fill="${P.slate[50]}"/>
      <circle cx="${tx + 612}" cy="${ry + 40}" r="13" fill="${t}"/>
      <circle cx="${tx + 612}" cy="${ry + 40}" r="7" fill="${c}"/>
      ${textBar(tx + 634, ry + 28, w * 0.45, 11, P.navy[800], 0.85)}
      ${textBar(tx + 634, ry + 46, 44, 9, P.slate[300])}`;
  });
  const kpi = (x, color, w) => `
    <rect x="${x}" y="${ty + 92}" width="150" height="110" rx="18" fill="${P.slate[50]}"/>
    <circle cx="${x + 30}" cy="${ty + 126}" r="14" fill="${color}" opacity="0.18"/>
    <circle cx="${x + 30}" cy="${ty + 126}" r="6" fill="${color}"/>
    ${textBar(x + 18, ty + 156, w, 18, P.navy[800])}
    ${textBar(x + 18, ty + 182, 60, 9, P.slate[300])}`;
  const tablet = `
    <rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="40" fill="url(#gNavy)" filter="url(#shLg)"/>
    <clipPath id="${clip}"><rect x="${tx + 18}" y="${ty + 18}" width="${tw - 36}" height="${th - 36}" rx="24"/></clipPath>
    <g clip-path="url(#${clip})">
      <rect x="${tx + 18}" y="${ty + 18}" width="${tw - 36}" height="${th - 36}" fill="#fff"/>
      <!-- sidebar -->
      <rect x="${tx + 18}" y="${ty + 18}" width="180" height="${th - 36}" fill="${P.navy[900]}"/>
      ${tile(tx + 40, ty + 42, 40, 'url(#gVolt)')}
      ${textBar(tx + 90, ty + 56, 84, 12, '#fff', 0.85)}
      ${[0, 1, 2, 3, 4]
        .map(
          (i) => `<rect x="${tx + 34}" y="${ty + 116 + i * 52}" width="148" height="40" rx="12" fill="${i === 0 ? P.volt[500] : '#fff'}" opacity="${i === 0 ? 0.18 : 0}"/>
        <rect x="${tx + 48}" y="${ty + 128 + i * 52}" width="16" height="16" rx="5" fill="${i === 0 ? P.volt[400] : '#fff'}" opacity="${i === 0 ? 1 : 0.4}"/>
        ${textBar(tx + 74, ty + 131 + i * 52, 80 - i * 6, 10, '#fff', i === 0 ? 0.9 : 0.4)}`,
        )
        .join('')}
      <!-- header -->
      ${textBar(tx + 222, ty + 46, 170, 18, P.navy[800])}
      ${textBar(tx + 222, ty + 72, 110, 10, P.slate[300])}
      <rect x="${tx + 590}" y="${ty + 40}" width="112" height="40" rx="20" fill="url(#gVolt)"/>
      <path d="M${tx + 612} ${ty + 60}h16M${tx + 620} ${ty + 52}v16" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
      ${textBar(tx + 638, ty + 55, 48, 10, '#fff')}
      ${kpi(tx + 222, P.volt[500], 90)}${kpi(tx + 386, P.blue[500], 70)}${kpi(tx + 550, P.amber[500], 80)}
      <!-- chart -->
      <rect x="${tx + 222}" y="${ty + 224}" width="350" height="264" rx="18" fill="${P.slate[50]}"/>
      ${textBar(tx + 242, ty + 240, 120, 12, P.navy[800], 0.85)}
      ${barsEl}
      ${rowEls}
    </g>`;

  const ax = 860;
  const ay = 60;
  const avatar = `
    ${card(ax, ay, 280, 112, { rx: 28, shadow: 'shLg' })}
    <circle cx="${ax + 60}" cy="${ay + 56}" r="38" fill="${P.blue[50]}"/>
    ${place(emoji('woman-office-worker', { recolor: { '#433b6b': P.navy[700], '#8d65c5': P.blue[500], '#321b41': P.navy[900] } }), ax + 28, ay + 22, 64)}
    ${lines(ax + 114, ay + 32, [112, 76], { h: 14, gap: 12 })}
    ${shieldCheck(ax + 250, ay + 84, 44)}
  `;

  const body = `
    ${backdrop({ cx: 640, cy: 460, rx: 530, ry: 370, seed: 21, w: W, h: H })}
    ${tablet}
    ${avatar}
    ${pedestal(240, 790, 1.4, { accent: P.volt[500], body: '#FFFFFF', side: '#C9D5E4' })}
    ${pin(240, 335, 120, 'url(#gVolt)', { ring: false })}
    <g filter="url(#shMd)"><circle cx="1050" cy="690" r="54" fill="url(#gVolt)"/></g>
    <path d="M1050 664v52M1024 690h52" stroke="#fff" stroke-width="10" stroke-linecap="round"/>
    ${spark(1120, 300, 16, P.volt[500])}${spark(110, 440, 12, P.amber[500])}${plus(900, 780, 18, P.blue[500], 0.7)}
  `;
  return svgDoc(W, H, body, kitDefs());
}

/* ------------------------------------------------------------------ */
/* Empty states (600×450)                                              */
/* ------------------------------------------------------------------ */
const EW = 600;
const EH = 450;
const emptyDoc = (body, seed) =>
  svgDoc(EW, EH, `${backdrop({ cx: 300, cy: 235, rx: 230, ry: 180, seed, particles: 9, w: EW, h: EH, secondary: false })}${body}`, kitDefs());

export function emptyFavorites() {
  const heart = (cx, cy, s) =>
    `M${f(cx)} ${f(cy + s * 0.9)}C${f(cx - s * 1.5)} ${f(cy - s * 0.05)} ${f(cx - s * 0.95)} ${f(cy - s * 1.05)} ${f(cx)} ${f(cy - s * 0.45)}C${f(cx + s * 0.95)} ${f(cy - s * 1.05)} ${f(cx + s * 1.5)} ${f(cy - s * 0.05)} ${f(cx)} ${f(cy + s * 0.9)}Z`;
  return emptyDoc(
    `
    ${card(150, 130, 230, 220, { rx: 26 })}
    <g transform="rotate(-8 300 240)">${card(176, 116, 250, 236, { rx: 28 })}</g>
    <g transform="rotate(6 320 250)">${card(200, 108, 250, 240, { rx: 28, shadow: 'shLg' })}
      <rect x="220" y="128" width="210" height="110" rx="18" fill="${P.slate[50]}"/>
      ${pin(325, 214, 70, P.slate[300], { shadow: false })}
      ${lines(222, 262, [150, 96], { h: 14, gap: 14 })}
    </g>
    <circle cx="430" cy="140" r="60" fill="#fff" filter="url(#shMd)"/>
    <path d="${heart(430, 146, 32)}" fill="${P.volt[50]}" stroke="${P.volt[500]}" stroke-width="7" stroke-linejoin="round"/>
    ${plus(452, 166, 18, P.volt[600])}
    ${spark(510, 90, 14, P.volt[500])}${spark(130, 330, 10, P.amber[500])}
  `,
    2,
  );
}

export function emptySearch() {
  return emptyDoc(
    `
    ${card(140, 100, 320, 240, { rx: 30, shadow: 'shLg' })}
    <clipPath id="es1"><rect x="156" y="116" width="288" height="208" rx="20"/></clipPath>
    <g clip-path="url(#es1)"><g transform="translate(156 116)">${mapTile(288, 208, { seed: 31 })}</g></g>
    <path d="M300 176a30 30 0 1 1 0 0.1" fill="none"/>
    ${pin(300, 246, 92, 'none', { shadow: false, glyph: 'none' })}
    <path d="${'M300 162'}" fill="none"/>
    <g transform="translate(300 200)">
      <path d="M0 -58c-30 0-50 22-50 48 0 32 36 62 50 76 14-14 50-44 50-76 0-26-20-48-50-48z" fill="#fff" fill-opacity="0.6" stroke="${P.slate[400]}" stroke-width="5" stroke-dasharray="10 8" stroke-linejoin="round"/>
      <path d="M-13 -18a13 13 0 1 1 18 12c-5 2-5 5-5 10" fill="none" stroke="${P.slate[500]}" stroke-width="7" stroke-linecap="round"/>
      <circle cx="0" cy="22" r="4.5" fill="${P.slate[500]}"/>
    </g>
    <g transform="translate(410 300) rotate(-40)" filter="url(#shMd)">
      <rect x="-13" y="52" width="26" height="88" rx="13" fill="url(#gNavy)"/>
      <circle cx="0" cy="0" r="66" fill="url(#gBlue)"/>
      <circle cx="0" cy="0" r="50" fill="${P.blue[50]}"/>
      <circle cx="0" cy="0" r="50" fill="url(#gBackdrop)"/>
      <path d="M-30 -18a36 36 0 0 1 26 -26" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity="0.9"/>
    </g>
    ${spark(120, 110, 12, P.volt[500])}${plus(500, 120, 16, P.blue[500], 0.7)}
  `,
    4,
  );
}

export function noConnection() {
  const cloud = `M190 300h220a60 60 0 0 0 6-119.7A92 92 0 0 0 238 162a70 70 0 0 0-48 138z`;
  return emptyDoc(
    `
    <path d="${cloud}" fill="#fff" filter="url(#shLg)"/>
    <path d="${cloud}" fill="none" stroke="${P.slate[200]}" stroke-width="2"/>
    <!-- unplugged cable: plug (left) and socket (right) -->
    <path d="M70 360C150 360 170 300 236 300" fill="none" stroke="${P.slate[400]}" stroke-width="12" stroke-linecap="round"/>
    <g transform="translate(236 300)">
      <rect x="0" y="-26" width="46" height="52" rx="14" fill="url(#gBlue)"/>
      <rect x="44" y="-16" width="22" height="8" rx="4" fill="${P.slate[400]}"/>
      <rect x="44" y="8" width="22" height="8" rx="4" fill="${P.slate[400]}"/>
    </g>
    <path d="M530 360C450 360 430 300 364 300" fill="none" stroke="${P.slate[400]}" stroke-width="12" stroke-linecap="round"/>
    <g transform="translate(364 300)">
      <rect x="-46" y="-26" width="46" height="52" rx="14" fill="url(#gBlue)"/>
      <rect x="-58" y="-18" width="14" height="36" rx="6" fill="${P.navy[900]}"/>
    </g>
    <g stroke="${P.amber[500]}" stroke-width="6" stroke-linecap="round">
      <line x1="300" y1="262" x2="300" y2="246"/><line x1="282" y1="268" x2="272" y2="256"/><line x1="318" y1="268" x2="328" y2="256"/>
    </g>
    <!-- wifi-off -->
    <g transform="translate(300 218)" fill="none" stroke="${P.slate[400]}" stroke-width="9" stroke-linecap="round">
      <path d="M-52 -14a76 76 0 0 1 104 0"/><path d="M-32 6a46 46 0 0 1 64 0"/>
      <circle cx="0" cy="26" r="6" fill="${P.slate[400]}" stroke="none"/>
      <line x1="-52" y1="-44" x2="52" y2="40" stroke="${P.red[500]}"/>
    </g>
    ${spark(480, 120, 12, P.blue[500])}${plus(120, 150, 16, P.volt[500], 0.7)}
  `,
    6,
  );
}

export function vendorPending() {
  return emptyDoc(
    `
    <g transform="rotate(-4 300 230)">
      ${card(170, 70, 250, 310, { rx: 24, shadow: 'shLg' })}
      ${tile(196, 98, 52, 'url(#gVolt)')}
      ${lines(262, 106, [120, 80], { h: 14, gap: 12 })}
      ${[0, 1, 2, 3]
        .map(
          (i) => `<rect x="196" y="${178 + i * 44}" width="22" height="22" rx="7" fill="${i < 2 ? P.volt[500] : P.slate[100]}" stroke="${i < 2 ? 'none' : P.slate[300]}" stroke-width="2"/>
      ${i < 2 ? `<path d="M201 ${189 + i * 44}l5 5 8-9" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${textBar(230, 184 + i * 44, 150 - i * 18, 11, i < 2 ? P.navy[800] : P.slate[300], i < 2 ? 0.8 : 1)}`,
        )
        .join('')}
    </g>
    <circle cx="420" cy="320" r="70" fill="#fff" filter="url(#shMd)"/>
    <circle cx="420" cy="320" r="56" fill="${P.amber[50]}"/>
    <circle cx="420" cy="320" r="56" fill="none" stroke="${P.amber[500]}" stroke-width="8" stroke-dasharray="250 400" stroke-linecap="round" transform="rotate(-90 420 320)"/>
    ${place(emoji('hourglass-not-done', { recolor: { '#ffb02e': P.amber[500], '#00a6ed': P.blue[400], '#9b9b9b': P.slate[400], '#d3d3d3': P.slate[300] } }), 392, 292, 56)}
    ${shieldCheck(170, 330, 64, { fill: 'url(#gBlue)' })}
    ${spark(500, 110, 12, P.volt[500])}${plus(110, 150, 16, P.amber[500], 0.7)}
  `,
    8,
  );
}

export function vendorEmptyStations() {
  // perspective parking bay with dashed charger outline + add button
  return emptyDoc(
    `
    <path d="M110 380L210 210H390L490 380Z" fill="${P.slate[100]}" filter="url(#shMd)"/>
    <path d="M110 380L210 210H390L490 380Z" fill="none" stroke="${P.slate[200]}" stroke-width="2"/>
    <g stroke="#fff" stroke-width="7" stroke-linecap="round">
      <line x1="250" y1="214" x2="226" y2="376"/><line x1="350" y1="214" x2="374" y2="376"/>
    </g>
    <path d="M262 340h76l-6-34h-64z" fill="${P.volt[500]}" opacity="0.22"/>
    ${bolt(300, 324, 22, P.volt[600])}
    <!-- dashed ghost charger -->
    <rect x="262" y="96" width="76" height="164" rx="16" fill="#fff" fill-opacity="0.55" stroke="${P.slate[400]}" stroke-width="4" stroke-dasharray="10 8"/>
    <rect x="278" y="120" width="44" height="34" rx="7" fill="none" stroke="${P.slate[300]}" stroke-width="4" stroke-dasharray="6 6"/>
    <g filter="url(#shMd)"><circle cx="402" cy="122" r="40" fill="url(#gVolt)"/></g>
    <path d="M402 102v40M382 122h40" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
    ${spark(150, 140, 12, P.blue[500])}${plus(490, 230, 16, P.amber[500], 0.7)}
  `,
    10,
  );
}

export function errorState() {
  return emptyDoc(
    `
    ${pedestal(250, 380, 0.98, { accent: P.slate[400], glow: false })}
    <rect x="203" y="149" width="94" height="67" rx="10" fill="${P.navy[900]}"/>
    <path d="M226 174l12 12M238 174l-12 12M262 174l12 12M274 174l-12 12" stroke="${P.red[400]}" stroke-width="5" stroke-linecap="round"/>
    <path d="M232 204q18-10 36 0" fill="none" stroke="${P.red[400]}" stroke-width="5" stroke-linecap="round"/>
    <g transform="translate(400 250)" filter="url(#shMd)">
      <path d="M0 -76L70 52H-70Z" fill="url(#gAmber)" stroke="url(#gAmber)" stroke-width="22" stroke-linejoin="round"/>
      <rect x="-7" y="-36" width="14" height="52" rx="7" fill="#fff"/>
      <circle cx="0" cy="38" r="9" fill="#fff"/>
    </g>
    ${spark(500, 110, 12, P.red[500])}${plus(120, 140, 16, P.blue[500], 0.7)}
  `,
    12,
  );
}

export const ILLUSTRATIONS = {
  // Super-app onboarding (v2). The v1 discovery builders above (onboarding1/2/3) are kept for reference.
  'onboarding-1': { build: superAppServices, width: 1200, height: 900 },
  'onboarding-2': { build: superAppWallet, width: 1200, height: 900 },
  'onboarding-3': { build: superAppPartners, width: 1200, height: 900 },
  'empty-favorites': { build: emptyFavorites, width: 600, height: 450 },
  'empty-search': { build: emptySearch, width: 600, height: 450 },
  'no-connection': { build: noConnection, width: 600, height: 450 },
  'vendor-pending': { build: vendorPending, width: 600, height: 450 },
  'vendor-empty-stations': { build: vendorEmptyStations, width: 600, height: 450 },
  error: { build: errorState, width: 600, height: 450 },
};
void linear;
