/**
 * Station "photo" scene engine — semi-realistic vector scenes rendered to JPEG.
 *
 * One-point perspective camera looking at a row of charging bays. World units are
 * metres: X (right), Y (up), Z (depth). Everything is deterministic (seeded PRNG).
 */
import { f, uid, linear, radial, rng } from './svg.mjs';

export const W = 1200;
export const H = 800;

/* ------------------------------------------------------------------ */
/* Camera                                                              */
/* ------------------------------------------------------------------ */
function camera({ vpX = 600, hY = 430, focal = 1000, height = 1.6 } = {}) {
  const p = (X, Z, Y = 0) => [vpX + (focal * X) / Z, hY + (focal * (height - Y)) / Z];
  const k = (Z) => focal / Z; // px per metre at depth Z
  return { vpX, hY, focal, height, p, k };
}
const pts = (arr) => arr.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
const poly = (arr, fill, extra = '') => `<polygon points="${pts(arr)}" fill="${fill}" ${extra}/>`;

/* ------------------------------------------------------------------ */
/* Sky presets                                                          */
/* ------------------------------------------------------------------ */
const SKIES = {
  day: { stops: ['#3F8FE8', '#7DB8F2', '#CFE6FA'], sun: { x: 0.82, y: 0.16, r: 46, color: '#FFF6D8', glow: '#FFF2C0' }, clouds: 5, tone: null },
  morning: { stops: ['#6DA9E6', '#B4D3EE', '#FBE3C4'], sun: { x: 0.18, y: 0.42, r: 52, color: '#FFF1CF', glow: '#FFD9A0' }, clouds: 4, tone: { color: '#FFB86B', opacity: 0.08 } },
  dusk: { stops: ['#1E2457', '#5A3E86', '#E0735A', '#F7B66C'], sun: { x: 0.72, y: 0.5, r: 58, color: '#FFD9A0', glow: '#FF9D5C' }, clouds: 3, tone: { color: '#3A2466', opacity: 0.22 } },
  sunset: { stops: ['#2C3A7A', '#B05A7A', '#F2875A', '#FFD08A'], sun: { x: 0.3, y: 0.5, r: 62, color: '#FFE2A8', glow: '#FFA35C' }, clouds: 4, tone: { color: '#5A2A55', opacity: 0.16 } },
  night: { stops: ['#03060F', '#0A1630', '#1A2E55'], moon: { x: 0.8, y: 0.14, r: 26 }, stars: 90, clouds: 0, tone: { color: '#050C1E', opacity: 0.42 } },
  overcast: { stops: ['#8796A8', '#A9B6C4', '#D3DBE3'], clouds: 7, cloudColor: '#E5EAF0', tone: { color: '#56657A', opacity: 0.12 } },
};

function sky(preset, rand, hY) {
  const s = SKIES[preset];
  const id = uid('sky');
  const stops = s.stops.map((c, i) => [i / (s.stops.length - 1), c]);
  let out = `<defs>${linear(id, stops)}</defs><rect width="${W}" height="${f(hY + 40)}" fill="url(#${id})"/>`;
  if (s.stars) {
    for (let i = 0; i < s.stars; i++) {
      const x = rand() * W;
      const y = rand() * hY * 0.8;
      out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.6 + rand() * 1.3)}" fill="#fff" opacity="${f(0.25 + rand() * 0.6)}"/>`;
    }
  }
  if (s.sun) {
    const gid = uid('sun');
    const { x, y, r, color, glow } = s.sun;
    out += `<defs>${radial(gid, [[0, glow, 0.85], [0.35, glow, 0.35], [1, glow, 0]])}</defs>
      <circle cx="${f(x * W)}" cy="${f(y * hY)}" r="${f(r * 6)}" fill="url(#${gid})"/>
      <circle cx="${f(x * W)}" cy="${f(y * hY)}" r="${r}" fill="${color}"/>`;
  }
  if (s.moon) {
    const gid = uid('moon');
    const { x, y, r } = s.moon;
    out += `<defs>${radial(gid, [[0, '#BFD3FF', 0.35], [1, '#BFD3FF', 0]])}</defs>
      <circle cx="${f(x * W)}" cy="${f(y * hY)}" r="${r * 5}" fill="url(#${gid})"/>
      <circle cx="${f(x * W)}" cy="${f(y * hY)}" r="${r}" fill="#EEF3FF"/>
      <circle cx="${f(x * W + r * 0.45)}" cy="${f(y * hY - r * 0.2)}" r="${f(r * 0.85)}" fill="#0A1630" opacity="0.9"/>`;
  }
  const cloudColor = s.cloudColor ?? (preset === 'dusk' || preset === 'sunset' ? '#F6B9A0' : '#FFFFFF');
  for (let i = 0; i < (s.clouds ?? 0); i++) {
    const cx = rand() * W;
    const cy = 40 + rand() * hY * 0.5;
    const sc = 0.6 + rand() * 0.9;
    let c = '';
    for (let j = 0; j < 6; j++) {
      c += `<ellipse cx="${f(cx + (j - 2.5) * 34 * sc + rand() * 20)}" cy="${f(cy - Math.sin((j / 5) * Math.PI) * 18 * sc)}" rx="${f(48 * sc)}" ry="${f(22 * sc)}"/>`;
    }
    out += `<g fill="${cloudColor}" opacity="${f(0.45 + rand() * 0.35)}" filter="url(#sBlur6)">${c}</g>`;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Background layers                                                    */
/* ------------------------------------------------------------------ */
function mountains(cam, rand, { colors = ['#7F93B5', '#5D7398'], peaks = 6, height = 120, snow = false } = {}) {
  let out = '';
  colors.forEach((col, layer) => {
    const base = cam.hY + 6 + layer * 6;
    const hgt = height * (1 - layer * 0.35);
    let d = `M0 ${base}`;
    const n = peaks + layer * 2;
    const ptsArr = [];
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * W;
      const y = base - hgt * (0.35 + rand() * 0.65);
      ptsArr.push([x, y]);
      d += `L${f(x)} ${f(y)}`;
      if (i < n) d += `L${f(x + W / n / 2)} ${f(base - hgt * (0.1 + rand() * 0.3))}`;
    }
    d += `L${W} ${base}Z`;
    out += `<path d="${d}" fill="${col}"/>`;
    if (snow && layer === 0) {
      out += ptsArr
        .map(([x, y]) => `<path d="M${f(x - 26)} ${f(y + 30)}L${f(x)} ${f(y)}L${f(x + 24)} ${f(y + 28)}L${f(x + 8)} ${f(y + 22)}L${f(x - 6)} ${f(y + 34)}Z" fill="#F3F7FC" opacity="0.85"/>`)
        .join('');
    }
  });
  return out;
}

function treeline(cam, rand, { y, color = '#2E6B4A', color2 = '#3E8A5E', count = 26, size = 34, x0 = 0, x1 = W } = {}) {
  let back = '';
  let front = '';
  for (let i = 0; i < count; i++) {
    const x = x0 + ((i + rand() * 0.6) / count) * (x1 - x0);
    const r = size * (0.7 + rand() * 0.6);
    back += `<circle cx="${f(x)}" cy="${f(y - r * 0.6)}" r="${f(r)}"/>`;
    if (rand() > 0.5) front += `<circle cx="${f(x + r * 0.3)}" cy="${f(y - r * 0.2)}" r="${f(r * 0.7)}"/>`;
  }
  return `<g fill="${color}">${back}</g><g fill="${color2}">${front}</g><rect x="${x0}" y="${f(y - 4)}" width="${x1 - x0}" height="8" fill="${color}"/>`;
}

function pine(x, y, h, color = '#1F4D3A', trunk = '#4A3528') {
  const w = h * 0.42;
  return `<rect x="${f(x - h * 0.03)}" y="${f(y - h * 0.18)}" width="${f(h * 0.06)}" height="${f(h * 0.18)}" fill="${trunk}"/>
    <path d="M${f(x)} ${f(y - h)}L${f(x + w * 0.55)} ${f(y - h * 0.55)}H${f(x + w * 0.3)}L${f(x + w)} ${f(y - h * 0.15)}H${f(x - w)}L${f(x - w * 0.3)} ${f(y - h * 0.55)}H${f(x - w * 0.55)}Z" fill="${color}"/>`;
}

function roundTree(x, y, h, { leaf = '#3A8A5A', leaf2 = '#2F7A4D', trunk = '#5A4030' } = {}) {
  const r = h * 0.32;
  return `<rect x="${f(x - h * 0.035)}" y="${f(y - h * 0.45)}" width="${f(h * 0.07)}" height="${f(h * 0.45)}" fill="${trunk}"/>
    <circle cx="${f(x)}" cy="${f(y - h * 0.68)}" r="${f(r)}" fill="${leaf}"/>
    <circle cx="${f(x - r * 0.55)}" cy="${f(y - h * 0.56)}" r="${f(r * 0.7)}" fill="${leaf}"/>
    <circle cx="${f(x + r * 0.6)}" cy="${f(y - h * 0.58)}" r="${f(r * 0.75)}" fill="${leaf2}"/>
    <circle cx="${f(x + r * 0.2)}" cy="${f(y - h * 0.8)}" r="${f(r * 0.6)}" fill="#fff" opacity="0.08"/>`;
}

function palmTree(x, y, h, { leaf = '#1F5E45', trunk = '#5B4636' } = {}) {
  const top = [x + h * 0.08, y - h];
  let fronds = '';
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + (i / 6) * Math.PI + (i % 2 ? 0.1 : -0.1);
    const len = h * (0.42 + (i % 3) * 0.06);
    const ex = top[0] + Math.cos(a) * len;
    const ey = top[1] + Math.sin(a) * len * 0.5 + len * 0.35;
    const mx = top[0] + Math.cos(a) * len * 0.5;
    const my = top[1] + Math.sin(a) * len * 0.5 - len * 0.05;
    fronds += `<path d="M${f(top[0])} ${f(top[1])}Q${f(mx)} ${f(my - h * 0.06)} ${f(ex)} ${f(ey)}Q${f(mx)} ${f(my + h * 0.03)} ${f(top[0])} ${f(top[1])}Z" fill="${leaf}"/>`;
  }
  return `<path d="M${f(x)} ${f(y)}Q${f(x - h * 0.02)} ${f(y - h * 0.5)} ${f(top[0])} ${f(top[1])}" fill="none" stroke="${trunk}" stroke-width="${f(h * 0.045)}" stroke-linecap="round"/>${fronds}`;
}

function skyline(cam, rand, { baseY, color = '#5E7391', color2 = '#7489A6', count = 18, maxH = 230, minH = 70, lit = false, litColor = '#FFD27A', windows = true, x0 = -20, x1 = W + 20 } = {}) {
  let out = '';
  let x = x0;
  while (x < x1) {
    const w = 40 + rand() * 80;
    const h = minH + rand() * (maxH - minH);
    const col = rand() > 0.5 ? color : color2;
    out += `<rect x="${f(x)}" y="${f(baseY - h)}" width="${f(w)}" height="${f(h + 2)}" fill="${col}"/>`;
    if (rand() > 0.7) out += `<rect x="${f(x + w * 0.4)}" y="${f(baseY - h - 18)}" width="3" height="18" fill="${col}"/>`;
    if (windows) {
      const cols = Math.max(2, Math.floor(w / 14));
      const rows = Math.floor(h / 16);
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const on = lit ? rand() > 0.55 : rand() > 0.75;
          if (!on) continue;
          out += `<rect x="${f(x + 6 + c * ((w - 12) / cols))}" y="${f(baseY - h + r * 16)}" width="${f((w - 12) / cols - 4)}" height="7" fill="${lit ? litColor : '#FFFFFF'}" opacity="${lit ? f(0.5 + rand() * 0.5) : 0.18}"/>`;
        }
      }
    }
    x += w + rand() * 6;
  }
  void count;
  return out;
}

/** Large building facade (store, office, hotel) standing at depth Z. */
function facade(cam, rand, { X0, X1, Z, height, wall = '#D9DEE5', wall2 = '#BFC7D2', glass = '#2B4466', lit = false, sign = null, kind = 'store' }) {
  const [x0, y0] = cam.p(X0, Z, 0);
  const [x1] = cam.p(X1, Z, 0);
  const [, yT] = cam.p(X0, Z, height);
  const k = cam.k(Z);
  const w = x1 - x0;
  const id = uid('fac');
  let out = `<defs>${linear(`${id}w`, [[0, wall], [1, wall2]])}${linear(`${id}g`, [[0, lit ? '#FFE3A8' : glass], [1, lit ? '#F3B260' : '#1A2B44']])}</defs>
    <rect x="${f(x0)}" y="${f(yT)}" width="${f(w)}" height="${f(y0 - yT)}" fill="url(#${id}w)"/>`;
  if (kind === 'store') {
    const gh = 3.2 * k;
    out += `<rect x="${f(x0 + w * 0.06)}" y="${f(y0 - gh)}" width="${f(w * 0.88)}" height="${f(gh)}" fill="url(#${id}g)"/>`;
    for (let i = 1; i < 10; i++) out += `<rect x="${f(x0 + w * 0.06 + (w * 0.88 * i) / 10)}" y="${f(y0 - gh)}" width="${f(0.12 * k)}" height="${f(gh)}" fill="${wall2}" opacity="0.8"/>`;
    out += `<rect x="${f(x0)}" y="${f(y0 - gh - 0.5 * k)}" width="${f(w)}" height="${f(0.5 * k)}" fill="${wall2}"/>`;
    if (lit) out += `<rect x="${f(x0 + w * 0.06)}" y="${f(y0 - gh)}" width="${f(w * 0.88)}" height="${f(gh)}" fill="#FFD48A" opacity="0.35" filter="url(#sBlur12)"/>`;
  } else if (kind === 'office') {
    const cols = Math.floor(w / (2.2 * k));
    const rows = Math.floor((y0 - yT) / (3.4 * k));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const gx = x0 + (c + 0.08) * (w / cols);
        const gy = yT + (r + 0.12) * ((y0 - yT) / rows);
        const on = lit && rand() > 0.45;
        out += `<rect x="${f(gx)}" y="${f(gy)}" width="${f((w / cols) * 0.84)}" height="${f(((y0 - yT) / rows) * 0.76)}" fill="${on ? '#FFE0A0' : `url(#${id}g)`}" opacity="${on ? 0.9 : 0.95}"/>`;
      }
    }
    out += `<rect x="${f(x0)}" y="${f(yT)}" width="${f(w)}" height="${f(y0 - yT)}" fill="#fff" opacity="0.06"/>`;
  } else if (kind === 'house') {
    // pitched roof houses
    const n = Math.max(1, Math.round(w / (9 * k)));
    out = '';
    for (let i = 0; i < n; i++) {
      const hx = x0 + (i * w) / n;
      const hw = (w / n) * 0.9;
      const hh = (y0 - yT) * (0.75 + rand() * 0.25);
      const roofH = hw * 0.32;
      const col = ['#E9DCC8', '#D8DEE6', '#EFE6DA', '#CBD5E1'][i % 4];
      out += `<rect x="${f(hx)}" y="${f(y0 - hh)}" width="${f(hw)}" height="${f(hh)}" fill="${col}"/>
        <path d="M${f(hx - hw * 0.05)} ${f(y0 - hh)}L${f(hx + hw / 2)} ${f(y0 - hh - roofH)}L${f(hx + hw * 1.05)} ${f(y0 - hh)}Z" fill="${['#7A3E33', '#3E4A5C', '#5B4A42', '#2F3B4E'][i % 4]}"/>`;
      for (let wdw = 0; wdw < 2; wdw++) {
        for (let fl = 0; fl < 2; fl++) {
          const on = lit ? rand() > 0.3 : false;
          out += `<rect x="${f(hx + hw * (0.15 + wdw * 0.45))}" y="${f(y0 - hh + hh * (0.15 + fl * 0.42))}" width="${f(hw * 0.25)}" height="${f(hh * 0.24)}" fill="${on ? '#FFD58C' : '#4A6385'}" stroke="#fff" stroke-width="${f(0.08 * k)}"/>`;
          if (on) out += `<rect x="${f(hx + hw * (0.15 + wdw * 0.45))}" y="${f(y0 - hh + hh * (0.15 + fl * 0.42))}" width="${f(hw * 0.25)}" height="${f(hh * 0.24)}" fill="#FFC56A" opacity="0.5" filter="url(#sBlur6)"/>`;
        }
      }
    }
    return out;
  } else if (kind === 'hotel') {
    const rows = 4;
    const cols = Math.floor(w / (3 * k));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const gx = x0 + (c + 0.2) * (w / cols);
        const gy = yT + (r + 0.25) * ((y0 - yT) / (rows + 0.6));
        const ww = (w / cols) * 0.6;
        const wh = ((y0 - yT) / (rows + 0.6)) * 0.55;
        const on = lit && rand() > 0.35;
        out += `<path d="M${f(gx)} ${f(gy + wh)}V${f(gy + ww / 2)}A${f(ww / 2)} ${f(ww / 2)} 0 0 1 ${f(gx + ww)} ${f(gy + ww / 2)}V${f(gy + wh)}Z" fill="${on ? '#FFD796' : '#6B5A7A'}"/>`;
      }
    }
  }
  if (sign) {
    const sw = Math.min(w * 0.36, 9 * k);
    const sh = 1.1 * k;
    const sx = x0 + (w - sw) * (sign.pos ?? 0.5);
    const sy = yT + (y0 - yT) * 0.12;
    out += `<rect x="${f(sx)}" y="${f(sy)}" width="${f(sw)}" height="${f(sh)}" rx="${f(sh * 0.2)}" fill="${sign.bg}"/>
      ${boltGlyph(sx + sh * 0.55, sy + sh / 2, sh * 0.6, sign.fg)}
      <rect x="${f(sx + sh * 1.05)}" y="${f(sy + sh * 0.38)}" width="${f(sw - sh * 1.4)}" height="${f(sh * 0.24)}" rx="${f(sh * 0.12)}" fill="${sign.fg}" opacity="0.9"/>`;
    if (lit) out += `<rect x="${f(sx)}" y="${f(sy)}" width="${f(sw)}" height="${f(sh)}" rx="${f(sh * 0.2)}" fill="${sign.bg}" opacity="0.6" filter="url(#sBlur12)"/>`;
  }
  return out;
}

function boltGlyph(cx, cy, h, color) {
  const s = h / 166;
  const P = [
    [28, -82],
    [-52, 16],
    [2, 16],
    [-24, 84],
    [54, -16],
    [0, -16],
  ].map(([x, y]) => [cx + x * s, cy + y * s]);
  return `<polygon points="${pts(P)}" fill="${color}" stroke="${color}" stroke-width="${f(h * 0.05)}" stroke-linejoin="round"/>`;
}

/* ------------------------------------------------------------------ */
/* Ground                                                               */
/* ------------------------------------------------------------------ */
function ground(cam, { top = '#5D6670', bottom = '#2C3239', y0 } = {}) {
  const id = uid('gr');
  const yy = y0 ?? cam.hY;
  return `<defs>${linear(id, [[0, top], [1, bottom]])}</defs><rect x="0" y="${f(yy)}" width="${W}" height="${f(H - yy)}" fill="url(#${id})"/>`;
}

function bayLines(cam, { xs, zBack, zFront, color = '#E8ECEF', opacity = 0.85, ev = [], evColor = '#00C27A' }) {
  let out = '';
  for (const x of xs) {
    const lw = 0.07;
    out += poly([cam.p(x - lw, zFront), cam.p(x + lw, zFront), cam.p(x + lw, zBack), cam.p(x - lw, zBack)], color, `opacity="${opacity}"`);
  }
  // front line across
  out += poly([cam.p(xs[0], zFront + 0.06), cam.p(xs[xs.length - 1], zFront + 0.06), cam.p(xs[xs.length - 1], zFront - 0.06), cam.p(xs[0], zFront - 0.06)], color, `opacity="${opacity * 0.6}"`);
  // painted EV bays (tinted fill + bolt)
  for (const i of ev) {
    const a = xs[i] + 0.15;
    const b = xs[i + 1] - 0.15;
    out += poly([cam.p(a, zFront + 0.4), cam.p(b, zFront + 0.4), cam.p(b, zBack - 0.2), cam.p(a, zBack - 0.2)], evColor, 'opacity="0.28"');
    const zc = zFront + 1.3;
    const [cx, cy] = cam.p((a + b) / 2, zc);
    const k = cam.k(zc);
    out += `<g transform="translate(${f(cx)} ${f(cy)}) scale(1 0.28)">${boltGlyph(0, 0, 1.3 * k, '#F2F5F7')}</g>`;
  }
  return out;
}

function kerb(cam, { X0, X1, Z0, Z1, h = 0.15, top = '#B9C1CA', face = '#8E98A4' }) {
  return (
    poly([cam.p(X0, Z0, h), cam.p(X1, Z0, h), cam.p(X1, Z1, h), cam.p(X0, Z1, h)], top) +
    poly([cam.p(X0, Z0, 0), cam.p(X1, Z0, 0), cam.p(X1, Z0, h), cam.p(X0, Z0, h)], face)
  );
}

/* ------------------------------------------------------------------ */
/* Chargers                                                             */
/* ------------------------------------------------------------------ */
/**
 * Free-standing DC charger. (X, Z) = centre of the front face base.
 * style: 'light' | 'dark'
 */
function dcCharger(cam, { X, Z, accent = '#00C27A', style = 'light', night = false, height = 1.95, width = 0.72, depth = 0.45 }) {
  const k = cam.k(Z);
  const [xl, yb] = cam.p(X - width / 2, Z, 0);
  const [xr] = cam.p(X + width / 2, Z, 0);
  const [, yt] = cam.p(X, Z, height);
  const fw = xr - xl;
  const fh = yb - yt;
  const id = uid('dc');
  const body = style === 'dark' ? ['#2A3444', '#141B26'] : ['#F4F6F9', '#C8D0DA'];
  const sideCol = style === 'dark' ? '#0E141D' : '#A9B3C0';
  // side face (towards vanishing point)
  const sx = X > 0 ? X - width / 2 : X + width / 2;
  const side = poly([cam.p(sx, Z, 0.02), cam.p(sx, Z + depth, 0.02), cam.p(sx, Z + depth, height - 0.05), cam.p(sx, Z, height)], sideCol);
  const u = fw / 72; // px per "cm-ish" unit across the face (72 units wide)
  const v = fh / 195;
  const r = Math.min(6 * u, 6 * v);
  let out = `<defs>${linear(`${id}b`, [[0, body[0]], [1, body[1]]], { x1: 0, y1: 0, x2: 1, y2: 0.2 })}
      ${linear(`${id}s`, [[0, '#0B1322'], [1, '#17253D']])}</defs>
    <ellipse cx="${f((xl + xr) / 2)}" cy="${f(yb)}" rx="${f(fw * 0.9)}" ry="${f(fw * 0.12)}" fill="#000" opacity="0.35" filter="url(#sBlur6)"/>
    ${side}
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw)}" height="${f(fh)}" rx="${f(r)}" fill="url(#${id}b)"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw)}" height="${f(24 * v)}" rx="${f(r)}" fill="${accent}"/>
    <rect x="${f(xl)}" y="${f(yt + 12 * v)}" width="${f(fw)}" height="${f(12 * v)}" fill="${accent}"/>
    ${boltGlyph(xl + fw / 2, yt + 12 * v, 16 * v, '#fff')}
    <rect x="${f(xl + 3 * u)}" y="${f(yt + 30 * v)}" width="${f(2.4 * u)}" height="${f(140 * v)}" rx="${f(1.2 * u)}" fill="${accent}"/>
    <rect x="${f(xl + 10 * u)}" y="${f(yt + 34 * v)}" width="${f(52 * u)}" height="${f(36 * v)}" rx="${f(3 * u)}" fill="url(#${id}s)"/>
    <rect x="${f(xl + 15 * u)}" y="${f(yt + 40 * v)}" width="${f(18 * u)}" height="${f(4 * v)}" rx="${f(2 * u)}" fill="${accent}"/>
    <rect x="${f(xl + 15 * u)}" y="${f(yt + 49 * v)}" width="${f(36 * u)}" height="${f(3 * v)}" fill="#fff" opacity="0.5"/>
    <rect x="${f(xl + 15 * u)}" y="${f(yt + 56 * v)}" width="${f(26 * u)}" height="${f(3 * v)}" fill="#fff" opacity="0.3"/>
    <circle cx="${f(xl + 18 * u)}" cy="${f(yt + 84 * v)}" r="${f(4.5 * u)}" fill="${style === 'dark' ? '#3B4658' : '#9AA5B3'}"/>
    <rect x="${f(xl + 46 * u)}" y="${f(yt + 82 * v)}" width="${f(16 * u)}" height="${f(34 * v)}" rx="${f(4 * u)}" fill="#1A2230"/>
    <rect x="${f(xl + 49 * u)}" y="${f(yt + 78 * v)}" width="${f(10 * u)}" height="${f(22 * v)}" rx="${f(3 * u)}" fill="#2A3445"/>
    <path d="M${f(xl + 54 * u)} ${f(yt + 116 * v)}C${f(xl + 70 * u)} ${f(yt + 170 * v)} ${f(xl + 20 * u)} ${f(yt + 200 * v)} ${f(xl + 12 * u)} ${f(yt + 160 * v)}" fill="none" stroke="#151B24" stroke-width="${f(3.2 * u)}" stroke-linecap="round"/>
    <rect x="${f(xl + 10 * u)}" y="${f(yt + 130 * v)}" width="${f(30 * u)}" height="${f(3 * v)}" fill="${style === 'dark' ? '#3B4658' : '#B3BCC8'}"/>
    <rect x="${f(xl - 3 * u)}" y="${f(yb - 6 * v)}" width="${f(fw + 6 * u)}" height="${f(6 * v)}" rx="${f(2 * u)}" fill="#3B4350"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw * 0.35)}" height="${f(fh)}" rx="${f(r)}" fill="#fff" opacity="${style === 'dark' ? 0.05 : 0.18}"/>`;
  if (night) {
    out += `<rect x="${f(xl + 1 * u)}" y="${f(yt + 26 * v)}" width="${f(7 * u)}" height="${f(148 * v)}" fill="${accent}" opacity="0.7" filter="url(#sBlur6)"/>
      <rect x="${f(xl + 6 * u)}" y="${f(yt + 30 * v)}" width="${f(60 * u)}" height="${f(44 * v)}" fill="#5FA8FF" opacity="0.35" filter="url(#sBlur6)"/>
      <rect x="${f(xl - 4 * u)}" y="${f(yt - 4 * v)}" width="${f(fw + 8 * u)}" height="${f(32 * v)}" fill="${accent}" opacity="0.55" filter="url(#sBlur12)"/>
      <ellipse cx="${f((xl + xr) / 2)}" cy="${f(yb + 4 * v)}" rx="${f(fw * 1.6)}" ry="${f(fw * 0.35)}" fill="${accent}" opacity="0.28" filter="url(#sBlur12)"/>`;
  }
  void k;
  return { z: Z, svg: out };
}

/** Slim AC bollard / post. */
function acPost(cam, { X, Z, accent = '#1E6BFF', night = false, style = 'light' }) {
  const width = 0.32;
  const height = 1.35;
  const [xl, yb] = cam.p(X - width / 2, Z, 0);
  const [xr] = cam.p(X + width / 2, Z, 0);
  const [, yt] = cam.p(X, Z, height);
  const fw = xr - xl;
  const fh = yb - yt;
  const id = uid('ac');
  const body = style === 'dark' ? ['#323C4C', '#161D28'] : ['#FAFBFC', '#C9D1DB'];
  let out = `<defs>${linear(`${id}`, [[0, body[0]], [1, body[1]]], { x1: 0, y1: 0, x2: 1, y2: 0 })}</defs>
    <ellipse cx="${f((xl + xr) / 2)}" cy="${f(yb)}" rx="${f(fw * 1.1)}" ry="${f(fw * 0.2)}" fill="#000" opacity="0.3" filter="url(#sBlur6)"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw)}" height="${f(fh)}" rx="${f(fw * 0.45)}" fill="url(#${id})"/>
    <rect x="${f(xl + fw * 0.18)}" y="${f(yt + fh * 0.1)}" width="${f(fw * 0.64)}" height="${f(fh * 0.06)}" rx="${f(fh * 0.03)}" fill="${accent}"/>
    <rect x="${f(xl + fw * 0.2)}" y="${f(yt + fh * 0.22)}" width="${f(fw * 0.6)}" height="${f(fh * 0.16)}" rx="${f(fw * 0.08)}" fill="#0F1826"/>
    <circle cx="${f(xl + fw / 2)}" cy="${f(yt + fh * 0.5)}" r="${f(fw * 0.2)}" fill="#202836"/>
    <circle cx="${f(xl + fw / 2)}" cy="${f(yt + fh * 0.5)}" r="${f(fw * 0.12)}" fill="#3A4558"/>
    <path d="M${f(xl + fw * 0.8)} ${f(yt + fh * 0.6)}C${f(xl + fw * 1.6)} ${f(yt + fh * 0.95)} ${f(xl + fw * 0.4)} ${f(yt + fh * 1.02)} ${f(xl + fw * 0.2)} ${f(yt + fh * 0.75)}" fill="none" stroke="#151B24" stroke-width="${f(fw * 0.08)}"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw * 0.32)}" height="${f(fh)}" rx="${f(fw * 0.16)}" fill="#fff" opacity="0.18"/>`;
  if (night) out += `<rect x="${f(xl)}" y="${f(yt + fh * 0.06)}" width="${f(fw)}" height="${f(fh * 0.14)}" fill="${accent}" opacity="0.6" filter="url(#sBlur6)"/>`;
  return { z: Z, svg: out };
}

/** Wall-mounted AC wallbox on a back wall at depth Z. */
function wallbox(cam, { X, Z, Y = 1.05, accent = '#1E6BFF', night = false }) {
  const w = 0.42;
  const h = 0.55;
  const [xl, yb] = cam.p(X - w / 2, Z, Y);
  const [xr] = cam.p(X + w / 2, Z, Y);
  const [, yt] = cam.p(X, Z, Y + h);
  const fw = xr - xl;
  const fh = yb - yt;
  let out = `<rect x="${f(xl + fw * 0.06)}" y="${f(yt + fh * 0.08)}" width="${f(fw)}" height="${f(fh)}" rx="${f(fw * 0.16)}" fill="#000" opacity="0.25" filter="url(#sBlur6)"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw)}" height="${f(fh)}" rx="${f(fw * 0.16)}" fill="#EEF2F6"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw)}" height="${f(fh * 0.2)}" rx="${f(fw * 0.12)}" fill="${accent}"/>
    <rect x="${f(xl)}" y="${f(yt + fh * 0.1)}" width="${f(fw)}" height="${f(fh * 0.1)}" fill="${accent}"/>
    <circle cx="${f(xl + fw / 2)}" cy="${f(yt + fh * 0.55)}" r="${f(fw * 0.18)}" fill="#1B2330"/>
    <circle cx="${f(xl + fw / 2)}" cy="${f(yt + fh * 0.55)}" r="${f(fw * 0.1)}" fill="${accent}" opacity="0.9"/>
    <path d="M${f(xl + fw * 0.5)} ${f(yb)}C${f(xl + fw * 0.6)} ${f(yb + fh * 1.4)} ${f(xl - fw * 0.6)} ${f(yb + fh * 1.1)} ${f(xl - fw * 0.1)} ${f(yb + fh * 0.4)}C${f(xl + fw * 0.2)} ${f(yb)} ${f(xl + fw * 1.2)} ${f(yb + fh * 0.6)} ${f(xl + fw * 0.9)} ${f(yb + fh * 1.3)}" fill="none" stroke="#151B24" stroke-width="${f(fw * 0.07)}"/>`;
  if (night) out += `<circle cx="${f(xl + fw / 2)}" cy="${f(yt + fh * 0.55)}" r="${f(fw * 0.4)}" fill="${accent}" opacity="0.5" filter="url(#sBlur6)"/>`;
  return { z: Z, svg: out };
}

/** Fuel dispenser (for mixed forecourts). */
function fuelPump(cam, { X, Z, accent = '#E5484D' }) {
  const width = 0.95;
  const height = 1.9;
  const [xl, yb] = cam.p(X - width / 2, Z, 0);
  const [xr] = cam.p(X + width / 2, Z, 0);
  const [, yt] = cam.p(X, Z, height);
  const fw = xr - xl;
  const fh = yb - yt;
  const id = uid('fp');
  const out = `<defs>${linear(id, [[0, '#F7F8FA'], [1, '#D3D9E1']], { x1: 0, y1: 0, x2: 1, y2: 0 })}</defs>
    <ellipse cx="${f((xl + xr) / 2)}" cy="${f(yb)}" rx="${f(fw * 0.8)}" ry="${f(fw * 0.1)}" fill="#000" opacity="0.3" filter="url(#sBlur6)"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw)}" height="${f(fh)}" rx="${f(fw * 0.05)}" fill="url(#${id})"/>
    <rect x="${f(xl)}" y="${f(yt)}" width="${f(fw)}" height="${f(fh * 0.12)}" rx="${f(fw * 0.05)}" fill="${accent}"/>
    <rect x="${f(xl + fw * 0.15)}" y="${f(yt + fh * 0.18)}" width="${f(fw * 0.7)}" height="${f(fh * 0.16)}" rx="${f(fw * 0.03)}" fill="#1A2433"/>
    <rect x="${f(xl + fw * 0.2)}" y="${f(yt + fh * 0.22)}" width="${f(fw * 0.4)}" height="${f(fh * 0.03)}" fill="#7CF2B8" opacity="0.8"/>
    <rect x="${f(xl + fw * 0.08)}" y="${f(yt + fh * 0.42)}" width="${f(fw * 0.14)}" height="${f(fh * 0.2)}" rx="${f(fw * 0.04)}" fill="#2A3445"/>
    <rect x="${f(xl + fw * 0.78)}" y="${f(yt + fh * 0.42)}" width="${f(fw * 0.14)}" height="${f(fh * 0.2)}" rx="${f(fw * 0.04)}" fill="#2A3445"/>
    <rect x="${f(xl + fw * 0.3)}" y="${f(yt + fh * 0.45)}" width="${f(fw * 0.4)}" height="${f(fh * 0.25)}" rx="${f(fw * 0.03)}" fill="#E4E8EE"/>
    <rect x="${f(xl)}" y="${f(yb - fh * 0.08)}" width="${f(fw)}" height="${f(fh * 0.08)}" fill="#5A6472"/>`;
  return { z: Z, svg: out };
}

/* ------------------------------------------------------------------ */
/* Cars (seen from behind, parked nose-in)                              */
/* ------------------------------------------------------------------ */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  r = Math.round((t - r) * p + r);
  g = Math.round((t - g) * p + g);
  b = Math.round((t - b) * p + b);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Car parked nose-in, rear face at depth Zr, centred on X.
 * type: 'sedan' | 'suv' | 'van' | 'hatch'
 */
function carRear(cam, { X, Zr, color = '#D7DCE3', type = 'sedan', night = false, glass = '#1B2533', charging = null }) {
  const dims = {
    sedan: { w: 1.86, L: 4.7, belt: 0.92, roof: 1.45, cabin0: 0.75, cabin1: 3.2, glassTop: 0.08 },
    hatch: { w: 1.8, L: 4.2, belt: 0.95, roof: 1.5, cabin0: 0.25, cabin1: 3.0, glassTop: 0.08 },
    suv: { w: 1.95, L: 4.8, belt: 1.05, roof: 1.7, cabin0: 0.3, cabin1: 3.3, glassTop: 0.1 },
    van: { w: 2.0, L: 5.6, belt: 1.35, roof: 2.25, cabin0: 0.0, cabin1: 4.6, glassTop: 0.25 },
  }[type];
  const { w, L, belt, roof } = dims;
  const hw = w / 2;
  const dark = shade(color, -0.35);
  const darker = shade(color, -0.55);
  const light = shade(color, 0.25);
  const id = uid('car');
  const P = (x, z, y) => cam.p(X + x, Zr + z, y);
  let out = `<defs>${linear(`${id}b`, [[0, light], [0.5, color], [1, dark]])}
    ${linear(`${id}g`, [[0, shade(glass, 0.18)], [1, glass]])}
    ${linear(`${id}s`, [[0, color], [1, darker]], { x1: 0, y1: 0, x2: 0, y2: 1 })}</defs>`;
  // ground shadow
  out += poly([P(-hw - 0.1, -0.1, 0), P(hw + 0.1, -0.1, 0), P(hw + 0.1, L, 0), P(-hw - 0.1, L, 0)], '#000', `opacity="0.38" filter="url(#sBlur6)"`);
  // visible side
  const sx = X > 0.2 ? -hw : X < -0.2 ? hw : null;
  if (sx !== null) {
    const S = (u, y) => cam.p(X + sx, Zr + u, y);
    const c0 = dims.cabin0;
    const c1 = dims.cabin1;
    const bodySide = [S(0, 0.25), S(0, belt), S(c0 + 0.2, belt + 0.04), S(c0 + 0.55, roof), S(c1 - 0.5, roof), S(c1, belt + 0.06), S(L, belt - 0.1), S(L, 0.25)];
    if (type === 'van') bodySide.splice(2, 4, S(0, roof), S(c1 - 0.3, roof), S(c1 + 0.4, belt + 0.1));
    out += poly(bodySide, `url(#${id}s)`);
    const win =
      type === 'van'
        ? [S(c1 - 0.6, belt + 0.1), S(c1 - 0.6, roof - 0.12), S(c1 - 0.32, roof - 0.12), S(c1 + 0.3, belt + 0.12)]
        : [S(c0 + 0.35, belt + 0.08), S(c0 + 0.65, roof - 0.07), S(c1 - 0.55, roof - 0.07), S(c1 - 0.12, belt + 0.08)];
    out += poly(win, `url(#${id}g)`);
    for (const u of [0.85, L - 0.95]) {
      const ring = [];
      for (let t = 0; t < 18; t++) {
        const a = (t / 18) * Math.PI * 2;
        ring.push(S(u + Math.cos(a) * 0.34, 0.34 + Math.sin(a) * 0.34));
      }
      out += poly(ring, '#14181F');
      const rim = ring.map(([x, y], i) => {
        const c = S(u, 0.34);
        return [c[0] + (x - c[0]) * 0.58, c[1] + (y - c[1]) * 0.58 + (i ? 0 : 0)];
      });
      out += poly(rim, '#8D96A3');
    }
    // charge port + cable (on the visible side near the front)
    if (charging) {
      const port = S(L - 1.1, belt - 0.12);
      out += `<circle cx="${f(port[0])}" cy="${f(port[1])}" r="${f(cam.k(Zr + L - 1.1) * 0.06)}" fill="${charging.color}"/>`;
      const end = charging.to;
      out += `<path d="M${f(port[0])} ${f(port[1])}Q${f((port[0] + end[0]) / 2)} ${f(Math.max(port[1], end[1]) + 30)} ${f(end[0])} ${f(end[1])}" fill="none" stroke="#11161E" stroke-width="${f(cam.k(Zr + L) * 0.045)}" stroke-linecap="round"/>`;
      if (night) out += `<circle cx="${f(port[0])}" cy="${f(port[1])}" r="${f(cam.k(Zr + L) * 0.18)}" fill="${charging.color}" opacity="0.6" filter="url(#sBlur6)"/>`;
    }
  }
  // rear wheels peeking below
  for (const s of [-1, 1]) {
    out += poly([P(s * (hw - 0.05), 0.4, 0), P(s * (hw - 0.3), 0.4, 0), P(s * (hw - 0.3), 0.4, 0.32), P(s * (hw - 0.05), 0.4, 0.32)], '#0F1318');
  }
  // rear face — lower body
  const k = cam.k(Zr);
  const [cx, yb] = P(0, 0, 0);
  const bx = (x) => cx + x * k;
  const by = (y) => yb - y * k;
  const bodyD = `M${f(bx(-hw))} ${f(by(0.3))}L${f(bx(-hw))} ${f(by(belt - 0.12))}Q${f(bx(-hw))} ${f(by(belt))} ${f(bx(-hw + 0.12))} ${f(by(belt))}L${f(bx(hw - 0.12))} ${f(by(belt))}Q${f(bx(hw))} ${f(by(belt))} ${f(bx(hw))} ${f(by(belt - 0.12))}L${f(bx(hw))} ${f(by(0.3))}Q${f(bx(hw))} ${f(by(0.2))} ${f(bx(hw - 0.1))} ${f(by(0.2))}L${f(bx(-hw + 0.1))} ${f(by(0.2))}Q${f(bx(-hw))} ${f(by(0.2))} ${f(bx(-hw))} ${f(by(0.3))}Z`;
  // cabin (slightly further away → use its own scale)
  const zc = type === 'van' ? 0 : 0.55;
  const kc = cam.k(Zr + zc);
  const [ccx, cyb] = P(0, zc, 0);
  const cxp = (x) => ccx + x * kc;
  const cyp = (y) => cyb - y * kc;
  const topHalf = type === 'van' ? hw - 0.04 : hw - 0.36;
  const botHalf = type === 'van' ? hw - 0.02 : hw - 0.1;
  const cabinD = `M${f(cxp(-botHalf))} ${f(cyp(belt))}L${f(cxp(-topHalf))} ${f(cyp(roof - 0.08))}Q${f(cxp(-topHalf + 0.04))} ${f(cyp(roof))} ${f(cxp(-topHalf + 0.2))} ${f(cyp(roof))}L${f(cxp(topHalf - 0.2))} ${f(cyp(roof))}Q${f(cxp(topHalf - 0.04))} ${f(cyp(roof))} ${f(cxp(topHalf))} ${f(cyp(roof - 0.08))}L${f(cxp(botHalf))} ${f(cyp(belt))}Z`;
  out += `<path d="${cabinD}" fill="url(#${id}b)"/>`;
  // rear glass
  const gTop = roof - dims.glassTop - 0.04;
  const gBot = belt + 0.07;
  const gi = type === 'van' ? 0.12 : 0.1;
  if (type === 'van') {
    out += `<rect x="${f(cxp(-hw + gi + 0.05))}" y="${f(cyp(gTop))}" width="${f((hw - gi - 0.1) * kc)}" height="${f((gTop - gBot - 0.1) * kc * 0.55)}" rx="${f(0.05 * kc)}" fill="url(#${id}g)"/>
      <rect x="${f(cxp(0.05))}" y="${f(cyp(gTop))}" width="${f((hw - gi - 0.1) * kc)}" height="${f((gTop - gBot - 0.1) * kc * 0.55)}" rx="${f(0.05 * kc)}" fill="url(#${id}g)"/>
      <rect x="${f(cxp(-0.012))}" y="${f(cyp(roof))}" width="${f(0.024 * kc)}" height="${f((roof - 0.2) * kc)}" fill="${darker}"/>`;
  } else {
    const t = topHalf - gi;
    const b = botHalf - gi - 0.06;
    out += `<path d="M${f(cxp(-b))} ${f(cyp(gBot))}L${f(cxp(-t))} ${f(cyp(gTop))}L${f(cxp(t))} ${f(cyp(gTop))}L${f(cxp(b))} ${f(cyp(gBot))}Z" fill="url(#${id}g)"/>
      <path d="M${f(cxp(-t * 0.6))} ${f(cyp(gTop))}L${f(cxp(-t * 0.2))} ${f(cyp(gTop))}L${f(cxp(-b * 0.5))} ${f(cyp(gBot))}L${f(cxp(-b * 0.9))} ${f(cyp(gBot))}Z" fill="#fff" opacity="0.08"/>`;
  }
  out += `<path d="${bodyD}" fill="url(#${id}b)"/>`;
  // shoulder highlight
  out += `<rect x="${f(bx(-hw + 0.1))}" y="${f(by(belt) + 0.02 * k)}" width="${f((w - 0.2) * k)}" height="${f(0.04 * k)}" rx="${f(0.02 * k)}" fill="#fff" opacity="0.25"/>`;
  // light bar
  const tlY = belt - 0.2;
  const tl = type === 'van' ? '#C92A2A' : '#D8262E';
  if (type === 'van') {
    for (const s of [-1, 1]) out += `<rect x="${f(bx(s > 0 ? hw - 0.16 : -hw + 0.04))}" y="${f(by(belt + 0.2))}" width="${f(0.12 * k)}" height="${f(0.5 * k)}" rx="${f(0.04 * k)}" fill="${tl}"/>`;
  } else {
    out += `<rect x="${f(bx(-hw + 0.05))}" y="${f(by(tlY + 0.07))}" width="${f((w - 0.1) * k)}" height="${f(0.07 * k)}" rx="${f(0.035 * k)}" fill="${tl}"/>`;
    for (const s of [-1, 1]) out += `<rect x="${f(bx(s > 0 ? hw - 0.38 : -hw + 0.05))}" y="${f(by(tlY + 0.1))}" width="${f(0.33 * k)}" height="${f(0.13 * k)}" rx="${f(0.05 * k)}" fill="${tl}"/>`;
  }
  if (night) {
    out += `<rect x="${f(bx(-hw - 0.1))}" y="${f(by(tlY + 0.2))}" width="${f((w + 0.2) * k)}" height="${f(0.3 * k)}" fill="#FF2A3A" opacity="0.35" filter="url(#sBlur6)"/>`;
  }
  // plate + bumper
  out += `<rect x="${f(bx(-0.26))}" y="${f(by(0.58))}" width="${f(0.52 * k)}" height="${f(0.13 * k)}" rx="${f(0.02 * k)}" fill="#E9EDF2"/>
    <rect x="${f(bx(-0.22))}" y="${f(by(0.535))}" width="${f(0.44 * k)}" height="${f(0.035 * k)}" fill="#2A3240" opacity="0.6"/>
    <rect x="${f(bx(-hw + 0.03))}" y="${f(by(0.34))}" width="${f((w - 0.06) * k)}" height="${f(0.14 * k)}" rx="${f(0.06 * k)}" fill="#1B2028"/>`;
  return { z: Zr, svg: out };
}

/** Side-view car driving on a road (for roadside scenes). */
function carSide(x, y, len, { color = '#E5484D', dir = 1, night = false } = {}) {
  const s = len / 460;
  const id = uid('cs');
  const tx = dir > 0 ? `translate(${f(x)} ${f(y)}) scale(${f(s)})` : `translate(${f(x + len)} ${f(y)}) scale(${f(-s)} ${f(s)})`;
  return `<defs>${linear(`${id}`, [[0, shade(color, 0.25)], [1, shade(color, -0.3)]])}</defs>
  <g transform="${tx}">
    <ellipse cx="230" cy="2" rx="240" ry="14" fill="#000" opacity="0.35"/>
    <path d="M10 -40C10 -70 30 -84 70 -88L140 -94C170 -126 210 -140 260 -140H300C340 -140 370 -122 400 -96L440 -88C456 -84 462 -70 460 -46L456 -24H8Z" fill="url(#${id})"/>
    <path d="M160 -96C186 -122 214 -130 254 -130H296C326 -130 350 -118 372 -98Z" fill="#1B2533"/>
    <rect x="258" y="-131" width="8" height="36" fill="${shade(color, -0.2)}"/>
    <path d="M440 -80H458V-66H446Z" fill="#FFE9B0"/>
    <path d="M10 -70H24V-56H10Z" fill="#D8262E"/>
    <circle cx="100" cy="-24" r="36" fill="#14181F"/><circle cx="100" cy="-24" r="20" fill="#8D96A3"/>
    <circle cx="370" cy="-24" r="36" fill="#14181F"/><circle cx="370" cy="-24" r="20" fill="#8D96A3"/>
    <path d="M60 -80H420" stroke="#fff" stroke-opacity="0.25" stroke-width="4"/>
    ${night ? `<path d="M458 -74L760 -110V-30Z" fill="#FFF1C4" opacity="0.18" filter="url(#sBlur12)"/>` : ''}
  </g>`;
}

/* ------------------------------------------------------------------ */
/* Canopy                                                               */
/* ------------------------------------------------------------------ */
function canopy(cam, { X0, X1, Z0, Z1, Y = 4.6, thick = 0.7, fascia = '#0A1628', accent = '#00C27A', under = '#C9D1DB', lights = true, night = false, columns = [] }) {
  const id = uid('cn');
  let back = '';
  for (const cx of columns) {
    const zc = (Z0 + Z1) / 2 + 0.5;
    const [xl, yb] = cam.p(cx - 0.18, zc, 0);
    const [xr] = cam.p(cx + 0.18, zc, 0);
    const [, yt] = cam.p(cx, zc, Y);
    back += `<rect x="${f(xl)}" y="${f(yt)}" width="${f(xr - xl)}" height="${f(yb - yt)}" fill="${shade(under, -0.25)}"/><rect x="${f(xl)}" y="${f(yt)}" width="${f((xr - xl) * 0.4)}" height="${f(yb - yt)}" fill="#fff" opacity="0.15"/>`;
  }
  const underside = poly([cam.p(X0, Z0, Y), cam.p(X1, Z0, Y), cam.p(X1, Z1, Y), cam.p(X0, Z1, Y)], `url(#${id}u)`);
  let lightEls = '';
  if (lights) {
    for (let zi = 0; zi < 3; zi++) {
      const z = Z0 + ((zi + 0.6) / 3.2) * (Z1 - Z0);
      for (let xi = 0; xi < 7; xi++) {
        const x = X0 + ((xi + 0.5) / 7) * (X1 - X0);
        const q = [cam.p(x - 0.7, z - 0.15, Y - 0.01), cam.p(x + 0.7, z - 0.15, Y - 0.01), cam.p(x + 0.7, z + 0.15, Y - 0.01), cam.p(x - 0.7, z + 0.15, Y - 0.01)];
        lightEls += poly(q, '#FFFDF5');
        if (night) lightEls += poly(q, '#FFF6D6', 'opacity="0.8" filter="url(#sBlur6)"');
      }
    }
  }
  const [fx0, fyb] = cam.p(X0, Z0, Y);
  const [fx1] = cam.p(X1, Z0, Y);
  const [, fyt] = cam.p(X0, Z0, Y + thick);
  const k = cam.k(Z0);
  const front = `<rect x="${f(fx0)}" y="${f(fyt)}" width="${f(fx1 - fx0)}" height="${f(fyb - fyt)}" fill="${fascia}"/>
    <rect x="${f(fx0)}" y="${f(fyb - 0.12 * k)}" width="${f(fx1 - fx0)}" height="${f(0.12 * k)}" fill="${accent}"/>
    ${night ? `<rect x="${f(fx0)}" y="${f(fyb - 0.2 * k)}" width="${f(fx1 - fx0)}" height="${f(0.3 * k)}" fill="${accent}" opacity="0.6" filter="url(#sBlur12)"/>` : ''}`;
  const signW = 3.6 * k;
  const sx = (fx0 + fx1) / 2 - signW / 2;
  const sign = `<rect x="${f(sx)}" y="${f(fyt + (fyb - fyt) * 0.18)}" width="${f(signW)}" height="${f((fyb - fyt) * 0.5)}" rx="${f(0.1 * k)}" fill="${accent}"/>
    ${boltGlyph(sx + 0.4 * k, fyt + (fyb - fyt) * 0.43, (fyb - fyt) * 0.36, '#fff')}
    <rect x="${f(sx + 0.8 * k)}" y="${f(fyt + (fyb - fyt) * 0.37)}" width="${f(signW - 1.1 * k)}" height="${f((fyb - fyt) * 0.12)}" rx="${f(0.05 * k)}" fill="#fff"/>`;
  const defs = `<defs>${linear(`${id}u`, [[0, shade(under, 0.08)], [1, shade(under, -0.18)]])}</defs>`;
  // ground light pools
  let pools = '';
  if (night) {
    for (let xi = 0; xi < 4; xi++) {
      const x = X0 + ((xi + 0.5) / 4) * (X1 - X0);
      const [px, py] = cam.p(x, (Z0 + Z1) / 2, 0);
      pools += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(cam.k((Z0 + Z1) / 2) * 2.4)}" ry="${f(cam.k((Z0 + Z1) / 2) * 0.7)}" fill="#FFF1C8" opacity="0.16" filter="url(#sBlur12)"/>`;
    }
  }
  return { back: defs + back, top: underside + lightEls + front + sign, pools };
}

/* ------------------------------------------------------------------ */
/* Indoor (basement / multi-storey)                                    */
/* ------------------------------------------------------------------ */
function indoor(cam, { Zw = 26, ceilY = 2.9, wall = '#8A939E', ceiling = '#5B636E', floor = ['#7D8590', '#4A515B'], X0 = -9, X1 = 9, accentStripe = '#F5A524' }) {
  const id = uid('in');
  const [wx0, wy0] = cam.p(X0, Zw, 0);
  const [wx1] = cam.p(X1, Zw, 0);
  const [, wyT] = cam.p(X0, Zw, ceilY);
  let out = `<defs>${linear(`${id}f`, [[0, floor[0]], [1, floor[1]]])}${linear(`${id}c`, [[0, shade(ceiling, -0.35)], [1, ceiling]])}${linear(`${id}w`, [[0, shade(wall, 0.05)], [1, shade(wall, -0.1)]])}</defs>
    <rect width="${W}" height="${H}" fill="url(#${id}f)"/>
    ${poly([[0, 0], [W, 0], [wx1, wyT], [wx0, wyT]], `url(#${id}c)`)}
    ${poly([[0, 0], [wx0, wyT], [wx0, wy0], [0, H * 0.75]], shade(wall, -0.18))}
    ${poly([[W, 0], [wx1, wyT], [wx1, wy0], [W, H * 0.75]], shade(wall, -0.22))}
    <rect x="${f(wx0)}" y="${f(wyT)}" width="${f(wx1 - wx0)}" height="${f(wy0 - wyT)}" fill="url(#${id}w)"/>`;
  // painted stripe on back wall
  const [, sy0] = cam.p(0, Zw, 0.9);
  const [, sy1] = cam.p(0, Zw, 1.15);
  out += `<rect x="${f(wx0)}" y="${f(sy1)}" width="${f(wx1 - wx0)}" height="${f(sy0 - sy1)}" fill="${accentStripe}" opacity="0.85"/>`;
  // ceiling beams + tube lights
  for (let z = 4; z < Zw; z += 3.2) {
    const a = cam.p(X0 - 6, z, ceilY);
    const b = cam.p(X1 + 6, z, ceilY);
    const c = cam.p(X1 + 6, z, ceilY - 0.35);
    const d = cam.p(X0 - 6, z, ceilY - 0.35);
    out += poly([a, b, c, d], shade(ceiling, -0.12));
    for (const x of [-3.2, 3.2]) {
      const q = [cam.p(x - 0.9, z + 1.5, ceilY - 0.06), cam.p(x + 0.9, z + 1.5, ceilY - 0.06), cam.p(x + 0.9, z + 1.62, ceilY - 0.06), cam.p(x - 0.9, z + 1.62, ceilY - 0.06)];
      out += poly(q, '#F4FBFF') + poly(q, '#DDF3FF', 'opacity="0.9" filter="url(#sBlur6)"');
    }
  }
  return out;
}

function pillar(cam, { X, Z, ceilY = 2.9, color = '#9AA3AE', band = '#F5A524' }) {
  const wdt = 0.5;
  const [xl, yb] = cam.p(X - wdt / 2, Z, 0);
  const [xr] = cam.p(X + wdt / 2, Z, 0);
  const [, yt] = cam.p(X, Z, ceilY);
  const k = cam.k(Z);
  const sx = X > 0 ? X - wdt / 2 : X + wdt / 2;
  const side = poly([cam.p(sx, Z, 0), cam.p(sx, Z + wdt, 0), cam.p(sx, Z + wdt, ceilY), cam.p(sx, Z, ceilY)], shade(color, -0.3));
  return {
    z: Z,
    svg: `${side}<rect x="${f(xl)}" y="${f(Math.min(yt, -10))}" width="${f(xr - xl)}" height="${f(yb - Math.min(yt, -10))}" fill="${color}"/>
    <rect x="${f(xl)}" y="${f(yb - 1.0 * k)}" width="${f(xr - xl)}" height="${f(0.5 * k)}" fill="${band}"/>
    <rect x="${f(xl)}" y="${f(yb - 0.5 * k)}" width="${f(xr - xl)}" height="${f(0.5 * k)}" fill="#1E2530"/>
    <rect x="${f(xl + (xr - xl) * 0.3)}" y="${f(yt + 0.9 * k)}" width="${f((xr - xl) * 0.4)}" height="${f(0.4 * k)}" fill="#fff" opacity="0.9"/>
    ${boltGlyph((xl + xr) / 2, yt + 1.1 * k, 0.3 * k, '#00A366')}`,
  };
}

/* ------------------------------------------------------------------ */
/* Post-processing overlays                                            */
/* ------------------------------------------------------------------ */
function finish({ tone, vignette = 0.38, grain = 0.06, seed = 1 }) {
  const id = uid('fx');
  let out = '';
  if (tone) out += `<rect width="${W}" height="${H}" fill="${tone.color}" opacity="${tone.opacity}" style="mix-blend-mode:multiply"/>`;
  out += `<defs>${radial(`${id}v`, [[0.55, '#000', 0], [1, '#000', vignette]], { cx: 0.5, cy: 0.5, r: 0.75 })}
    <filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter></defs>
    <rect width="${W}" height="${H}" fill="url(#${id}v)"/>`;
  if (grain > 0) out += `<rect width="${W}" height="${H}" filter="url(#${id}n)" opacity="${grain}" style="mix-blend-mode:overlay"/>`;
  return out;
}

const sceneDefs = `<filter id="sBlur6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="sBlur12" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="sBlur3" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>`;

/** Sorts depth-tagged items far → near and concatenates. */
const byDepth = (items) => items.sort((a, b) => b.z - a.z).map((i) => i.svg).join('');

/** Mirror reflection of a group on a wet floor. */
function reflect(svg, groundY, opacity = 0.28) {
  return `<g transform="translate(0 ${f(groundY * 2)}) scale(1 -1)" opacity="${opacity}" filter="url(#sBlur3)">${svg}</g>`;
}

/* ------------------------------------------------------------------ */
/* Bay layout helper                                                   */
/* ------------------------------------------------------------------ */
/**
 * Builds a row of bays with chargers on islands between pairs of bays and cars in some bays.
 */
function bayRow(cam, { zc = 13, bayW = 2.7, xStart = -8.1, bays = 6, chargerEvery = 2, chargerOffset = 1, accent, style = 'light', night = false, cars = {}, kind = 'dc', evColor, lineColor, accentFor }) {
  const items = [];
  const xs = [];
  for (let i = 0; i <= bays; i++) xs.push(xStart + i * bayW);
  const zFront = zc - 5.6;
  const markings = bayLines(cam, { xs, zBack: zc - 0.25, zFront, ev: Object.keys(cars).length < bays ? [...Array(bays).keys()].filter((i) => !cars[i]) : [], evColor: evColor ?? accent, color: lineColor });
  const island = kerb(cam, { X0: xs[0] - 0.6, X1: xs[xs.length - 1] + 0.6, Z0: zc - 0.25, Z1: zc + 1.4 });
  const chargerPos = [];
  for (let i = chargerOffset; i < xs.length - 1; i += chargerEvery) chargerPos.push(xs[i]);
  for (const x of chargerPos) {
    const a = accentFor ? accentFor(x) : accent;
    if (kind === 'dc') items.push(dcCharger(cam, { X: x, Z: zc + 0.15, accent: a, style, night }));
    else items.push(acPost(cam, { X: x, Z: zc + 0.15, accent: a, style, night }));
  }
  for (const [iStr, car] of Object.entries(cars)) {
    const i = Number(iStr);
    const cx = (xs[i] + xs[i + 1]) / 2 + (car.dx ?? 0);
    const L = car.type === 'van' ? 5.6 : car.type === 'hatch' ? 4.2 : car.type === 'suv' ? 4.8 : 4.7;
    const Zr = zc - 0.55 - L;
    const nearest = chargerPos.reduce((b, x) => (Math.abs(x - cx) < Math.abs(b - cx) ? x : b), chargerPos[0] ?? cx);
    const to = cam.p(nearest + (nearest > cx ? -0.2 : 0.2), zc + 0.15, 1.0);
    items.push(carRear(cam, { X: cx, Zr, color: car.color, type: car.type ?? 'sedan', night, charging: car.charging ? { color: car.charging, to } : null }));
  }
  return { markings, island, items, xs };
}

/* ------------------------------------------------------------------ */
/* The 12 scenes                                                        */
/* ------------------------------------------------------------------ */
export const SCENES = {
  // 01 — Highway plaza canopy, bright day, volt-green network
  'station-01': () => {
    const rand = rng(101);
    const cam = camera({ hY: 400 });
    const night = false;
    const cn = canopy(cam, { X0: -11, X1: 11, Z0: 8.6, Z1: 17, accent: '#00C27A', fascia: '#0A1628', under: '#DDE3EA', columns: [-8.1, 0, 8.1] });
    const row = bayRow(cam, { zc: 14, accent: '#00C27A', cars: { 0: { color: '#E9ECF0', type: 'suv', charging: '#00C27A' }, 2: { color: '#1E3A66', charging: '#00C27A' }, 5: { color: '#B21F2D', type: 'hatch', charging: '#00C27A' } }, night });
    return [
      sky('day', rand, cam.hY),
      mountains(cam, rand, { colors: ['#9DB2CF', '#86A0C2'], height: 70, peaks: 5 }),
      treeline(cam, rand, { y: cam.hY + 16, color: '#3F7D58', color2: '#4E9467', size: 22, count: 40 }),
      ground(cam, { top: '#8A939D', bottom: '#4B535C', y0: cam.hY + 14 }),
      row.markings,
      cn.back,
      row.island,
      byDepth(row.items),
      cn.top,
      finish({ tone: SKIES.day.tone, seed: 1 }),
    ];
  },

  // 02 — Mall basement parking, wall boxes, blue network
  'station-02': () => {
    const rand = rng(202);
    const cam = camera({ hY: 380, height: 1.5 });
    const items = [];
    for (const x of [-6.5, -2.2, 2.2, 6.5]) items.push(wallbox(cam, { X: x, Z: 25.8, accent: '#1E6BFF', night: true }));
    for (const z of [9, 18]) for (const x of [-4.4, 4.4]) items.push(pillar(cam, { X: x, Z: z }));
    const xs = [-8.8, -6.2, -3.6, -1, 1.6, 4.2, 6.8, 9.4].map((x) => x - 0.3);
    const cars = [
      carRear(cam, { X: (xs[1] + xs[2]) / 2, Zr: 20.6, color: '#5E6672', type: 'sedan' }),
      carRear(cam, { X: (xs[4] + xs[5]) / 2, Zr: 20.8, color: '#F1F3F5', type: 'hatch', charging: { color: '#1E6BFF', to: cam.p(2.2, 25.8, 1.1) } }),
      carRear(cam, { X: (xs[6] + xs[7]) / 2 + 0.3, Zr: 20.4, color: '#22344F', type: 'suv' }),
    ];
    items.push(...cars);
    return [
      indoor(cam, { Zw: 26, wall: '#A8B0BA', ceiling: '#6A727D', accentStripe: '#1E6BFF' }),
      bayLines(cam, { xs, zBack: 25.8, zFront: 20, ev: [0, 2, 3, 5], evColor: '#1E6BFF', color: '#F2F4F6' }),
      byDepth(items),
      reflect(byDepth(cars.map((c) => ({ ...c }))), cam.p(0, 21.5)[1], 0.12),
      finish({ tone: { color: '#6E86A8', opacity: 0.12 }, vignette: 0.5, seed: 2 }),
    ];
  },

  // 03 — Roadside DC fast charger at dusk
  'station-03': () => {
    const rand = rng(303);
    const cam = camera({ hY: 470, focal: 1100 });
    const night = true;
    const items = [dcCharger(cam, { X: -1.4, Z: 9, accent: '#F5A524', style: 'dark', night }), dcCharger(cam, { X: 1.4, Z: 9, accent: '#F5A524', style: 'dark', night })];
    items.push(carRear(cam, { X: 3.0, Zr: 3.9, color: '#C9CED6', type: 'suv', night, charging: { color: '#F5A524', to: cam.p(1.6, 9, 1) } }));
    return [
      sky('dusk', rand, cam.hY),
      mountains(cam, rand, { colors: ['#3E3A6E', '#2B2A55'], height: 150, peaks: 4 }),
      `<rect x="0" y="${cam.hY + 6}" width="${W}" height="30" fill="#1F2244"/>`,
      ...[...Array(9).keys()].map((i) => pine(40 + i * 140 + rand() * 40, cam.hY + 30, 70 + rand() * 50, '#1A1F3D', '#151832')),
      ground(cam, { top: '#3A3D55', bottom: '#15182A', y0: cam.hY + 28 }),
      // road with dashed centre line
      poly([[0, cam.hY + 60], [W, cam.hY + 60], [W, cam.hY + 120], [0, cam.hY + 120]], '#24263A'),
      [...Array(10).keys()].map((i) => `<rect x="${i * 130 + 20}" y="${cam.hY + 88}" width="70" height="5" fill="#F5D27A" opacity="0.7"/>`).join(''),
      carSide(780, cam.hY + 118, 220, { color: '#2F6FE0', dir: -1, night: true }),
      kerb(cam, { X0: -3, X1: 3, Z0: 8.5, Z1: 10.5, top: '#565A70', face: '#3B3E52' }),
      byDepth(items),
      finish({ tone: SKIES.dusk.tone, vignette: 0.45, seed: 3 }),
    ];
  },

  // 04 — Office campus parking, AC posts, daytime
  'station-04': () => {
    const rand = rng(404);
    const cam = camera({ hY: 420 });
    const row = bayRow(cam, { zc: 12.5, kind: 'ac', bays: 7, xStart: -9.45, chargerEvery: 1, chargerOffset: 1, accent: '#1E6BFF', cars: { 1: { color: '#F4F5F7', charging: '#1E6BFF' }, 2: { color: '#5A6371', type: 'suv' }, 4: { color: '#0E4D92', type: 'hatch', charging: '#1E6BFF' }, 6: { color: '#E7E3DA', charging: '#1E6BFF' } } });
    return [
      sky('day', rand, cam.hY),
      facade(cam, rand, { X0: -40, X1: 22, Z: 60, height: 26, wall: '#C8D3E0', wall2: '#AEBCCD', glass: '#3C6A9E', kind: 'office', sign: { bg: '#0A1628', fg: '#fff', pos: 0.2 } }),
      facade(cam, rand, { X0: 22, X1: 46, Z: 70, height: 18, wall: '#DCE3EB', wall2: '#C5CFDB', glass: '#4C7AAE', kind: 'office' }),
      treeline(cam, rand, { y: cam.hY + 30, color: '#3A7D55', color2: '#4C9366', size: 26, count: 30 }),
      ground(cam, { top: '#8B939C', bottom: '#4E565F', y0: cam.hY + 26 }),
      row.markings,
      row.island,
      roundTree(cam.p(-12, 14)[0], cam.p(-12, 14)[1], 330, {}),
      roundTree(cam.p(11.5, 15)[0], cam.p(11.5, 15)[1], 300, { leaf: '#3E8F5E', leaf2: '#2E774B' }),
      byDepth(row.items),
      finish({ tone: null, seed: 4 }),
    ];
  },

  // 05 — Residential community parking, evening, AC posts
  'station-05': () => {
    const rand = rng(505);
    const cam = camera({ hY: 430 });
    const night = true;
    const row = bayRow(cam, { zc: 12, kind: 'ac', bays: 5, xStart: -6.75, chargerEvery: 1, chargerOffset: 1, accent: '#14B8A6', night, style: 'dark', cars: { 0: { color: '#C2C7CF', type: 'hatch', charging: '#14B8A6' }, 3: { color: '#7A1E2A', type: 'suv', charging: '#14B8A6' } } });
    return [
      sky('sunset', rand, cam.hY),
      facade(cam, rand, { X0: -30, X1: 30, Z: 40, height: 7, kind: 'house', lit: true }),
      treeline(cam, rand, { y: cam.hY + 42, color: '#24384A', color2: '#2E4A5C', size: 20, count: 34 }),
      ground(cam, { top: '#4A4F5E', bottom: '#20232E', y0: cam.hY + 40 }),
      row.markings,
      row.island,
      byDepth(row.items),
      finish({ tone: { color: '#2D2450', opacity: 0.3 }, vignette: 0.45, seed: 5 }),
    ];
  },

  // 06 — Fleet depot with electric vans, overcast
  'station-06': () => {
    const rand = rng(606);
    const cam = camera({ hY: 400, height: 1.7 });
    const row = bayRow(cam, { zc: 15, bays: 6, bayW: 3, xStart: -9, accent: '#F5A524', style: 'dark', cars: { 0: { color: '#F3F4F6', type: 'van', charging: '#F5A524' }, 1: { color: '#F3F4F6', type: 'van', charging: '#F5A524' }, 3: { color: '#F3F4F6', type: 'van', charging: '#F5A524' }, 4: { color: '#E9EBEE', type: 'van' } } });
    // depot hall
    const hall = facade(cam, rand, { X0: -24, X1: 24, Z: 34, height: 9, wall: '#9AA6B4', wall2: '#7E8B9A', kind: 'store', glass: '#3D4C60', sign: { bg: '#F5A524', fg: '#0A1628', pos: 0.75 } });
    return [
      sky('overcast', rand, cam.hY),
      skyline(cam, rand, { baseY: cam.hY + 12, color: '#8E9AA9', color2: '#9FAAB8', maxH: 120, minH: 40 }),
      hall,
      ground(cam, { top: '#7E868F', bottom: '#40464E', y0: cam.hY + 46 }),
      row.markings,
      row.island,
      byDepth(row.items),
      finish({ tone: SKIES.overcast.tone, seed: 6 }),
    ];
  },

  // 07 — Fuel forecourt with EV chargers, morning
  'station-07': () => {
    const rand = rng(707);
    const cam = camera({ hY: 420 });
    const cn = canopy(cam, { X0: -12, X1: 12, Z0: 9, Z1: 19, accent: '#E5484D', fascia: '#FFFFFF', under: '#E6EAEF', columns: [-6, 6] });
    const items = [
      fuelPump(cam, { X: -6, Z: 16, accent: '#E5484D' }),
      fuelPump(cam, { X: 6, Z: 16, accent: '#E5484D' }),
      dcCharger(cam, { X: -1.6, Z: 15.2, accent: '#00C27A' }),
      dcCharger(cam, { X: 1.6, Z: 15.2, accent: '#00C27A' }),
      carRear(cam, { X: -3.6, Zr: 10.6, color: '#2B3442', type: 'suv' }),
      carRear(cam, { X: 0, Zr: 10, color: '#EDEFF2', type: 'sedan', charging: { color: '#00C27A', to: cam.p(1.3, 15.2, 1.0) } }),
    ];
    return [
      sky('morning', rand, cam.hY),
      treeline(cam, rand, { y: cam.hY + 20, color: '#4A7F5C', color2: '#5C9670', size: 24, count: 36 }),
      facade(cam, rand, { X0: 10, X1: 26, Z: 36, height: 5, wall: '#F1EEE8', wall2: '#DAD5CC', kind: 'store', glass: '#3B5878', sign: { bg: '#E5484D', fg: '#fff', pos: 0.5 } }),
      ground(cam, { top: '#9AA2AB', bottom: '#5A626B', y0: cam.hY + 18 }),
      cn.back,
      kerb(cam, { X0: -8, X1: 8, Z0: 14.8, Z1: 17, top: '#C4CBD3', face: '#98A2AE' }),
      byDepth(items),
      cn.top,
      finish({ tone: SKIES.morning.tone, seed: 7 }),
    ];
  },

  // 08 — Night city charging hub, wet ground with reflections
  'station-08': () => {
    const rand = rng(808);
    const cam = camera({ hY: 420 });
    const night = true;
    const accents = ['#7C5CFF', '#00C27A', '#7C5CFF', '#00C27A'];
    const row = bayRow(cam, { zc: 13, accent: '#7C5CFF', style: 'dark', night, accentFor: (x) => accents[Math.abs(Math.round(x / 5.4)) % accents.length], cars: { 1: { color: '#E8EAEE', charging: '#7C5CFF' }, 4: { color: '#2A2F3A', type: 'suv', charging: '#00C27A' } } });
    const groundY = cam.p(0, 13.2)[1];
    const chargersSvg = byDepth(row.items);
    return [
      sky('night', rand, cam.hY),
      skyline(cam, rand, { baseY: cam.hY + 22, color: '#101B33', color2: '#16243F', maxH: 300, minH: 90, lit: true, litColor: '#FFD27A' }),
      ground(cam, { top: '#1B2337', bottom: '#080C16', y0: cam.hY + 20 }),
      reflect(chargersSvg, groundY, 0.32),
      row.markings.replaceAll('opacity="0.85"', 'opacity="0.35"'),
      row.island,
      chargersSvg,
      finish({ tone: SKIES.night.tone, vignette: 0.5, seed: 8 }),
      // neon glow streaks on the wet ground (after tone so they stay bright)
      `<rect x="0" y="${f(groundY + 10)}" width="${W}" height="60" fill="#7C5CFF" opacity="0.08" filter="url(#sBlur12)"/>`,
    ];
  },

  // 09 — Mountain rest stop, morning, snow peaks + pines
  'station-09': () => {
    const rand = rng(909);
    const cam = camera({ hY: 450, focal: 1050 });
    const items = [dcCharger(cam, { X: -0.9, Z: 10.5, accent: '#00C27A' }), dcCharger(cam, { X: 0.9, Z: 10.5, accent: '#00C27A' })];
    items.push(carRear(cam, { X: -2.6, Zr: 5.4, color: '#2E5E4E', type: 'suv', charging: { color: '#00C27A', to: cam.p(-1.1, 10.5, 1) } }));
    return [
      sky('morning', rand, cam.hY),
      mountains(cam, rand, { colors: ['#8DA2C2', '#6F88AE'], height: 260, peaks: 4, snow: true }),
      ...[...Array(14).keys()].map((i) => pine(i * 92 + rand() * 30, cam.hY + 40, 90 + rand() * 80, i % 2 ? '#2C5B45' : '#244D3B')),
      ground(cam, { top: '#7D8792', bottom: '#454D57', y0: cam.hY + 36 }),
      kerb(cam, { X0: -2.2, X1: 2.2, Z0: 10.2, Z1: 12, top: '#BCC4CC', face: '#8F99A5' }),
      pine(cam.p(-6.5, 14)[0], cam.p(-6.5, 14)[1], 300, '#1F4D3A'),
      pine(cam.p(5.5, 12)[0], cam.p(5.5, 12)[1], 360, '#24563F'),
      byDepth(items),
      finish({ tone: SKIES.morning.tone, seed: 9 }),
    ];
  },

  // 10 — Resort / hotel at sunset with palms
  'station-10': () => {
    const rand = rng(1010);
    const cam = camera({ hY: 430 });
    const night = false;
    const row = bayRow(cam, { zc: 13, bays: 5, xStart: -6.75, kind: 'ac', chargerEvery: 1, chargerOffset: 1, accent: '#E5489A', night, cars: { 1: { color: '#F2EEE6', charging: '#E5489A' }, 3: { color: '#121820', type: 'suv' } } });
    return [
      sky('sunset', rand, cam.hY),
      facade(cam, rand, { X0: -26, X1: 26, Z: 48, height: 14, wall: '#F1D9C0', wall2: '#D9B996', kind: 'hotel', lit: true, sign: { bg: '#0A1628', fg: '#F7C07A', pos: 0.5 } }),
      ...[-11, -7, 7.5, 11].map((x) => palmTree(cam.p(x, 30)[0], cam.p(x, 30)[1], 260 + rand() * 60, { leaf: '#1F4A3E', trunk: '#4D3A33' })),
      ground(cam, { top: '#7A6E73', bottom: '#3A3340', y0: cam.hY + 33 }),
      row.markings,
      row.island,
      byDepth(row.items),
      palmTree(cam.p(-8.5, 10)[0], cam.p(-8.5, 10)[1], 520, { leaf: '#173A31', trunk: '#3E2F2A' }),
      finish({ tone: SKIES.sunset.tone, seed: 10 }),
    ];
  },

  // 11 — Rooftop parking deck with city skyline, bright day
  'station-11': () => {
    const rand = rng(1111);
    const cam = camera({ hY: 470 });
    const row = bayRow(cam, { zc: 12.5, bays: 6, accent: '#1E6BFF', style: 'light', cars: { 0: { color: '#B9C0CA', type: 'sedan', charging: '#1E6BFF' }, 3: { color: '#D6452E', type: 'hatch', charging: '#1E6BFF' }, 4: { color: '#F4F5F7', type: 'suv' } } });
    const [px0, py0] = cam.p(-30, 18, 0);
    const [, pyt] = cam.p(-30, 18, 1.1);
    return [
      sky('day', rand, cam.hY),
      skyline(cam, rand, { baseY: cam.hY + 8, color: '#7E95B6', color2: '#93A8C6', maxH: 340, minH: 120, windows: true }),
      skyline(cam, rand, { baseY: cam.hY + 30, color: '#5F789C', color2: '#6E87AB', maxH: 200, minH: 60, windows: true }),
      ground(cam, { top: '#A2A9B1', bottom: '#5B626B', y0: py0 - 2 }),
      `<rect x="0" y="${f(pyt)}" width="${W}" height="${f(py0 - pyt)}" fill="#C7CDD4"/><rect x="0" y="${f(pyt)}" width="${W}" height="6" fill="#E3E7EB"/>`,
      row.markings,
      row.island,
      byDepth(row.items),
      finish({ tone: null, seed: 11 }),
      void px0,
    ];
  },

  // 12 — Supermarket parking at dusk, lit storefront
  'station-12': () => {
    const rand = rng(1212);
    const cam = camera({ hY: 420 });
    const night = true;
    const row = bayRow(cam, { zc: 13.5, bays: 6, accent: '#00C27A', style: 'dark', night, cars: { 1: { color: '#3D5A80', type: 'hatch', charging: '#00C27A' }, 2: { color: '#D9DDE3', charging: '#00C27A' }, 5: { color: '#8C1D24', type: 'suv' } } });
    return [
      sky('dusk', rand, cam.hY),
      facade(cam, rand, { X0: -34, X1: 34, Z: 42, height: 8, wall: '#CFC8BE', wall2: '#A89E92', kind: 'store', lit: true, sign: { bg: '#00C27A', fg: '#fff', pos: 0.3 } }),
      ground(cam, { top: '#4C4E5E', bottom: '#1C1E2A', y0: cam.hY + 30 }),
      ...[-14, 14].map((x) => {
        const [lx, ly] = cam.p(x, 20, 0);
        const [, lt] = cam.p(x, 20, 6);
        return `<rect x="${f(lx - 2)}" y="${f(lt)}" width="4" height="${f(ly - lt)}" fill="#2A2D3A"/><rect x="${f(lx - 18)}" y="${f(lt - 4)}" width="36" height="7" rx="3" fill="#FFF3D0"/><ellipse cx="${f(lx)}" cy="${f(lt + 4)}" rx="40" ry="18" fill="#FFE3A0" opacity="0.5" filter="url(#sBlur12)"/>`;
      }),
      row.markings,
      row.island,
      byDepth(row.items),
      finish({ tone: SKIES.dusk.tone, vignette: 0.45, seed: 12 }),
    ];
  },
};

export function buildScene(name) {
  const parts = SCENES[name]().filter((p) => typeof p === 'string');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs>${sceneDefs}</defs>${parts.join('\n')}</svg>`;
}
