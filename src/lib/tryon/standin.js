/*
 * When a piece has no photo, or one that can't be worn (folded, cropped...), a real garment of
 * the same kind stands in for it, dyed in the piece's own fabric or colour.
 */
import { FRAME, armPoint, blank } from './fit';

// subcategory -> [picture in public/tryon/clothes, how it is fitted]
const KINDS = {
  't-shirt': ['03', { worn: true }], polo: ['03', { worn: true }], blouse: ['03', { worn: true }], shirt: ['01'], sweater: ['05'], hoodie: ['05'],
  'tank top': ['03', { worn: true, sleeveless: true, trim: true }], 'kurta top': ['20', { worn: true }],
  jeans: ['06'], chinos: ['06'], trousers: ['06'], palazzo: ['06', { grow: 1.2, dy: 0 }], leggings: ['07', { worn: true }], shorts: ['06', { short: 0.5 }], skirt: ['08', { worn: true }],
  sneakers: ['09'], 'formal shoes': ['09'], loafers: ['09'], flats: ['09'], boots: ['09'], sandals: ['11'], heels: ['10'],
  bag: ['13', { tilt: -28 }],
  jacket: ['16'], windbreaker: ['16'], cardigan: ['16'], blazer: ['17'], coat: ['17'],
  kurta: ['20', { worn: true }], sherwani: ['20', { worn: true }], saree: ['18', { worn: true }], lehenga: ['19', { worn: true }], dress: ['19', { worn: true }], 'salwar suit': ['19', { worn: true }],
};
const FIRST = { tops: 't-shirt', bottoms: 'trousers', shoes: 'sneakers', outerwear: 'jacket', ethnic: 'kurta' };

export function standInFor({ category, subcategory }) {
  const k = KINDS[String(subcategory || '').toLowerCase()] || KINDS[FIRST[category]];
  return k ? { name: k[0], ...(k[1] || {}) } : null;
}

export const rgbOf = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : [150, 155, 163];
};

/** A copy of `src` with its folds and shadows, but in another colour or fabric. */
export function dye(src, { color, tile, trim, short }) {
  const { width: w, height } = src;
  const h = short ? Math.round(height * short) : height;
  const n = w * h;
  const out = new Uint8ClampedArray(src.data.slice(0, n * 4));
  const lum = new Float32Array(n);
  const on = new Float32Array(n);
  const all = [];
  for (let i = 0; i < n; i++) {
    if (out[i * 4 + 3] < 8) continue;
    on[i] = 1;
    lum[i] = 0.3 * out[i * 4] + 0.59 * out[i * 4 + 1] + 0.11 * out[i * 4 + 2];
    if (i % 7 === 0) all.push(lum[i]);
  }
  all.sort((a, b) => a - b);
  const mid = all[all.length >> 1] || 1;
  const soft = blurred(lum, on, w, h, Math.max(2, Math.round(w * 0.011))); // folds stay, prints and noise go
  const dark = mid < 90;
  const base = rgbOf(color).map((v) => 16 + v * 0.9);
  for (let i = 0; i < n; i++) {
    if (!on[i]) continue;
    const r = (soft[i] + 14) / (mid + 14);
    const k = Math.min(1.12, Math.max(0.45, dark ? r ** 0.5 : r ** 1.1));
    let c = base;
    if (tile) {
      const j = (((((i / w) | 0) % tile.height) * tile.width) + ((i % w) % tile.width)) * 4;
      c = [tile.data[j], tile.data[j + 1], tile.data[j + 2]];
    }
    for (let q = 0; q < 3; q++) out[i * 4 + q] = c[q] * k;
    const x = (i % w) / w;
    if (trim && (x < 0.17 || x > 0.83)) out[i * 4 + 3] = 0;
  }
  return { data: out, width: w, height: h };
}

function blurred(v, on, w, h, r) {
  const run = (a) => {
    let s = a;
    for (const [n, m, sn, sm] of [[h, w, w, 1], [w, h, 1, w]]) {
      const o = new Float32Array(w * h);
      for (let i = 0; i < n; i++) {
        let t = 0;
        for (let j = 0; j <= r && j < m; j++) t += s[i * sn + j * sm];
        for (let j = 0; j < m; j++) {
          o[i * sn + j * sm] = t;
          if (j + r + 1 < m) t += s[i * sn + (j + r + 1) * sm];
          if (j - r >= 0) t -= s[i * sn + (j - r) * sm];
        }
      }
      s = o;
    }
    return s;
  };
  const a = run(v);
  const b = run(on);
  for (let i = 0; i < a.length; i++) a[i] = b[i] ? a[i] / b[i] : 0;
  return a;
}

/** Is the cut-out's fabric believable for the colour the user picked? */
export function matches(tile, hex) {
  const t = [0, 0, 0];
  for (let i = 0; i < tile.data.length; i += 4) for (let q = 0; q < 3; q++) t[q] += tile.data[i + q];
  const n = tile.data.length / 4;
  const c = rgbOf(hex);
  return Math.hypot(...c.map((v, q) => v - t[q] / n)) < 200;
}

/** Small things without a usable photo, drawn in their colour. Returns { image, layer } or null. */
export function drawExtra(sub, name, color, B, sides) {
  const image = blank();
  const c = rgbOf(color);
  const cx = FRAME.cx;
  const poly = (pts, rgb, shade = 0.25) => fill(image, pts, rgb, shade);
  const box = (x, y, w, h, rgb, shade) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], rgb, shade);
  const gold = [205, 170, 95];
  if (sub === 'belt') {
    box(cx - 33 - (B.chest > 90 ? 3 : 0), B.waistY + 1, 66 + (B.chest > 90 ? 6 : 0), 8, c);
    box(cx - 5, B.waistY, 10, 10, gold, 0.1);
    box(cx - 3, B.waistY + 2.5, 6, 5, c, 0);
    return { image, layer: 'under' };
  }
  if (sub === 'tie') {
    poly([[cx - 6, B.neckY + 6], [cx + 6, B.neckY + 6], [cx + 4, B.neckY + 17], [cx - 4, B.neckY + 17]], c);
    poly([[cx - 4, B.neckY + 17], [cx + 4, B.neckY + 17], [cx + 8, B.neckY + 92], [cx, B.neckY + 102], [cx - 8, B.neckY + 92]], c);
    return { image, layer: 'mid' };
  }
  if (sub === 'scarf') {
    const y = B.neckY;
    poly([[cx - 2, y + 8], [cx + 15, y + 8], [cx + 19, y + 92], [cx + 3, y + 94]], c);
    poly([[cx - 16, y + 8], [cx - 1, y + 8], [cx - 5, y + 74], [cx - 20, y + 72]], c);
    poly([[cx - 22, y - 6], [cx - 12, y - 2], [cx + 12, y - 2], [cx + 22, y - 6], [cx + 25, y + 6], [cx + 12, y + 17], [cx - 12, y + 17], [cx - 25, y + 6]], c, 0.35);
    return { image, layer: 'front' };
  }
  if (sub === 'sunglasses') {
    const dark = c.map((v) => v * 0.35);
    for (const s of [-1, 1]) poly([[cx + s * 2, B.eyeY - 4], [cx + s * 15, B.eyeY - 5], [cx + s * 14, B.eyeY + 4], [cx + s * 9, B.eyeY + 7], [cx + s * 4, B.eyeY + 5]], dark, 0.1);
    box(cx - 18, B.eyeY - 5, 36, 2, c, 0);
    return { image, layer: 'front', shadow: 0 };
  }
  if (sub === 'watch' || (sub.startsWith('jewel') && /bracelet|bangle|kada/.test(name))) {
    const side = sub === 'watch' ? -1 : 1;
    const sl = sides[side];
    if (sl?.long || sl?.hidden) return null;
    const p = armPoint(B, side, sl?.angle ?? 14, B.upper + B.fore - 4);
    const x = p[0] + side * (sl?.shift || 0);
    box(x - 7, p[1] - 2.5, 14, 5, sub === 'watch' ? c : gold);
    if (sub === 'watch') box(x - 4.5, p[1] - 4.5, 9, 9, [225, 225, 228], 0.1);
    return { image, layer: 'front' };
  }
  if (sub.startsWith('jewel')) {
    if (/earring|jhumka|stud/.test(name)) for (const s of [-1, 1]) poly([[cx + s * B.earX, B.earY], [cx + s * B.earX + 3, B.earY + 8], [cx + s * B.earX - 3, B.earY + 8]], gold, 0.1);
    else for (let a = -10; a <= 10; a++) box(cx + a * 1.9 - 1.2, B.neckY + 20 - (a * a) / 7, 2.4, 2.6, gold, 0);
    return { image, layer: 'front' };
  }
  return null;
}

/** Fills a polygon with soft edges and a little light from the left. */
function fill(img, pts, rgb, shade) {
  const S = FRAME.scale;
  const p = pts.map(([x, y]) => [x * S, y * S]);
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs)), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    return c;
  };
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      let a = 0;
      for (const [u, v] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) if (inside(x + u, y + v)) a += 1;
      const i = (y * img.width + x) * 4;
      if (!a || i < 0 || i >= img.data.length) continue;
      const t = (x - x0) / Math.max(1, x1 - x0);
      const k = 1 - shade * (0.2 + Math.abs(t - 0.38) * 1.3);
      for (let q = 0; q < 3; q++) img.data[i + q] = (12 + rgb[q] * 0.93) * k;
      img.data[i + 3] = Math.max(img.data[i + 3], a * 63.75);
    }
}
