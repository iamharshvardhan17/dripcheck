/*
 * Cuts one garment out of a photo. Two small on-device models give it a start: "what stands
 * out here" (subject) and, when somebody is wearing the piece, "which parts are hair, skin and
 * clothes" (parts). Colours then decide the rest: where the top ends and the trousers begin,
 * the hanger, the background showing between sleeves or legs. Taps from the user always win.
 * Plain arrays only, so it runs the same in a worker and in tests.
 */
import { COVERED, boxMorph, clamp, prepare } from './pixels';

const WORK = 320; // long side while deciding what belongs to the garment

// Where a piece without a person in it usually shows its own colours: [x0, x1, y0, y1], 0..1 of the subject
const ZONES = {
  tops: [[0.36, 0.64, 0.3, 0.68]],
  bottoms: [[0.3, 0.7, 0.3, 0.62]],
  skirt: [[0.36, 0.64, 0.45, 0.8]],
  outerwear: [[0.2, 0.4, 0.35, 0.7], [0.6, 0.8, 0.35, 0.7]],
  ethnic: [[0.34, 0.66, 0.32, 0.85]],
};

export function toLab(rgb, n) {
  const out = new Float32Array(n * 3);
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  for (let i = 0; i < n; i++) {
    const r = lin[rgb[i * 3]];
    const g = lin[rgb[i * 3 + 1]];
    const b = lin[rgb[i * 3 + 2]];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    out[i * 3] = (116 * y - 16) * 0.7; // shadows and folds shouldn't count as another garment
    out[i * 3 + 1] = 500 * (x - y);
    out[i * 3 + 2] = 200 * (y - z);
  }
  return out;
}

/** k-means on up to 1500 of the given pixels; returns [{c:[L,a,b], share}]. */
export function clusters(lab, idx, k) {
  if (idx.length === 0) return [];
  const step = Math.max(1, Math.floor(idx.length / 1500));
  const pts = [];
  for (let i = 0; i < idx.length; i += step) pts.push(idx[i] * 3);
  const dist = (p, c) => (lab[p] - c[0]) ** 2 + (lab[p + 1] - c[1]) ** 2 + (lab[p + 2] - c[2]) ** 2;
  const cs = [[lab[pts[0]], lab[pts[0] + 1], lab[pts[0] + 2]]];
  while (cs.length < Math.min(k, pts.length)) {
    let far = 0;
    let best = -1;
    for (const p of pts) {
      let d = Infinity;
      for (const c of cs) d = Math.min(d, dist(p, c));
      if (d > best) {
        best = d;
        far = p;
      }
    }
    if (best < 9) break;
    cs.push([lab[far], lab[far + 1], lab[far + 2]]);
  }
  let count = [];
  for (let it = 0; it < 8; it++) {
    const sum = cs.map(() => [0, 0, 0]);
    count = cs.map(() => 0);
    for (const p of pts) {
      let b = 0;
      let bd = Infinity;
      for (let j = 0; j < cs.length; j++) {
        const d = dist(p, cs[j]);
        if (d < bd) {
          bd = d;
          b = j;
        }
      }
      count[b] += 1;
      for (let q = 0; q < 3; q++) sum[b][q] += lab[p + q];
    }
    cs.forEach((c, j) => {
      if (count[j]) for (let q = 0; q < 3; q++) c[q] = sum[j][q] / count[j];
    });
  }
  return cs.map((c, j) => ({ c, share: count[j] / pts.length })).filter((x) => x.share > 0);
}

/** How far every pixel is from the nearest of some colours. */
function distances(lab, n, cs, only) {
  const out = new Float32Array(n).fill(99);
  for (const { c } of cs)
    for (let i = 0; i < n; i++) {
      if (only && !only[i]) continue;
      const d = (lab[i * 3] - c[0]) ** 2 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2;
      if (d < out[i] * out[i]) out[i] = Math.sqrt(d);
    }
  return out;
}

/** Connected areas of `on`: returns labels and sizes. */
export function regions(on, w, h) {
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (!on[s] || label[s] >= 0) continue;
    const id = sizes.length;
    let size = 0;
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop();
      size += 1;
      const x = i % w;
      if (x > 0 && on[i - 1] && label[i - 1] < 0) { label[i - 1] = id; stack.push(i - 1); }
      if (x < w - 1 && on[i + 1] && label[i + 1] < 0) { label[i + 1] = id; stack.push(i + 1); }
      if (i >= w && on[i - w] && label[i - w] < 0) { label[i - w] = id; stack.push(i - w); }
      if (i < w * (h - 1) && on[i + w] && label[i + w] < 0) { label[i + w] = id; stack.push(i + w); }
    }
    sizes.push(size);
  }
  return { label, sizes };
}

function keepBig(on, w, h, share) {
  const { label, sizes } = regions(on, w, h);
  let top = 0;
  for (const s of sizes) top = Math.max(top, s);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = label[i] >= 0 && sizes[label[i]] >= top * share ? 1 : 0;
  return out;
}

/** The biggest area, plus others of at least `share` of its size that lie close to it (a sleeve behind a hand). */
function keepNear(on, w, h, share, pinned) {
  const { label, sizes } = regions(on, w, h);
  if (!sizes.length) return on;
  const top = sizes.indexOf(Math.max(...sizes));
  const main = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) main[i] = label[i] === top ? 1 : 0;
  const reach = boxMorph(main, w, h, Math.round(Math.max(w, h) * 0.05), true);
  const keep = sizes.map((s, k) => k === top);
  for (let i = 0; i < w * h; i++) if (label[i] >= 0 && ((reach[i] && sizes[label[i]] >= sizes[top] * share) || pinned[i] > 0)) keep[label[i]] = true;
  for (let i = 0; i < w * h; i++) main[i] = label[i] >= 0 && keep[label[i]] ? 1 : 0;
  return main;
}

const boxOf = (on, w, h) => {
  let x0 = w, x1 = -1, y0 = h, y1 = -1, area = 0;
  for (let i = 0; i < w * h; i++) {
    if (!on[i]) continue;
    const x = i % w;
    const y = (i / w) | 0;
    area += 1;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, x1, y0, y1, area, w: x1 - x0 + 1, h: y1 - y0 + 1 };
};

/**
 * @param rgb   Uint8 w*h*3
 * @param sal   Float32 w*h, 0..1: how much each pixel stands out
 * @param parts null, or { hair, skin, face, cloth, other }: Float32 w*h each, 0..1
 * @param opts  { category, subcategory, taps: [{x, y, keep}] } with x, y in 0..1
 * @returns     { mask, covered, worn, share, cutOff } or null when nothing usable was found.
 *              covered: spots where something (a hand, long hair) lies over the garment
 *              cutOff: how much of the piece runs out of the photo on each side, 0..1
 */
export function cutGarment(rgb, sal, parts, w, h, { category, subcategory = '', taps = [] } = {}) {
  const n = w * h;
  const small = category === 'shoes' || category === 'accessories';
  const sub = subcategory.toLowerCase();
  const raw = new Uint8Array(n);
  for (let i = 0; i < n; i++) raw[i] = sal[i] > 0.5 ? 1 : 0;
  let subject = keepBig(raw, w, h, small ? 0.12 : 0.04);
  const lab = toLab(rgb, n);
  const who = parts && findPerson(parts, w, h, small);
  if (who && small) subject = onPerson(who, parts, subject, category, w, h);
  else if (parts && category === 'shoes') subject = belowTrousers(parts, subject, w, h);

  const pins = readTaps(taps, lab, w, h);
  let found;
  if (who && !small) found = fromPerson({ lab, subject, parts, who, pins, category, sub, w, h });
  else {
    if (boxOf(subject, w, h).area < n * 0.01 && !pins.keep.length) return null;
    found = fromSubject({ lab, sal, parts, subject, pins, zones: ZONES[sub === 'skirt' ? 'skirt' : category], small, category, w, h });
  }
  const { mask, covered } = found;
  const box = boxOf(mask, w, h);
  if (box.area < n * 0.008) return null;
  return { mask, covered, worn: Boolean(who), share: box.area / n, cutOff: runsOut(mask, box, w, h) };
}

/** How much of the piece touches each side of the photo, 0..1 of its own width or height. */
function runsOut(mask, box, w, h) {
  const r = { top: 0, bottom: 0, left: 0, right: 0 };
  for (let x = 0; x < w; x++) { r.top += mask[w + x]; r.bottom += mask[(h - 2) * w + x]; }
  for (let y = 0; y < h; y++) { r.left += mask[y * w + 1]; r.right += mask[y * w + w - 2]; }
  return { top: r.top / box.w, bottom: r.bottom / box.w, left: r.left / box.h, right: r.right / box.h };
}

// ---------- Taps: "this belongs to it" / "this doesn't" ----------

/** Every tap also picks the area of the same colour around it, like a magic wand. */
function readTaps(taps, lab, w, h) {
  const pinned = new Int8Array(w * h);
  const out = { keep: [], drop: [], pinned, any: taps.length > 0 };
  const rad = Math.max(2, Math.round(Math.min(w, h) * 0.014));
  for (const t of taps) {
    const cx = clamp(Math.round(t.x * (w - 1)), 0, w - 1);
    const cy = clamp(Math.round(t.y * (h - 1)), 0, h - 1);
    const spot = [];
    for (let y = Math.max(0, cy - rad); y <= Math.min(h - 1, cy + rad); y++)
      for (let x = Math.max(0, cx - rad); x <= Math.min(w - 1, cx + rad); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) spot.push(y * w + x);
    const cs = clusters(lab, spot, 2);
    const seen = new Uint8Array(w * h);
    const area = [];
    const near = (i, j) => {
      let d = Infinity;
      for (const { c } of cs) d = Math.min(d, (lab[i * 3] - c[0]) ** 2 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2);
      const step = (lab[i * 3] - lab[j * 3]) ** 2 + (lab[i * 3 + 1] - lab[j * 3 + 1]) ** 2 + (lab[i * 3 + 2] - lab[j * 3 + 2]) ** 2;
      return d < 150 && step < 40;
    };
    for (const i of spot) { seen[i] = 1; area.push(i); }
    for (let k = 0; k < area.length; k++) {
      const i = area[k];
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && near(j, i)) { seen[j] = 1; area.push(j); }
    }
    const v = t.keep ? 1 : -1;
    for (const i of area) pinned[i] = v; // the latest tap wins
    for (const i of spot) pinned[i] = v * 2;
    out[t.keep ? 'keep' : 'drop'].push(...spot);
  }
  return out;
}

// ---------- Somebody is wearing it ----------

/** The main person in the photo: clothes, bare parts and head. Null when nobody is there. */
function findPerson(parts, w, h, small) {
  const n = w * h;
  const kind = new Uint8Array(n); // 1 clothes, 2 hair or skin, 3 other things (shoes, bags, jewellery)
  let face = 0;
  let bare = 0;
  for (let i = 0; i < n; i++) {
    const b = parts.hair[i] + parts.skin[i] + parts.face[i];
    if (b > 0.5) { kind[i] = 2; bare += 1; }
    else if (parts.cloth[i] > 0.45) kind[i] = 1;
    else if (parts.other[i] > 0.45) kind[i] = 3;
    if (parts.face[i] > 0.5) face += 1;
  }
  if (face < n * 0.0015 && (small || bare < n * 0.02)) return null;
  const r = Math.max(1, Math.round(Math.min(w, h) * 0.008));
  const { label, sizes } = regions(boxMorph(kind.map((v) => (v ? 1 : 0)), w, h, r, true), w, h);
  const mid = sizes.map(() => 0);
  for (let i = 0; i < n; i++) if (label[i] >= 0) mid[label[i]] += Math.abs((i % w) / w - 0.5);
  let best = 0;
  sizes.forEach((s, k) => { if (s * (1 - mid[k] / s) > sizes[best] * (1 - mid[best] / sizes[best])) best = k; });
  const others = new Uint8Array(n); // somebody else in the background
  for (let i = 0; i < n; i++) if (label[i] !== best) { if (kind[i]) others[i] = 1; kind[i] = 0; }

  let top = h, chin = -1, cx = 0, c = 0;
  for (let i = 0; i < n; i++) {
    if (!kind[i] || parts.face[i] < 0.5) continue;
    const y = (i / w) | 0;
    chin = Math.max(chin, y);
    top = Math.min(top, y);
    cx += i % w;
    c += 1;
  }
  let headBox = null;
  if (c > n * 0.0012 && chin > top) {
    cx /= c;
    const reach = (chin - top) * 0.8;
    for (let y = Math.max(0, Math.round(top - reach)); y < top; y++)
      for (let x = Math.max(0, Math.round(cx - reach)); x < Math.min(w, cx + reach); x++) if (parts.hair[y * w + x] > 0.5) { top = y; break; }
    headBox = { top, chin, cx, size: chin - top + 1 };
  }
  return { kind, others, head: headBox };
}

/** Shoes or small things on a person: what the model calls "other", low down for shoes. */
function onPerson(who, parts, subject, category, w, h) {
  const all = boxOf(who.kind, w, h);
  const on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const y = (i / w) | 0;
    if (category === 'shoes' ? y > all.y0 + all.h * 0.8 && who.kind[i] !== 2 && (who.kind[i] === 3 || (subject[i] && parts.cloth[i] < 0.3)) : who.kind[i] === 3) on[i] = 1;
  }
  return keepBig(on, w, h, category === 'shoes' ? 0.3 : 0.5);
}

/** Feet photographed from the knees down: leave the trousers out. */
function belowTrousers(parts, subject, w, h) {
  let edge = 0;
  let cloth = 0;
  let all = 0;
  const last = new Int32Array(w).fill(-1);
  for (let i = 0; i < w * h; i++) {
    if (!subject[i]) continue;
    all += 1;
    if (parts.cloth[i] < 0.5) continue;
    cloth += 1;
    const y = (i / w) | 0;
    if (y < 3) edge += 1;
    if (y < h * 0.85) last[i % w] = y;
  }
  if (!edge || cloth < all * 0.3) return subject;
  const line = Math.max(...last);
  return keepBig(subject.map((v, i) => (v && ((i / w) | 0) > line - h * 0.02 && parts.cloth[i] < 0.5 ? 1 : 0)), w, h, 0.2);
}

/**
 * The row where one garment ends and the next one begins: the colours above and below it
 * differ the most. Returns { y, gap } with gap 0..1 (1 = nothing in common).
 */
function colourBreak(lab, on, { x0, x1, y0, y1 }, w, weight) {
  const idx = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (on[y * w + x]) idx.push(y * w + x);
  if (idx.length < 80) return { y: y0, gap: 0 };
  const cs = clusters(lab, idx, 8).map((c) => c.c);
  const K = cs.length;
  const rows = Array.from({ length: y1 - y0 + 1 }, () => new Float64Array(K));
  const below = new Float64Array(K);
  for (const i of idx) {
    let b = 0;
    let bd = Infinity;
    for (let k = 0; k < K; k++) {
      const d = (lab[i * 3] - cs[k][0]) ** 2 + (lab[i * 3 + 1] - cs[k][1]) ** 2 + (lab[i * 3 + 2] - cs[k][2]) ** 2;
      if (d < bd) { bd = d; b = k; }
    }
    rows[((i / w) | 0) - y0][b] += 1;
    below[b] += 1;
  }
  const above = new Float64Array(K);
  const N = idx.length;
  let nA = 0;
  let best = { y: y0, gap: 0, score: 0 };
  for (let r = 0; r < rows.length; r++) {
    for (let k = 0; k < K; k++) { above[k] += rows[r][k]; below[k] -= rows[r][k]; nA += rows[r][k]; }
    const nB = N - nA;
    if (nA < N * 0.03 || nB < N * 0.03) continue;
    let js = 0;
    for (let k = 0; k < K; k++) {
      const p = above[k] / nA;
      const q = below[k] / nB;
      const m = (p + q) / 2;
      if (p > 0) js += (p * Math.log2(p / m)) / 2;
      if (q > 0) js += (q * Math.log2(q / m)) / 2;
    }
    const score = js * Math.sqrt(Math.min(1, Math.min(nA, nB) / (N * 0.14))) * weight(r + y0);
    if (score > best.score) best = { y: r + y0, gap: js, score };
  }
  return best;
}

/** Clothes of the person, split into the piece asked for and the rest. */
function fromPerson({ lab, subject, parts, who, pins, category, sub, w, h }) {
  const n = w * h;
  const { kind, head, others } = who;
  const cloth = new Uint8Array(n);
  for (let i = 0; i < n; i++) cloth[i] = kind[i] === 1 ? 1 : 0;
  const box = boxOf(cloth, w, h);
  const everything = [];
  for (let i = 0; i < n; i++) if (cloth[i]) everything.push(i);

  // Which row separates this piece from the one above or below it
  const axis = head && head.cx > box.x0 && head.cx < box.x1 ? head.cx : (box.x0 + box.x1) / 2;
  const half = head ? Math.min(head.size * 0.75, box.w * 0.4) : box.w * 0.3;
  const range = { x0: Math.max(0, Math.round(axis - half)), x1: Math.min(w - 1, Math.round(axis + half)), y0: box.y0, y1: box.y1 };
  const long = /kurta$|sherwani|coat/.test(sub);
  const whole = category === 'ethnic' && !long;
  const [lo, hi] = long ? [3, 6] : [1.9, 3.8]; // usual place of the hem or waist, in heads below the chin
  const weight = (y) => {
    if (!head) return clamp(Math.min(y - box.y0, box.y1 - y) / (box.h * 0.12), 0.5, 1);
    const t = (y - head.chin) / head.size;
    return t < lo ? clamp(1 - (lo - t) * 0.55, 0.15, 1) : t > hi ? clamp(1 - (t - hi) * 0.4, 0.3, 1) : 1;
  };
  let line = null;
  if (!whole) {
    const b = colourBreak(lab, cloth, range, w, weight);
    if (b.score > 0.3) line = { y: b.y, sure: true };
    else line = lineFromShape(cloth, box, head, category, long, w);
  }

  // Colours of the piece, and of the clothes next to it
  const upper = category !== 'bottoms';
  const own = [...pins.keep, ...pins.keep];
  const rest = [...pins.drop, ...pins.drop];
  const margin = Math.max(1, Math.round(box.h * 0.015));
  if (line) {
    for (const i of everything) {
      const x = i % w;
      const d = ((i / w) | 0) - line.y;
      if (Math.abs(x - axis) > half * 1.15 || Math.abs(d) < margin) continue;
      (d < 0 === upper ? own : rest).push(i);
    }
  }
  if (!line || own.length < 40) own.push(...everything);
  let mine = clusters(lab, own, 7).filter((c) => c.share > (line ? 0.03 : 0.012));
  let near = line && line.sure && rest.length > 20 ? clusters(lab, rest, 6).filter((c) => c.share > 0.03) : [];
  if (category === 'outerwear') {
    const open = openFront(lab, cloth, axis, half, box, line, w);
    if (open) {
      mine = open.side;
      near = [...near, ...open.inner];
    }
  }
  const dOwn = distances(lab, n, mine);
  const dRest = near.length ? distances(lab, n, near) : null;

  const unary = new Float32Array(n);
  const open = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = pins.pinned[i];
    const bare = parts.hair[i] + parts.skin[i] + parts.face[i];
    let u = (parts.cloth[i] - 0.5) * 3.4;
    // The model sometimes misses cloth that clearly stands out and has the same colours
    if (subject[i] && bare < 0.25 && parts.other[i] < 0.4) u = Math.max(u, clamp((13 - dOwn[i]) / 8, -1.2, 0.7));
    if (bare > 0.5 || others[i]) u = -2.5;
    if (line && u > -0.5) {
      const y = (i / w) | 0;
      const x = i % w;
      const side = ((line.y - y) / (box.h * 0.05)) * (upper ? 1 : -1);
      const inner = Math.abs(x - axis) < half * 1.1;
      if (line.sure) {
        const c = dRest ? clamp((dRest[i] - dOwn[i]) / 8, -2.2, 2.2) : 0;
        u = Math.min(u, c + clamp(side, -1.6, 1.6) * (inner ? 1 : 0.45));
      } else u = Math.min(u, side * 1.5);
    } else if (dRest) u = Math.min(u, clamp((dRest[i] - dOwn[i]) / 8, -2.2, 2.2));
    open[i] = !others[i] && (kind[i] === 1 || kind[i] === 3 || subject[i] || parts.cloth[i] > 0.2) ? 1 : 0;
    if (p) { open[i] = 1; u = p * (Math.abs(p) > 1 ? 4 : 1.6); }
    unary[i] = open[i] ? clamp(u, -8, 8) : -4;
  }
  const on = settle(unary, lab, open, w, h);
  const mask = keepNear(on, w, h, category === 'bottoms' ? 0.14 : 0.04, pins.pinned);

  // Holes: hands, hair and jewellery lie over the cloth, the background shows between arm and body
  const covered = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (mask[i] || others[i] || parts.hair[i] + parts.skin[i] + parts.face[i] + parts.other[i] < 0.45) continue;
    const dy = head ? ((i / w) | 0) - head.chin : h;
    const neck = head && (dy < head.size * 0.2 || (dy < head.size * 1.3 && Math.abs((i % w) - head.cx) < head.size * 0.62 && parts.hair[i] < 0.5));
    if (!neck) covered[i] = 1;
  }
  fillHoles(mask, w, h, (list) => {
    if (list.some((i) => pins.pinned[i] < 0)) return false;
    let over = 0;
    let cl = 0;
    for (const i of list) { if (parts.hair[i] + parts.skin[i] + parts.face[i] + parts.other[i] > 0.45) over += 1; else if (parts.cloth[i] > 0.4 || subject[i]) cl += 1; }
    if (over > list.length * 0.4) { // a hand in front: rebuilt from the fabric around it
      for (const i of list) covered[i] = 1;
      return false;
    }
    return cl > list.length * 0.5 && (category !== 'outerwear' || list.length < box.area * 0.01);
  });
  return { mask, covered };
}

/** Same colour above and below (a set, or all black): use the shape of the person instead. */
function lineFromShape(cloth, box, head, category, long, w) {
  const width = (y) => {
    let l = -1, r = -1;
    for (let x = box.x0; x <= box.x1; x++) if (cloth[y * w + x]) { if (l < 0) l = x; r = x; }
    return l < 0 ? 0 : r - l + 1;
  };
  const legs = head ? (box.y1 - head.chin) / head.size > 4.4 : box.h > box.w * 2.1;
  if (!legs) return null; // only one piece in view
  if (category === 'bottoms') return { y: Math.round(head ? head.chin + head.size * 2.5 : box.y0 + box.h * 0.36), sure: false };
  if (long) {
    // The hem of a kurta is wider than the trousers coming out of it
    let best = null;
    const from = Math.max(box.y0 + box.h * 0.45, head ? head.chin + head.size * 3.4 : 0);
    for (let y = Math.round(from); y < box.y0 + box.h * 0.92; y++) {
      const step = width(y - 3) / Math.max(1, width(Math.min(box.y1, y + 4)));
      if (step > 1.12 && (!best || step > best.step)) best = { y, step };
    }
    return { y: best ? best.y : Math.round(box.y0 + box.h * 0.72), sure: false };
  }
  return { y: Math.round(head ? head.chin + head.size * 3.1 : box.y0 + box.h * 0.46), sure: false };
}

/** An open jacket: its colours are at the sides, the shirt under it is in the middle. */
function openFront(lab, cloth, axis, half, box, line, w) {
  const end = line ? line.y : box.y1;
  const side = [];
  const mid = [];
  for (let y = Math.round(box.y0 + (end - box.y0) * 0.2); y < end; y++)
    for (let x = box.x0; x <= box.x1; x++) {
      if (!cloth[y * w + x]) continue;
      const d = Math.abs(x - axis);
      if (d < half * 0.22) mid.push(y * w + x);
      else if (d > half * 0.75 && d < half * 1.7) side.push(y * w + x);
    }
  if (side.length < 60 || mid.length < 30) return null;
  const s = clusters(lab, side, 5).filter((c) => c.share > 0.08);
  const inner = clusters(lab, mid, 4).filter(({ c, share }) => share > 0.15 && s.every((o) => Math.hypot(o.c[0] - c[0], o.c[1] - c[1], o.c[2] - c[2]) > 14));
  return inner.length ? { side: s, inner } : null;
}

// ---------- Laid flat, on a hanger, or any other single thing ----------

function twoPieces(lab, parts, subject, box, category, w) {
  if (!parts || (category !== 'bottoms' && category !== 'tops')) return null;
  let cl = 0;
  for (let i = 0; i < subject.length; i++) if (subject[i] && parts.cloth[i] > 0.5) cl += 1;
  if (cl < box.area * 0.5) return null;
  const mid = (box.x0 + box.x1) / 2;
  const b = colourBreak(lab, subject, { x0: Math.round(mid - box.w * 0.3), x1: Math.round(mid + box.w * 0.3), y0: box.y0, y1: box.y1 }, w, (y) => clamp(Math.min(y - box.y0, box.y1 - y) / (box.h * 0.15), 0.4, 1));
  return b.score > (category === 'bottoms' ? 0.42 : 0.55) ? { y: b.y } : null;
}

function fromSubject({ lab, sal, parts, subject, pins, zones, small, category, w, h }) {
  const n = w * h;
  const box = boxOf(subject, w, h);
  const seeds = [...pins.keep, ...pins.keep, ...pins.keep];
  if (zones && !pins.keep.length)
    for (const [a, b, c, d] of zones)
      for (let y = Math.round(box.y0 + box.h * c); y <= box.y0 + box.h * d && y < h; y++)
        for (let x = Math.round(box.x0 + box.w * a); x <= box.x0 + box.w * b && x < w; x++) if (subject[y * w + x]) seeds.push(y * w + x);
  if (!seeds.length) for (let i = 0; i < n; i++) if (subject[i]) seeds.push(i);
  const dOwn = distances(lab, n, clusters(lab, seeds, 6));

  // Two garments on one another (somebody seen from behind, or a cropped photo)
  const line = twoPieces(lab, parts, subject, box, category, w);

  // Colours of everything else in the subject, and of the background around it
  const other = [...pins.drop, ...pins.drop, ...pins.drop];
  let odd = 0;
  for (let i = 0; i < n; i++)
    if (subject[i] && dOwn[i] > 20) {
      other.push(i);
      odd += 1;
    }
  const split = Boolean(line) || (zones && odd > box.area * 0.3) || pins.drop.length > 0;
  const dOther = split ? distances(lab, n, clusters(lab, other, 7).filter((c) => c.share > 0.02)) : null;
  const back = [];
  for (let y = Math.max(0, box.y0 - 30); y < Math.min(h, box.y1 + 30); y++)
    for (let x = Math.max(0, box.x0 - 30); x < Math.min(w, box.x1 + 30); x++) if (sal[y * w + x] < 0.06) back.push(y * w + x);
  const dBack = back.length > 60 ? distances(lab, n, clusters(lab, back, 5).filter((c) => c.share > 0.04)) : null;

  const open = new Uint8Array(n);
  const unary = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = pins.pinned[i];
    open[i] = subject[i] || p || sal[i] > (pins.keep.length ? 0.12 : 0.32) ? 1 : 0;
    if (!open[i]) unary[i] = -4;
    else if (p) unary[i] = p * (Math.abs(p) > 1 ? 4 : 1.6);
    else {
      let u = split ? (dOther[i] - dOwn[i]) / 9 : 1.4;
      // Background colour inside the outline: a gap between the legs, or under an arm
      if (dBack) u = Math.min(u, (dBack[i] + 9 * sal[i] - dOwn[i]) / 7);
      if (!subject[i]) u = Math.min(u, (18 - dOwn[i]) / 9);
      if (line) u += clamp(((line.y - ((i / w) | 0)) / (box.h * 0.05)) * (category === 'bottoms' ? -1 : 1), -2.5, 0.5);
      unary[i] = clamp(u, -2.5, 2.5);
    }
  }
  const on = settle(unary, lab, open, w, h);
  let mask = keepBig(on, w, h, small ? 0.12 : 0.1);

  // Patches, prints, buttons and rips inside the piece belong to it; real gaps stay open
  const own = boxOf(mask, w, h);
  fillHoles(mask, w, h, (list) => {
    let like = 0;
    let sx = 0;
    let sy = 0;
    for (const i of list) {
      if (pins.pinned[i] < 0) return false;
      if (dBack && dBack[i] < 11 && dOwn[i] > dBack[i]) like += 1;
      sx += i % w;
      sy += (i / w) | 0;
    }
    if (like < list.length * 0.6 || list.length < own.area * 0.0015) return true;
    const side = Math.abs((sx / list.length - own.x0) / own.w - 0.5);
    const low = (sy / list.length - own.y0) / own.h;
    if (category === 'bottoms') return low < 0.16; // a label at the waist, not the space between the legs
    return !(small || side > 0.2);
  });
  if (!small && category !== 'bottoms') dropHanger(mask, dOwn, pins.pinned, w, h);
  mask = keepBig(mask, w, h, small ? 0.12 : 0.1);

  const covered = new Uint8Array(n);
  if (split) for (let i = 0; i < n; i++) if (subject[i] && !mask[i] && (!dBack || dBack[i] > 10)) covered[i] = 1;
  return { mask, covered };
}

/** Lets neighbours of similar colour agree, so the outline follows real edges in the photo. */
function settle(unary, lab, open, w, h) {
  const n = w * h;
  const wr = new Float32Array(n);
  const wd = new Float32Array(n);
  const pair = (i, j) => {
    const d = (lab[i * 3] - lab[j * 3]) ** 2 + (lab[i * 3 + 1] - lab[j * 3 + 1]) ** 2 + (lab[i * 3 + 2] - lab[j * 3 + 2]) ** 2;
    return 0.15 + 1.5 * Math.exp(-d / 60);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x < w - 1) wr[i] = pair(i, i + 1);
      if (y < h - 1) wd[i] = pair(i, i + w);
    }
  let q = Float32Array.from(unary, (u) => Math.tanh(u));
  let next = new Float32Array(n);
  for (let it = 0; it < 40; it++) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        let s = unary[i];
        if (x > 0) s += wr[i - 1] * q[i - 1];
        if (x < w - 1) s += wr[i] * q[i + 1];
        if (y > 0) s += wd[i - w] * q[i - w];
        if (y < h - 1) s += wd[i] * q[i + w];
        next[i] = Math.tanh(s);
      }
    [q, next] = [next, q];
  }
  const on = new Uint8Array(n);
  for (let i = 0; i < n; i++) on[i] = open[i] && q[i] > 0 ? 1 : 0;
  return on;
}

/** Fills the enclosed holes of a mask for which `yes(pixels)` is true. */
function fillHoles(mask, w, h, yes) {
  const n = w * h;
  const off = new Uint8Array(n);
  for (let i = 0; i < n; i++) off[i] = mask[i] ? 0 : 1;
  const { label, sizes } = regions(off, w, h);
  const holes = sizes.map(() => []);
  const edge = sizes.map(() => false);
  for (let i = 0; i < n; i++) {
    const r = label[i];
    if (r < 0) continue;
    const x = i % w;
    if (x === 0 || x === w - 1 || i < w || i >= n - w) edge[r] = true;
    if (!edge[r]) holes[r].push(i);
  }
  holes.forEach((list, r) => {
    if (!edge[r] && list.length && yes(list)) for (const i of list) mask[i] = 1;
  });
}

/** Takes away a hanger: thin hooks, and wood or plastic in other colours above the collar. */
function dropHanger(mask, dOwn, pinned, w, h) {
  const box = boxOf(mask, w, h);
  const low = Math.round(box.y0 + box.h * 0.3);
  const r = Math.max(1, Math.round(box.w * 0.012));
  const solid = boxMorph(boxMorph(mask, w, h, r, false), w, h, r, true);
  const out = [];
  const seen = new Uint8Array(w * h);
  const x0 = Math.round(box.x0 + box.w * 0.22);
  const x1 = Math.round(box.x0 + box.w * 0.78);
  const go = (i) => {
    if (i < 0 || seen[i]) return;
    const x = i % w;
    const y = (i / w) | 0;
    if (x < x0 || x > x1 || y > low) return;
    if (mask[i] && (pinned[i] === 1 || (solid[i] && dOwn[i] < 17))) return;
    seen[i] = 1;
    out.push(i);
  };
  for (let x = x0; x <= x1; x++) go(Math.max(0, box.y0 - 1) * w + x);
  for (let k = 0; k < out.length; k++) {
    const i = out[k];
    go(i - 1);
    go(i + 1);
    go(i - w);
    go(i + w);
  }
  let gone = 0;
  for (const i of out) gone += mask[i];
  if (gone < box.area * 0.12) for (const i of out) mask[i] = 0;
}

// ---------- Full size ----------

/** Photo at working size: averaged pixels, RGB only. */
function shrink({ data, width: W, height: H }, w, h) {
  const o = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * W) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * W) / w));
      const y0 = Math.floor((y * H) / h);
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * H) / h));
      let r = 0, g = 0, b = 0, c = 0;
      for (let v = y0; v < y1; v++)
        for (let u = x0; u < x1; u++) {
          const i = (v * W + u) * 4;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          c += 1;
        }
      const j = (y * w + x) * 3;
      o[j] = r / c;
      o[j + 1] = g / c;
      o[j + 2] = b / c;
    }
  return o;
}

/** Smooth resize of a one-channel picture. */
export function resize1(src, w, h, W, H) {
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = clamp(((y + 0.5) * h) / H - 0.5, 0, h - 1);
    const y0 = Math.floor(v);
    const y1 = Math.min(h - 1, y0 + 1);
    const fy = v - y0;
    for (let x = 0; x < W; x++) {
      const u = clamp(((x + 0.5) * w) / W - 0.5, 0, w - 1);
      const x0 = Math.floor(u);
      const x1 = Math.min(w - 1, x0 + 1);
      const fx = u - x0;
      o[y * W + x] = (src[y0 * w + x0] * (1 - fx) + src[y0 * w + x1] * fx) * (1 - fy) + (src[y1 * w + x0] * (1 - fx) + src[y1 * w + x1] * fx) * fy;
    }
  }
  return o;
}

function boxMean(a, w, h, r) {
  let src = a;
  for (const [n, m, sn, sm] of [[h, w, w, 1], [w, h, 1, w]]) {
    const o = new Float32Array(w * h);
    for (let i = 0; i < n; i++) {
      const at = i * sn;
      let c = 0;
      let k = 0;
      for (let j = 0; j <= r && j < m; j++) { c += src[at + j * sm]; k += 1; }
      for (let j = 0; j < m; j++) {
        o[at + j * sm] = c / k;
        if (j + r + 1 < m) { c += src[at + (j + r + 1) * sm]; k += 1; }
        if (j - r >= 0) { c -= src[at + (j - r) * sm]; k -= 1; }
      }
    }
    src = o;
  }
  return src;
}

/** Snaps a rough outline to the real edges of the full-size photo (colour guided filter). */
export function refine({ data, width: w, height: h }, rough) {
  const n = w * h;
  const r = Math.max(4, Math.round(Math.max(w, h) * 0.011));
  const ch = [0, 1, 2].map((c) => {
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = data[i * 4 + c] / 255;
    return o;
  });
  const mean = (a) => boxMean(a, w, h, r);
  const mul = (a, b) => {
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = a[i] * b[i];
    return o;
  };
  const mp = mean(rough);
  const m = ch.map(mean);
  const cp = ch.map((c) => mean(mul(c, rough)));
  const [rr, rg, rb, gg, gb, bb] = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].map(([a, b]) => mean(mul(ch[a], ch[b])));
  const ar = new Float32Array(n), ag = new Float32Array(n), ab = new Float32Array(n), off = new Float32Array(n);
  const eps = 0.0009;
  for (let i = 0; i < n; i++) {
    if (mp[i] < 0.002 || mp[i] > 0.998) { off[i] = mp[i]; continue; } // nothing to decide here
    const R = m[0][i], G = m[1][i], B = m[2][i];
    const a = rr[i] - R * R + eps, b = rg[i] - R * G, c = rb[i] - R * B, d = gg[i] - G * G + eps, e = gb[i] - G * B, f = bb[i] - B * B + eps;
    const x = cp[0][i] - R * mp[i], y = cp[1][i] - G * mp[i], z = cp[2][i] - B * mp[i];
    const A = d * f - e * e, D = c * e - b * f, E = b * e - c * d;
    const det = a * A + b * D + c * E;
    if (det < 1e-12) { off[i] = mp[i]; continue; }
    ar[i] = (A * x + D * y + E * z) / det;
    ag[i] = (D * x + (a * f - c * c) * y + (b * c - a * e) * z) / det;
    ab[i] = (E * x + (b * c - a * e) * y + (a * d - b * b) * z) / det;
    off[i] = mp[i] - ar[i] * R - ag[i] * G - ab[i] * B;
  }
  const [mr, mg, mb, mo] = [ar, ag, ab, off].map(mean);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const q = mr[i] * ch[0][i] + mg[i] * ch[1][i] + mb[i] * ch[2][i] + mo[i];
    out[i] = mp[i] > 0.998 ? 1 : mp[i] < 0.002 ? 0 : clamp((q - 0.28) / 0.46, 0, 1);
  }
  return out;
}

/**
 * photo: { data RGBA, width, height }
 * maps:  { subject: { data 0..255, width, height }, parts: { data: 6 planes of 0..255, width, height } | null }
 * Returns { image, worn, share, cutOff } ready to be fitted, or null.
 */
export function cutPhoto(photo, maps, opts = {}) {
  const { width: W, height: H, data } = photo;
  const s = Math.min(1, WORK / Math.max(W, H));
  const w = Math.max(8, Math.round(W * s));
  const h = Math.max(8, Math.round(H * s));
  const plane = (m, k = 0) => resize1(m.data.subarray(k * m.width * m.height, (k + 1) * m.width * m.height), m.width, m.height, w, h).map((v) => v / 255);
  const p = maps.parts;
  const parts = p ? { hair: plane(p, 1), skin: plane(p, 2), face: plane(p, 3), cloth: plane(p, 4), other: plane(p, 5) } : null;
  const cut = cutGarment(shrink(photo, w, h), plane(maps.subject), parts, w, h, opts);
  if (!cut) return null;
  const alpha = refine(photo, resize1(cut.mask, w, h, W, H));
  const hidden = resize1(cut.covered, w, h, W, H);
  const out = new Uint8ClampedArray(data.length);
  out.set(data);
  for (let i = 0; i < W * H; i++) {
    const a = Math.round(alpha[i] * 255);
    out[i * 4 + 3] = a > 60 ? a : hidden[i] > 0.4 ? COVERED : 0;
  }
  const image = prepare({ data: out, width: W, height: H });
  return image && { image, worn: cut.worn, share: cut.share, cutOff: cut.cutOff, mask: { data: cut.mask, width: w, height: h } };
}
