/*
 * Puts a cut-out garment (real photo, transparent background) on the mannequin.
 * It reads the garment's own outline to find shoulders, sleeves, waist and legs, then places
 * the photo so those line up with the body. The fabric itself is never redrawn.
 *
 * Frame units: 320 x 480, centre line x = 160. "dx" means distance from that line.
 */
import { at, clamp, lerp, median, pieces, quantile, rotated, rowRuns, sample, tiltOf } from './pixels';

export const FRAME = { w: 320, h: 480, cx: 160, scale: 3 };

// Measured from the mannequin pictures in public/tryon/body
export const BODY = {
  woman: {
    top: [[12, 70], [20, 77], [24, 78.7], [28, 80.7], [32, 82.7], [36, 84.7], [40, 87], [44, 89.7], [48, 93.3], [52, 98.3], [56, 107.7], [60, 136]],
    half: [[96, 43], [110, 43], [120, 37], [130, 31], [140, 29], [160, 27.5], [170, 28], [180, 30], [190, 34], [200, 37.5], [210, 39.5], [230, 41.5], [250, 41.5], [270, 40], [300, 36.5], [330, 34], [360, 34], [400, 30.5], [430, 26.5], [445, 25]],
    inner: [[244, 4], [250, 6], [270, 7.5], [300, 9], [330, 11.3], [360, 12], [400, 13.3], [445, 13.5]],
    chest: 88, waistY: 172, hipY: 235, crotchY: 246, ankleY: 449, floorY: 469, footX: 19, neckHalf: 13, neckY: 79,
    joint: [42.9, 100.4], upper: 70.7, fore: 39.5, bend: 0, wrist: [68.7, 207.3], wristDir: 12.8, arm: 17, earX: 20.5, earY: 47, eyeY: 37,
  },
  man: {
    top: [[12, 67], [20, 73], [24, 74.7], [28, 76.3], [32, 77.3], [36, 78.7], [40, 80], [44, 81.7], [48, 83.3], [52, 85.3], [56, 88], [60, 90.7], [64, 94.7], [68, 102.7], [72, 126]],
    half: [[96, 52], [110, 49], [120, 45], [130, 38], [140, 35], [160, 34], [180, 35], [190, 36], [200, 37], [210, 38], [230, 41], [250, 42.5], [270, 42.5], [300, 39], [330, 36.3], [360, 38.5], [400, 36.7], [430, 33.3], [445, 32]],
    inner: [[238, 2], [250, 3.3], [270, 4], [300, 7], [330, 12.3], [360, 14], [400, 16.3], [430, 19.3], [445, 20]],
    chest: 98, waistY: 182, hipY: 240, crotchY: 246, ankleY: 449, floorY: 469, footX: 26, neckHalf: 16, neckY: 76,
    joint: [55.6, 99], upper: 67.8, fore: 40.5, bend: 8, wrist: [85.9, 201.8], wristDir: 20.5, arm: 21, earX: 22, earY: 47, eyeY: 37,
  },
};

/** Arm positions there are pictures for (degrees away from the body). */
export const ARM_ANGLES = [14, 20, 26, 32, 38, 45, 52, 60];

const RAD = Math.PI / 180;
const S = FRAME.scale;

/** Point on the mannequin's arm, `len` units down from the shoulder. */
export function armPoint(B, side, angle, len) {
  const a = angle * RAD;
  const b = (angle + B.bend) * RAD;
  const up = Math.min(len, B.upper);
  const down = Math.max(0, len - B.upper);
  return [FRAME.cx + side * (B.joint[0] + Math.sin(a) * up + Math.sin(b) * down), B.joint[1] + Math.cos(a) * up + Math.cos(b) * down];
}

/** Median filter for an outline; keeps gaps (null) as they are. */
const smooth = (a, r) =>
  a.map((v, i) => {
    if (v == null) return null;
    const win = [];
    for (let j = Math.max(0, i - r); j <= Math.min(a.length - 1, i + r); j++) if (a[j] != null) win.push(a[j]);
    const m = median(win);
    return win.reduce((s, x) => s + clamp(x, m - 6, m + 6), 0) / win.length;
  });

/** Moving average that skips gaps. */
const average = (a, r) =>
  a.map((v, i) => {
    if (v == null) return null;
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(a.length - 1, i + r); j++) if (a[j] != null) { s += a[j]; n += 1; }
    return s / n;
  });

// ---------- Reading the garment's outline ----------

/** Centre line and body width of something that hangs from the shoulders. */
export function readTop(img) {
  const { width: w, height: h } = img;
  const min = Math.max(2, w * 0.012);
  const runs = [];
  for (let y = 0; y < h; y++) runs.push(rowRuns(img, y, min));

  const mids = [];
  for (let y = Math.floor(h * 0.6); y < h * 0.95; y++) {
    const big = runs[y].reduce((a, b) => (!a || b[1] - b[0] > a[1] - a[0] ? b : a), null);
    if (big) mids.push((big[0] + big[1]) / 2);
  }
  const contour = (x) => {
    const c = clamp(Math.round(x), 0, w - 1);
    for (let y = 0; y < h; y++) if (img.data[(y * w + c) * 4 + 3] > 110) return y;
    return null;
  };
  // The neck is halfway between the two highest points beside it
  const body = mids.length ? median(mids) : w / 2;
  const peak = (side) => {
    let best = body;
    let top = Infinity;
    for (let d = w * 0.02; d < w * 0.3; d += 1) {
      const y = contour(body + side * d);
      if (y != null && y < top - 0.5) { top = y; best = body + side * d; }
    }
    return best;
  };
  const cx = body * 0.6 + ((peak(-1) + peak(1)) / 2) * 0.4;

  const central = (y) => {
    const rs = runs[y];
    if (!rs.length) return null;
    const off = ([a, b]) => (cx < a ? a - cx : cx >= b ? cx - b : 0);
    let i = 0;
    for (let k = 1; k < rs.length; k++) if (off(rs[k]) < off(rs[i])) i = k;
    if (off(rs[i]) > w * 0.15) return null;
    // An open front (zip or buttons undone) splits the body in two: measure across it
    const joins = (p, q) => Math.abs((p[1] + q[0]) / 2 - cx) < w * 0.15;
    let a = i;
    let b = i;
    while (a > 0 && joins(rs[a - 1], rs[a])) a -= 1;
    while (b < rs.length - 1 && joins(rs[b], rs[b + 1])) b += 1;
    return rs[b][1] - rs[a][0];
  };
  const widths = [];
  for (let y = Math.floor(h * 0.42); y < h * 0.93; y++) {
    const v = central(y);
    if (v) widths.push(v);
  }
  // Sleeves lying against the body hide its edge; the width just below the shoulders still shows it
  const low = quantile(widths, 0.15) || w * 0.6;
  const yoke = [];
  for (let y = Math.floor(h * 0.14); y < h * 0.18; y++) {
    const v = central(y);
    if (v) yoke.push(v);
  }
  const torso = clamp(yoke.length ? Math.min(low, median(yoke) * 0.98) : low, w * 0.3, w);

  return { cx, torso, contour, w, h };
}

/** Height of the shoulder line, just outside the collar. */
function shoulderLine(g, torso, cx) {
  const ys = [];
  for (const f of [0.24, 0.28, 0.32])
    for (const d of [-1, 1]) {
      const y = g.contour(cx + d * torso * f);
      if (y != null) ys.push(y);
    }
  return median(ys);
}

/** Where a sleeve goes: angle away from the body, length and cuff. Null when there is no sleeve. */
function readSleeve(img, { cx, torso, shoulderY, side, kx = 1, ky = 1 }) {
  const { width: w, height: h, data } = img;
  const edge = cx + side * torso * 0.5;
  const sx = cx + side * torso * 0.46;
  const sy = shoulderY + torso * 0.1;
  const from = side > 0 ? Math.max(0, Math.ceil(edge + torso * 0.03)) : 0;
  const to = side > 0 ? w : Math.max(0, Math.floor(edge - torso * 0.03));
  let area = 0;
  let widest = 0;
  let quiet = 0;
  const pts = [];
  for (let y = 0; y < h; y += 2) {
    const before = pts.length;
    let out = 0;
    for (let x = from; x < to; x += 2)
      if (data[(y * w + x) * 4 + 3] > 110) {
        pts.push([(x - sx) * kx * side, (y - sy) * ky, y]);
        out = Math.max(out, (x - edge) * side);
      }
    area += (pts.length - before) * 4;
    widest = Math.max(widest, out);
    // Once the outline steps back in, the sleeve has ended: the rest is the body or a flaring hem
    quiet = out < widest * 0.36 ? quiet + 2 : 0;
    if (pts.length && quiet > h * 0.03) {
      const end = y - quiet;
      while (pts.length && pts[pts.length - 1][2] > end) pts.pop();
      break;
    }
  }
  if (area < torso * torso * 0.035 || pts.length < 12) return null;

  // Follow the sleeve along its own direction; the cuff is the middle of its far end
  const centre = (list) => [list.reduce((s, p) => s + p[0], 0) / list.length, list.reduce((s, p) => s + p[1], 0) / list.length];
  const reach = quantile(pts.map((p) => Math.hypot(p[0], p[1])), 0.98);
  let dir = centre(pts.filter((p) => Math.hypot(p[0], p[1]) > reach * 0.5));
  const unit = (v) => { const n = Math.hypot(v[0], v[1]) || 1; return [v[0] / n, v[1] / n]; };
  dir = unit(dir);
  const along = (p) => p[0] * dir[0] + p[1] * dir[1];
  const len = quantile(pts.map(along), 0.985);
  const band = (a, b) => pts.filter((p) => along(p) >= len * a && along(p) <= len * b);
  const end = centre(band(0.84, 1));
  const before = band(0.45, 0.7);
  const way = before.length > 4 ? unit([end[0] - centre(before)[0], end[1] - centre(before)[1]]) : dir;
  const rest = len - along(end);
  const tip = [end[0] + way[0] * rest, end[1] + way[1] * rest];
  return {
    angle: Math.atan2(tip[0], tip[1]) / RAD,
    length: Math.hypot(tip[0], tip[1]),
    tip: [sx + (side * tip[0]) / kx, sy + tip[1] / ky],
    dir: Math.atan2(way[0], way[1]) / RAD,
  };
}

/**
 * Clothes laid flat often have their sleeves spread wide. This turns each sleeve down
 * around its shoulder, the way it hangs when worn. The fabric bends smoothly at the seam.
 */
export function lowerSleeves(src, { limit = 34, target = 24 } = {}) {
  const g = readTop(src);
  const { cx, torso, w, h } = g;
  const shoulderY = shoulderLine(g, torso, cx);
  const turn = {};
  for (const side of [-1, 1]) {
    const s = readSleeve(src, { cx, torso, shoulderY, side });
    if (!s || s.angle <= limit) continue;
    // Underarm: where the sleeve's lower edge meets the body
    const col = clamp(Math.round(cx + side * torso * 0.56), 0, w - 1);
    let y = g.contour(col) ?? 0;
    while (y < h - 1 && src.data[((y + 1) * w + col) * 4 + 3] > 110) y += 1;
    turn[side] = { by: (s.angle - target) * RAD, len: s.length, pit: y };
  }
  if (!turn[-1] && !turn[1]) return src;

  const reach = Math.max(turn[-1]?.len || 0, turn[1]?.len || 0);
  const H = h + Math.ceil(reach * 0.6);
  const place = (x, y) => {
    const side = x < cx ? -1 : 1;
    const t = turn[side];
    if (!t) return [x, y, 0];
    const d = (x - cx) * side;
    let k = clamp((d - torso * 0.395) / (torso * 0.16), 0, 1);
    if (d < torso * 0.56) k *= clamp((t.pit + torso * 0.03 - y) / (torso * 0.1), 0, 1); // below the underarm it is the body
    if (!k) return [x, y, 0];
    const px = cx + side * torso * 0.43;
    const py = shoulderY + torso * 0.09;
    const a = t.by * k * side;
    const dx = x - px;
    const dy = y - py;
    return [px + dx * Math.cos(a) - dy * Math.sin(a), py + dx * Math.sin(a) + dy * Math.cos(a), k];
  };
  const step = Math.max(4, Math.round(w / 80));
  const cells = [];
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      let any = false;
      for (let yy = y; yy < Math.min(h, y + step) && !any; yy += 2)
        for (let xx = x; xx < Math.min(w, x + step); xx += 2) if (src.data[(yy * w + xx) * 4 + 3] > 8) { any = true; break; }
      if (!any) continue;
      const x1 = x + step;
      const y1 = y + step;
      const p = [place(x, y), place(x1, y), place(x1, y1), place(x, y1)];
      cells.push({ k: (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4, p, q: [[x, y], [x1, y], [x1, y1], [x, y1]] });
    }
  cells.sort((a, b) => b.k - a.k); // sleeves first, so the body of the garment lies on top
  const out = { data: new Uint8ClampedArray(w * H * 4), width: w, height: H };
  for (const c of cells) {
    triangle(src, out, c.p[0], c.p[1], c.p[2], c.q[0], c.q[1], c.q[2]);
    triangle(src, out, c.p[0], c.p[2], c.p[3], c.q[0], c.q[2], c.q[3]);
  }
  const b = bounds(out);
  if (!b || b[1] - b[0] < 8) return src;
  const cw = b[1] - b[0] + 1;
  const ch = b[3] - b[2] + 1;
  const o = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) o.set(out.data.subarray(((y + b[2]) * w + b[0]) * 4, ((y + b[2]) * w + b[1] + 1) * 4), y * cw * 4);
  return { data: o, width: cw, height: ch };
}

function triangle(src, out, A, B, C, a, b, c) {
  const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
  if (Math.abs(det) < 0.01) return;
  const { width: W, height: H, data: o } = out;
  const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0])));
  const x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
  const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1])));
  const y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
  const acc = [0, 0, 0, 0];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - A[0];
      const py = y + 0.5 - A[1];
      const s = (px * (C[1] - A[1]) - py * (C[0] - A[0])) / det;
      const t = (py * (B[0] - A[0]) - px * (B[1] - A[1])) / det;
      if (s < -0.02 || t < -0.02 || s + t > 1.02) continue;
      acc[0] = acc[1] = acc[2] = acc[3] = 0;
      sample(src, a[0] + s * (b[0] - a[0]) + t * (c[0] - a[0]), a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]), acc);
      if (acc[3] >= 2) over(o, (y * W + x) * 4, acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3], acc[3] / 255);
    }
}

// ---------- Drawing into the frame ----------

export const blank = () => ({ data: new Uint8ClampedArray(FRAME.w * FRAME.h * S * S * 4), width: FRAME.w * S, height: FRAME.h * S });

/** Smallest box holding everything visible: [x0, x1, y0, y1], or null when empty. */
export function bounds({ data, width: w, height: h }, above = 8) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) {
    const r = y * w * 4 + 3;
    let a = 0;
    while (a < w && data[r + a * 4] <= above) a += 1;
    if (a === w) continue;
    let b = w - 1;
    while (data[r + b * 4] <= above) b -= 1;
    if (a < x0) x0 = a;
    if (b > x1) x1 = b;
    if (y < y0) y0 = y;
    y1 = y;
  }
  return x1 < 0 ? null : [x0, x1, y0, y1];
}

function over(o, j, r, g, b, al) {
  const keep = (o[j + 3] / 255) * (1 - al);
  const total = al + keep;
  if (total <= 0) return;
  o[j] = (r * al + o[j] * keep) / total;
  o[j + 1] = (g * al + o[j + 1] * keep) / total;
  o[j + 2] = (b * al + o[j + 2] * keep) / total;
  o[j + 3] = total * 255;
}

/** Copies `src` into a frame. `map(x, y)` gives the garment pixel for a frame position, or null. */
function paint(src, map, box, target = blank()) {
  const W = target.width;
  const X0 = clamp(Math.floor(box[0] * S), 0, W);
  const X1 = clamp(Math.ceil(box[1] * S), 0, W);
  const Y0 = clamp(Math.floor(box[2] * S), 0, target.height);
  const Y1 = clamp(Math.ceil(box[3] * S), 0, target.height);
  // Average several photo pixels when the garment is shrunk, so fine patterns don't shimmer
  const mx = (box[0] + box[1]) / 2;
  const my = (box[2] + box[3]) / 2;
  const q = map(mx, my);
  const q2 = map(mx, my + 1);
  const shrink = q && q2 ? Math.hypot(q2[0] - q[0], q2[1] - q[1]) / S : 1;
  const n = clamp(Math.round(shrink), 1, 3);
  const acc = [0, 0, 0, 0];
  for (let Y = Y0; Y < Y1; Y++)
    for (let X = X0; X < X1; X++) {
      acc[0] = acc[1] = acc[2] = acc[3] = 0;
      for (let k = 0; k < n * n; k++) {
        const p = map((X + ((k % n) + 0.5) / n) / S, (Y + (Math.floor(k / n) + 0.5) / n) / S);
        if (p) sample(src, p[0], p[1], acc);
      }
      if (acc[3] >= 1) over(target.data, (Y * W + X) * 4, acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3], acc[3] / (n * n) / 255);
    }
  return target;
}

/** Straight copy: garment point (ox, oy) lands on frame point (tx, ty). */
const straight = (src, sx, sy, ox, oy, tx, ty, flip = 1) => {
  const a = tx - flip * ox * sx;
  const b = tx + flip * (src.width - ox) * sx;
  return {
    map: (x, y) => [ox + (flip * (x - tx)) / sx, oy + (y - ty) / sy],
    box: [Math.min(a, b), Math.max(a, b), ty - oy * sy, ty + (src.height - oy) * sy],
  };
};

/**
 * Tops, jackets, kurtas.
 * opts: width (garment body / mannequin chest), tall (extra length for pieces photographed flat),
 *       hem: [highest, lowest] allowed hem, grow / dx / dy (the user's own adjustment),
 *       torso, cx, shoulder (0..1 of the picture, when the outline can't show them), sleeveless
 */
export function fitTop(src, B, opts = {}) {
  const g = readTop(src);
  const torso = opts.torso ? opts.torso * g.w : g.torso;
  const cx = opts.cx != null ? opts.cx * g.w : g.cx;
  const shoulderSrc = opts.shoulder != null ? opts.shoulder * g.h : shoulderLine(g, torso, cx);

  let sx = ((opts.width || 1) * B.chest) / torso;
  let sy = sx * (opts.tall || 1);
  const tx = FRAME.cx + (opts.dx || 0);
  const anchor = at(B.top, clamp(torso * 0.28 * sx, 20, 40)) - 1.5;
  const [minHem, maxHem] = opts.hem || [176, 400];
  const len = g.h - shoulderSrc;
  if (anchor + len * sy > maxHem) {
    const k = (maxHem - anchor) / (len * sy);
    sy *= k;
    sx *= Math.max(0.9, k); // a very long photo is mostly a narrow one: don't squash it completely
  }
  if (anchor + len * sy < minHem) sy = Math.min((minHem - anchor) / len, sx * 1.45);
  const arms = {};
  for (const side of [-1, 1]) arms[side] = opts.sleeveless ? null : readSleeve(src, { cx, torso, shoulderY: shoulderSrc, side, kx: sx, ky: sy });
  // Sleeves have to reach over the arms: let a narrow cut out a little
  const want = B.joint[0] + 8;
  const short = [-1, 1].map((d) => arms[d]).filter((r) => r && r.length < B.upper);
  const have = Math.min(...short.map((r) => Math.abs(r.tip[0] - cx) * sx));
  if (short.length && have < want) sx *= Math.min(1.1, want / have);
  sx *= opts.grow || 1;
  sy *= opts.grow || 1;
  const ty = anchor + (opts.dy || 0);
  const pl = straight(src, sx, sy, cx, shoulderSrc, tx, ty);
  const wantHem = opts.extend ? lerp(minHem, maxHem, 0.35) : 0;
  if (ty + len * sy < wantHem) {
    // The photo stops above the hem: the plain lower part is drawn out to a normal length
    const { map } = pl;
    const from = ty + len * sy * 0.55;
    const k = (len * sy * 0.45) / (wantHem - from);
    pl.map = (x, y) => map(x, y > from ? from + (y - from) * k : y);
    pl.box[3] = wantHem;
  }
  const rise = shoulderSrc * sy;
  const hood = rise > (ty - B.neckY + 13) * 1.7 && rise > 26;
  const room = Math.max(6, hood ? ty - 42 : ty - B.neckY + 13);
  if (rise > room) {
    // A collar or hood spread out for the photo: bring it down to the height it has when worn
    const k = rise / room;
    const { map } = pl;
    pl.map = (x, y) => map(x, y < ty ? ty - (ty - y) * k : y);
    pl.box[2] = ty - room;
  }
  const image = paint(src, pl.map, pl.box);

  const sleeves = {};
  for (const side of [-1, 1]) {
    const r = arms[side];
    if (!r) continue;
    const tip = [tx + (r.tip[0] - cx) * sx, ty + (r.tip[1] - shoulderSrc) * sy];
    const root = [tx + side * torso * 0.46 * sx, ty + torso * 0.1 * sy];
    sleeves[side] = { length: r.length, long: r.length > (B.upper + B.fore) * 0.84, tip, root, dir: clamp(r.dir, -10, 75), ...armFor(B, side, tip) };
  }
  return { image, sleeves, hood, hem: pl.box[3], top: pl.box[2], half: (torso * sx) / 2 };
}

/** The arm picture that comes out of the cuff best, and how far to slide it so it lines up. */
function armFor(B, side, tip) {
  const reach = Math.hypot(tip[0] - FRAME.cx - side * B.joint[0], tip[1] - B.joint[1]);
  let best = null;
  for (const angle of ARM_ANGLES) {
    const p = armPoint(B, side, angle, reach);
    const off = (tip[0] - p[0]) * side;
    const cost = Math.max(0, Math.abs(off) - 6) + Math.abs(tip[1] - p[1]) * 0.5 + angle * 0.08;
    if (!best || cost < best.cost) best = { cost, angle, shift: clamp(off, -9, 9) };
  }
  return { angle: best.angle, shift: best.shift };
}

/** Leg openings, crotch and edges of trousers. */
export function readPants(src) {
  const { width: w, height: h } = src;
  const L = [], R = [], A = [], Z = [];
  const min = Math.max(2, w * 0.02);
  for (let y = 0; y < h; y++) {
    const r = rowRuns(src, y, min);
    L.push(r.length ? r[0][0] : null);
    R.push(r.length ? r[r.length - 1][1] : null);
    let gap = null;
    for (let i = 1; i < r.length; i++) if (!gap || r[i][0] - r[i - 1][1] > gap[1] - gap[0]) gap = [r[i - 1][1], r[i][0]];
    A.push(gap ? gap[0] : null);
    Z.push(gap ? gap[1] : null);
  }
  // The first row from which the space between the legs stays open
  let gapAt = null;
  let seen = 0;
  for (let y = Math.floor(h * 0.12); y < h * 0.93; y++) {
    seen = A[y] != null ? seen + 1 : 0;
    if (seen > h * 0.05) {
      gapAt = y - seen + 1;
      break;
    }
  }
  return { L, R, A, Z, gapAt, w, h };
}

/** Trousers, jeans, shorts: each leg of the photo goes onto a leg of the mannequin. */
export function fitPants(src, B, opts = {}) {
  const p = readPants(src);
  const { w, h, gapAt } = p;
  const short = Boolean(opts.short);
  let crotch = Math.round(h * (short ? 0.64 : 0.3));
  if (gapAt != null && gapAt > h * (short ? 0.35 : 0.17) && gapAt < h * (short ? 0.93 : 0.42)) crotch = gapAt;
  if (opts.crotch) crotch = Math.round(opts.crotch * h);
  const open = gapAt != null ? Math.max(gapAt, crotch) : Infinity;

  const waistY = B.waistY + (opts.rise || 0) + (opts.dy || 0);
  const crotchY = B.crotchY + 3 + (opts.dy || 0);
  const r = Math.max(2, Math.round(h * 0.012));
  const l2 = smooth(p.L, r), r2 = smooth(p.R, r), a2 = smooth(p.A, r), z2 = smooth(p.Z, r);
  const hips = [];
  for (let y = Math.floor(crotch * 0.45); y < crotch; y++) if (l2[y] != null) hips.push(r2[y] - l2[y]);
  const hipW = median(hips) || w;
  const s = ((at(B.half, B.hipY) * 2 + 6) / hipW) * (opts.grow || 1);
  const perRow = (crotchY - waistY) / crotch;
  let hemY = B.ankleY + (opts.hemDrop ?? 5);
  if (short) hemY = clamp(crotchY + (h - crotch) * (s * 0.5 + perRow * 0.5), crotchY + 14, B.ankleY - 50);

  const mids = [];
  for (let y = Math.floor(crotch * 0.5); y < crotch; y++) if (l2[y] != null) mids.push((l2[y] + r2[y]) / 2);
  const midX = median(mids) || w / 2;
  const split = open < Infinity && open > crotch ? { y: open, x: (a2[open] + z2[open]) / 2 } : null;
  const seam = (y) => (split && y > crotch ? lerp(midX, split.x, clamp((y - crotch) / (split.y - crotch), 0, 1)) : midX);
  const sideOf = (y, side) => {
    if (l2[y] == null) return null;
    if (a2[y] != null && y >= open) return side < 0 ? [l2[y], a2[y]] : [z2[y], r2[y]];
    const m = seam(y);
    // One leg has ended (they differ in length in many photos)
    if (gapAt != null && y >= crotch && r2[y] - l2[y] < hipW * 0.6) {
      const c = (l2[y] + r2[y]) / 2;
      if (side < 0 ? c > m : c < m) return null;
    }
    return side < 0 ? [l2[y], Math.min(r2[y], m)] : [Math.max(l2[y], m), r2[y]];
  };

  const image = blank();
  const tx = opts.dx || 0;
  for (const side of [-1, 1]) {
    const raw = [];
    for (let y = 0; y < h; y++) {
      const q = sideOf(y, side);
      raw.push(q ? q[1] - q[0] : null);
    }
    const calf = median(raw.slice(Math.floor(h * 0.8), Math.floor(h * 0.95)).filter((v) => v != null)) || 0;
    let end = h - 1;
    while (end > crotch && !(raw[end] > Math.max(w * 0.05, calf * 0.6))) end -= 1;
    const widths = average(raw, Math.round(h * 0.035));
    const srcY = (y) => (y <= crotchY ? ((y - waistY) / (crotchY - waistY)) * crotch : crotch + ((y - crotchY) / (hemY - crotchY)) * (end - crotch));
    const partY = crotchY - 4 + (open < Infinity ? Math.max(0, ((open - crotch) / (end - crotch)) * (hemY - crotchY)) : 60);
    const cache = new Map();
    const row = (y) => {
      const key = Math.round(y * 6);
      if (cache.has(key)) return cache.get(key);
      const q = sideOf(Math.round(clamp(srcY(y), 0, h - 1)), side);
      let res = null;
      if (q && q[1] - q[0] > 2) {
        const natural = (widths[Math.round(clamp(srcY(y), 0, h - 1))] ?? q[1] - q[0]) * s;
        const out = at(B.half, y) + 2.6;
        const inn = y > B.inner[0][0] ? Math.max(0.3, at(B.inner, y) - 2.2) : 0;
        const above = clamp(natural, out, out + 6);
        const width = Math.max(out - inn, natural);
        // Wider legs fall to the outside first, then close the gap in the middle
        const inBelow = Math.max(0.3, inn - (width - (out - inn)) * 0.35);
        const t = clamp((y - crotchY + 6) / 40, 0, 1);
        const k = t * t * (3 - 2 * t);
        const u = clamp((y - partY) / 34, 0, 1);
        const dxIn = y < crotchY ? 0 : lerp(0.3, inBelow, u * u * (3 - 2 * u));
        const dxOut = lerp(above, inBelow + width, k);
        res = side < 0 ? [FRAME.cx - dxOut, FRAME.cx - dxIn, q[0], q[1]] : [FRAME.cx + dxIn, FRAME.cx + dxOut, q[0], q[1]];
      }
      cache.set(key, res);
      return res;
    };
    const map = (x, y) => {
      if (y < waistY - 1 || y > hemY) return null;
      const k = row(y);
      if (!k) return null;
      const f = (x - tx - k[0]) / (k[1] - k[0]);
      if (f < -0.02 || f > 1.02) return null;
      return [k[2] + f * (k[3] - k[2]), srcY(y)];
    };
    const edge = FRAME.cx + tx;
    paint(src, map, side < 0 ? [edge - 110, edge + 0.34, waistY - 1, hemY] : [edge, edge + 110, waistY - 1, hemY], image);
  }
  return { image, hem: hemY, top: waistY };
}

/** Skirts: the waistband sits at the waist and the rest keeps its own shape. */
export function fitSkirt(src, B, opts = {}) {
  const { width: w, height: h } = src;
  const band = [];
  const mids = [];
  for (let y = Math.floor(h * 0.03); y < h * 0.12; y++) {
    const r = rowRuns(src, y, w * 0.05);
    if (r.length) {
      band.push(r[r.length - 1][1] - r[0][0]);
      mids.push((r[r.length - 1][1] + r[0][0]) / 2);
    }
  }
  const cx = mids.length ? median(mids) : w / 2;
  const y = B.waistY + (opts.rise || 0) + (opts.dy || 0);
  let s = (at(B.half, y + 4) * 2 + 4) / (quantile(band, 0.75) || w * 0.5);
  s = clamp(s, 60 / h, (B.floorY - y) / h) * (opts.grow || 1);
  let sx = s;
  const rr = rowRuns(src, clamp(Math.round((B.hipY - y) / s), 0, h - 1), w * 0.05);
  if (rr.length) {
    const have = (rr[rr.length - 1][1] - rr[0][0]) * s;
    const need = at(B.half, B.hipY) * 2 + 5;
    if (have < need) sx = s * Math.min(1.35, need / have);
  }
  const pl = straight(src, sx, s, cx, 0, FRAME.cx + (opts.dx || 0), y);
  return { image: paint(src, pl.map, pl.box), hem: pl.box[3], top: y, half: (w * sx) / 2 };
}

/** Full-length looks photographed on a person (saree, gown, lehenga): matched by height. */
export function fitLong(src, B, opts = {}) {
  const { width: w, height: h } = src;
  const cx = (opts.cx != null ? opts.cx : 0.5) * w;
  const topY = B.neckY + 4 + (opts.dy || 0);
  const from = (opts.shoulder || 0) * h;
  const s = ((B.floorY + 1 - topY) / (h - from)) * (opts.grow || 1);
  // Match the shoulders too: people in photos are not built like the mannequin
  const wide = [];
  for (let y = Math.floor(h * 0.05); y < h * 0.15; y++) { const r = rowRuns(src, y, w * 0.03); if (r.length) wide.push(r[r.length - 1][1] - r[0][0]); }
  const fitted = ((B.joint[0] + B.arm / 2) * 2 + 4) / (quantile(wide, 0.8) || w) / s;
  const stretch = opts.stretch || (opts.auto ? clamp(fitted, 0.8, 1.3) : 1);
  const pl = straight(src, s * stretch, s, cx, from, FRAME.cx + (opts.dx || 0), topY);
  return { image: paint(src, pl.map, pl.box), hem: pl.box[3], top: pl.box[2], sleeves: {}, long: true };
}

/** One side-on shoe becomes a pair, toes out; a photo of two separate shoes is used as it is. */
export function fitShoes(src, B, opts = {}) {
  const image = blank();
  const grow = opts.grow || 1;
  const floor = B.floorY + 2 + (opts.dy || 0);
  const parts = pieces(src, 0.45);
  if (!parts.length) return { image };
  const mid = FRAME.cx + (opts.dx || 0);

  if (parts.length === 2 && parts.every((p) => p.height > p.width * 1.15)) {
    // Both shoes seen from above or in front: one for each foot
    const two = biggestIsLeft(src) ? parts : [parts[1], parts[0]];
    two.forEach((p, i) => {
      const s = (32 / p.height) * grow;
      const pl = straight(p, s, s, p.width / 2, p.height, mid + (i === 0 ? -1 : 1) * (B.footX + 1), floor);
      paint(p, pl.map, pl.box, image);
    });
    return { image };
  }
  let shoe = parts[0];
  const aspect = shoe.width / shoe.height;
  if (opts.tilt == null && !opts.upright && aspect > 0.6 && aspect < 1.2 && tiltOf(shoe).ratio < 1.5) {
    // A pair photographed together from above
    const s = Math.min((B.footX * 2 + 34) / shoe.width, 46 / shoe.height) * grow;
    const pl = straight(shoe, s, s, shoe.width / 2, shoe.height, mid, floor + 2);
    return { image: paint(shoe, pl.map, pl.box, image) };
  }
  let deg = opts.tilt;
  if (deg == null) {
    const t = opts.upright ? { deg: 0, ratio: 1 } : tiltOf(shoe);
    deg = t.ratio > 1.5 && Math.abs(t.deg) < 72 ? -t.deg : 0;
  }
  shoe = rotated(shoe, deg);
  const { data, width: w, height: h } = shoe;
  const tall = (a, b) => {
    let m = 0;
    for (let x = Math.floor(a * w); x < b * w; x++) for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 110) { m += h - y; break; }
    return m;
  };
  // The heel end is the taller one. 1: the toe points right in the photo
  const toe = opts.toe || (tall(0.05, 0.35) > tall(0.65, 0.95) ? 1 : -1);
  const s = ((opts.length || 42) / w) * grow;
  const heelX = toe > 0 ? w * 0.22 : w * 0.78;
  for (const side of [-1, 1]) {
    const pl = straight(shoe, s, s, heelX, h, mid + side * (B.footX - 1), floor, side * toe);
    paint(shoe, pl.map, pl.box, image);
  }
  return { image };
}

function biggestIsLeft({ width: w, height: h, data }) {
  let l = 0, r = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4 + 3] > 110) { if (x < w / 2) l += 1; else r += 1; }
  return l >= r;
}

/** Bags, jewellery and other small things: fitted into a box around a point. */
export function fitAt(src, { x, y, w, h, ax = 0.5, ay = 0.5, flip = 1 }, target) {
  const s = Math.min((w || 1e9) / src.width, (h || 1e9) / src.height);
  const pl = straight(src, s, s, src.width * ax, src.height * ay, x, y, flip);
  return paint(src, pl.map, pl.box, target || blank());
}

/** Turns the hand picture around the wrist and puts it at the end of a sleeve. */
export function placeHand(hand, B, side, sleeve, target) {
  const dir = clamp(sleeve.dir, -4, 70);
  const to = [sleeve.tip[0] - side * Math.sin(dir * RAD) * 1.5, sleeve.tip[1] - Math.cos(dir * RAD) * 1.5];
  const t = (dir - B.wristDir) * RAD; // how much further out than in the picture
  const c = Math.cos(t);
  const n = Math.sin(t);
  const map = (x, y) => {
    const dx = side * (x - to[0]);
    const dy = y - to[1];
    return [(FRAME.cx + B.wrist[0] + dx * c - dy * n) * S, (B.wrist[1] + dx * n + dy * c) * S];
  };
  return paint(hand, map, [to[0] - 46, to[0] + 46, to[1] - 30, to[1] + 46], target);
}

// ---------- Layers ----------

/** Hides the parts of the body that belong inside the garment (shoulders, the arm in a sleeve). */
export function tuckBody(body, B, fit) {
  const { width: W, height: H, data: b } = body;
  const g = fit.image.data;
  const cx = FRAME.cx * S;
  const top = new Int32Array(W).fill(H);
  const last = Math.min(H, Math.ceil(fit.hem * S));
  for (let x = 0; x < W; x++) for (let y = 40 * S; y < last; y++) if (g[(y * W + x) * 4 + 3] > 110) { top[x] = y; break; }
  const from = 69 * S; // below the head
  for (const side of [-1, 1]) {
    const sl = fit.sleeves[side];
    let peak = 6 * S;
    for (let d = 6 * S; d <= 36 * S; d++) if (top[cx + side * d] < top[cx + side * peak]) peak = d;
    if (top[cx + side * peak] / S > at(B.top, peak / S) + 14) continue; // strapless: shoulders stay bare
    const cuff = sl && !sl.long ? cuffLine(g, W, H, sl) : null;
    for (let d = Math.max(peak, (B.neckHalf + 1) * S); d < W / 2; d++) {
      const x = cx + side * d;
      if (x < 0 || x >= W) break;
      if (top[x] < H && (sl || top[x] / S < at(B.top, d / S) + 12)) for (let y = from; y < top[x] + 2; y++) b[(y * W + x) * 4 + 3] = 0;
      if (!sl) continue;
      const stop = Math.min(H, (sl.long ? Math.min(fit.hem - 2, 130) : sl.tip[1] + 40) * S); // long sleeves: the arm isn't there, only the shoulder
      for (let y = from; y < stop; y++) {
        const i = (y * W + x) * 4 + 3;
        if (b[i] && g[i] <= 150 && (sl.long || cuff(x / S, y / S))) b[i] = 0;
      }
    }
  }
  return body;
}

/** Tells whether a point of the arm is still inside the sleeve, following the real edge of its cuff. */
function cuffLine(g, W, H, sl, wrist = false) {
  const v = [sl.tip[0] - sl.root[0], sl.tip[1] - sl.root[1]];
  const len = Math.hypot(v[0], v[1]) || 1;
  const u = [v[0] / len, v[1] / len];
  const R = 40;
  const ends = new Array(2 * R + 1).fill(null);
  for (let p = -R; p <= R; p++)
    for (let t = len + 2; t > len * 0.45; t -= 0.5) {
      const x = Math.round((sl.root[0] + u[0] * t - u[1] * p) * S);
      const y = Math.round((sl.root[1] + u[1] * t + u[0] * p) * S);
      if (x >= 0 && y >= 0 && x < W && y < H && g[(y * W + x) * 4 + 3] > 150) {
        ends[p + R] = t;
        break;
      }
    }
  const mid = ends.findIndex((e, i) => e != null && i >= R - 4);
  if (mid < 0) return () => false;
  const rim = [0, 2 * R];
  for (const step of [-1, 1]) {
    let keep = ends[mid];
    let side = false;
    for (let i = mid; i >= 0 && i <= 2 * R; i += step) {
      // A sudden drop is the long edge of the sleeve, not its cuff any more
      if (side || ends[i] == null || ends[i] < keep - 3) {
        if (!side) rim[step > 0 ? 1 : 0] = i;
        side = true;
      } else keep = ends[i];
      ends[i] = keep;
    }
  }
  return (x, y) => {
    const dx = x - sl.root[0];
    const dy = y - sl.root[1];
    const p = Math.round(dy * u[0] - dx * u[1]) + R;
    const past = wrist && (p <= rim[0] || p >= rim[1]) ? 7 : 0;
    return dx * u[0] + dy * u[1] < ends[clamp(p, 0, 2 * R)] + past;
  };
}

/** Cuts off whatever of a hand would show above the cuff it comes out of. */
export function clipHand(hand, fit, side) {
  const { width: W, height: H, data: d } = hand;
  const g = fit.image.data;
  const inside = cuffLine(g, W, H, fit.sleeves[side], true);
  const b = bounds(hand);
  if (b)
    for (let y = b[2]; y <= b[3]; y++)
      for (let x = b[0]; x <= b[1]; x++) {
        const i = (y * W + x) * 4 + 3;
        if (d[i] && g[i] <= 150 && inside(x / S, y / S)) d[i] = 0;
      }
  return hand;
}

/** Keeps a shirt inside the jacket worn over it: it shows at the neck, in the opening and below the hem. */
export function tuckInner(inner, outer, B) {
  const { width: W, height: H, data: d } = inner.image;
  const g = outer.image.data;
  const cx = FRAME.cx * S;
  const limit = Math.round((outer.half - 1) * S);
  const collar = (B.neckHalf + 7) * S;
  const tail = inner.hem != null && inner.hem < outer.hem + 24; // only a much longer piece shows below the jacket
  for (let y = 0; y < H; y++) {
    if (tail && y > (outer.hem - 5) * S) { d.fill(0, y * W * 4); break; }
    // Below the jacket a long dress opens out again to its full width
    const below = y - (outer.hem - (tail ? 0 : 24)) * S; // jacket hems are rarely level
    const flare = Math.max(0, below) * (inner.long ? 0.5 : 0.1);
    let l = below < 0 ? -collar : -limit - flare;
    let r = -l;
    if (y >= outer.top * S && below < 0) {
      // The jacket's two fronts in this row; the shirt can only show between their outer edges
      const parts = rowRuns(outer.image, y, 3 * S).map(([p, q]) => [p - cx, q - cx]).filter(([p, q]) => p < limit * 0.8 && q > -limit * 0.8);
      const left = parts.filter(([p, q]) => p + q < 0);
      const right = parts.filter(([p, q]) => p + q >= 0);
      if (left.length) l = Math.max(-limit, left[0][0]);
      if (right.length) r = Math.min(limit, right[right.length - 1][1]);
      if (parts.length === 1) { l = Math.max(-limit, parts[0][0]); r = Math.min(limit, parts[0][1]); }
      if (parts.length === 1 && y < (outer.top + 26) * S) { l = Math.min(l, -collar * 0.8); r = Math.max(r, collar * 0.8); }
    }
    for (let x = 0; x < W; x++) {
      const dx = x - cx;
      if (dx >= l && dx <= r) continue;
      if (outer.sleeves[dx < 0 ? -1 : 1]) d[(y * W + x) * 4 + 3] = 0; // a waistcoat leaves the shirt's sleeve showing
    }
  }
  return inner.image;
}

/** Lays `top` over `base`, with a soft shadow on whatever is already there. */
export function lay(base, top, shadow = 0.34) {
  const { width: W, height: H, data: o } = base;
  const t = top.data;
  const box = bounds(top, 0);
  if (!box) return base;
  const r = 5;
  const x0 = Math.max(0, box[0] - r);
  const y0 = Math.max(0, box[2] - r);
  const w = Math.min(W - 1, box[1] + r) - x0 + 1;
  const h = Math.min(H - 1, box[3] + r + 4) - y0 + 1;
  if (shadow) {
    let a = new Float32Array(w * h);
    // Light comes from above, so the shadow falls a little lower
    for (let y = 4; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = t[((y + y0 - 4) * W + x + x0) * 4 + 3];
    for (const [n, m, sn, sm] of [[h, w, w, 1], [w, h, 1, w]]) {
      const b = new Float32Array(w * h);
      for (let i = 0; i < n; i++) {
        let c = 0;
        for (let j = 0; j <= r && j < m; j++) c += a[i * sn + j * sm];
        for (let j = 0; j < m; j++) {
          b[i * sn + j * sm] = c / (2 * r + 1);
          if (j + r + 1 < m) c += a[i * sn + (j + r + 1) * sm];
          if (j - r >= 0) c -= a[i * sn + (j - r) * sm];
        }
      }
      a = b;
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = a[y * w + x];
        const i = ((y + y0) * W + x + x0) * 4;
        if (v < 1 || !o[i + 3] || t[i + 3] >= 250) continue;
        const k = 1 - (v / 255) * shadow;
        o[i] *= k;
        o[i + 1] *= k;
        o[i + 2] *= k;
      }
  }
  for (let y = box[2]; y <= box[3]; y++)
    for (let x = box[0]; x <= box[1]; x++) {
      const i = (y * W + x) * 4;
      if (t[i + 3]) over(o, i, t[i], t[i + 1], t[i + 2], t[i + 3] / 255);
    }
  return base;
}
