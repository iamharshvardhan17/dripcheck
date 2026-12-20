/*
 * Small image tools for "Try it on". Pictures are { data, width, height } with RGBA bytes,
 * so everything here runs the same in a page, in a worker and in tests.
 */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[s.length >> 1] : 0;
};
export const quantile = (a, q) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0;
};

/** Value at y on a line through [y, value] stops. */
export function at(stops, y) {
  if (y <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [y0, v0] = stops[i - 1];
    const [y1, v1] = stops[i];
    if (y <= y1) return v0 + ((v1 - v0) * (y - y0)) / (y1 - y0);
  }
  return stops[stops.length - 1][1];
}

const SOLID = 110; // alpha above this counts as fabric

/** Alpha value for "something lies over the cloth here" (a hand, a hanger): rebuilt from the fabric. */
export const COVERED = 1;

/** Trims empty space, rebuilds covered spots and cleans the edge colours. */
export function prepare(img, { close = 0.03 } = {}) {
  const { data, width: w, height: h } = img;
  const cols = new Uint32Array(w);
  const rows = new Uint32Array(h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > SOLID) {
        cols[x] += 1;
        rows[y] += 1;
      }
  const minC = Math.max(1, h * 0.004);
  const minR = Math.max(1, w * 0.004);
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let x = 0; x < w; x++) if (cols[x] > minC) { x0 = Math.min(x0, x); x1 = x; }
  for (let y = 0; y < h; y++) if (rows[y] > minR) { y0 = Math.min(y0, y); y1 = y; }
  if (x1 - x0 < 8 || y1 - y0 < 8) return null;

  const pad = 2;
  const W = x1 - x0 + 1 + pad * 2;
  const H = y1 - y0 + 1 + pad * 2;
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = y0; y <= y1; y++)
    out.set(data.subarray((y * w + x0) * 4, (y * w + x1 + 1) * 4), ((y - y0 + pad) * W + pad) * 4);

  const on = new Uint8Array(W * H);
  const covered = new Uint8Array(W * H);
  let size = 0;
  let hidden = 0;
  for (let i = 0; i < W * H; i++) {
    const al = out[i * 4 + 3];
    if (al > SOLID) { on[i] = 1; size += 1; }
    else if (al === COVERED) { covered[i] = 1; hidden += 1; }
  }
  const outside = floodOutside(on, W, H);
  const fill = new Uint8Array(W * H);
  if (hidden) {
    // Rebuild what is inside the outline; a hand reaching past the hem is simply cut off
    const r = Math.max(2, Math.round(Math.min(W, H) * close));
    const full = closed(on, W, H, r);
    const inside = between(on, covered, W, H);
    for (let i = 0; i < W * H; i++) fill[i] = covered[i] && (full[i] || !outside[i] || inside[i]) ? 1 : 0;
  }
  keepPrints(on, outside, fill, W, H, size * 0.004);

  const rim = hidden ? boxMorph(fill, W, H, 2, true) : fill; // next to a hand there is still some skin colour
  const open = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) open[i] = on[i] || fill[i] ? 0 : 1;
  const edge = boxMorph(open, W, H, 2, true);
  const redo = new Uint8Array(W * H);
  let any = 0;
  for (let i = 0; i < W * H; i++) {
    const al = out[i * 4 + 3];
    if (fill[i] || (rim[i] && on[i])) redo[i] = 2;
    else if (on[i] && !edge[i]) out[i * 4 + 3] = 255;
    else if (al <= COVERED) out[i * 4 + 3] = 0;
    else if (al < 250) redo[i] = 1; // half-transparent edge pixels still hold some background colour
    if (redo[i]) any += 1;
  }
  if (any) inpaint(out, redo, W, H);
  if (hidden) retexture(out, redo, W, H);
  return { data: out, width: W, height: H };
}

/** Covered pixels with fabric around them: above and below, or above (or below) and on both sides. */
function between(on, covered, W, H) {
  const near = (n, m, at, reach) => {
    const a = new Uint8Array(W * H); // fabric before / after, within reach
    for (let i = 0; i < n; i++) {
      let last = -1e9;
      for (let j = 0; j < m; j++) { const k = at(i, j); if (on[k]) last = j; else if (covered[k] && j - last <= reach) a[k] |= 1; }
      last = 1e9;
      for (let j = m - 1; j >= 0; j--) { const k = at(i, j); if (on[k]) last = j; else if (covered[k] && last - j <= reach) a[k] |= 2; }
    }
    return a;
  };
  const row = near(H, W, (i, j) => i * W + j, W * 0.55);
  const col = near(W, H, (i, j) => j * W + i, H * 0.3);
  const o = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) o[i] = col[i] === 3 || (col[i] && row[i] === 3) ? 1 : 0;
  return o;
}

/** Gives rebuilt spots the weave or print of the fabric next to them instead of a flat blur. */
function retexture(px, redo, W, H) {
  const n = W * H;
  let x0 = W, x1 = -1, y0 = H, y1 = -1, c = 0;
  for (let i = 0; i < n; i++) if (redo[i] === 2) { const x = i % W, y = (i / W) | 0; c += 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (c < 60) return;
  // A copy of the cloth a little further away that covers most of the spot
  let best = null;
  const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && px[(y * W + x) * 4 + 3] > 250 && !redo[y * W + x];
  const spots = [];
  const step = Math.max(1, Math.floor(c / 900));
  for (let i = 0, k = 0; i < n; i++) if (redo[i] === 2 && k++ % step === 0) spots.push(i);
  for (const f of [0.1, 0.16, 0.24, 0.34, 0.46])
    for (let a = 0; a < 16; a++) {
      const dx = Math.round(Math.cos((a * Math.PI) / 8) * f * W);
      const dy = Math.round(Math.sin((a * Math.PI) / 8) * f * H);
      let hit = 0;
      for (const i of spots) if (solid((i % W) + dx, ((i / W) | 0) + dy)) hit += 1;
      let diff = 0;
      for (const i of spots) { const j = i + dy * W + dx; if (solid((i % W) + dx, ((i / W) | 0) + dy)) diff += Math.abs(px[i * 4] - px[j * 4]) + Math.abs(px[i * 4 + 1] - px[j * 4 + 1]) + Math.abs(px[i * 4 + 2] - px[j * 4 + 2]); }
      const score = hit / spots.length - f * 0.25 - diff / Math.max(1, hit) / 160;
      if (!best || score > best.score) best = { dx, dy, score, hit: hit / spots.length };
    }
  if (!best || best.hit < 0.35) return;
  // Its fine detail (picture minus its own blur) goes on top of the rebuilt colour
  const r = Math.max(3, Math.round(Math.min(W, H) * 0.03));
  for (let ch = 0; ch < 3; ch++) {
    const soft = blur(px, ch, W, H, r);
    const add = new Float32Array(n);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        if (redo[i] !== 2 || !solid(x + best.dx, y + best.dy)) continue;
        const j = (y + best.dy) * W + x + best.dx;
        add[i] = px[j * 4 + ch] - soft[j];
      }
    for (let i = 0; i < n; i++) if (add[i]) px[i * 4 + ch] += add[i];
  }
}

/** Local average of one colour channel over the visible pixels. */
function blur(px, ch, W, H, r) {
  const v = new Float32Array(W * H);
  const c = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > 200) { v[i] = px[i * 4 + ch]; c[i] = 1; }
  const box = (src) => {
    let s = src;
    for (const [n, m, sn, sm] of [[H, W, W, 1], [W, H, 1, W]]) {
      const o = new Float32Array(W * H);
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
  const a = box(v);
  const b = box(c);
  for (let i = 0; i < W * H; i++) a[i] = b[i] ? a[i] / b[i] : 0;
  return a;
}

/** Closes narrow gaps in an outline, as if the picture went on empty past its border. */
function closed(on, W, H, r) {
  const w = W + 2 * r;
  const big = new Uint8Array(w * (H + 2 * r));
  for (let y = 0; y < H; y++) big.set(on.subarray(y * W, (y + 1) * W), (y + r) * w + r);
  const c = boxMorph(boxMorph(big, w, H + 2 * r, r, true), w, H + 2 * r, r, false);
  const o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) o.set(c.subarray((y + r) * w + r, (y + r) * w + r + W), y * W);
  return o;
}

export function crop(img, x0, y0, w, h) {
  const o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const s = ((y + y0) * img.width + x0) * 4;
    o.set(img.data.subarray(s, s + w * 4), y * w * 4);
  }
  return { data: o, width: w, height: h };
}

/** Tiny holes are prints, buttons or labels the cut-out missed: they keep their own look. */
function keepPrints(on, outside, fill, W, H, limit) {
  const seen = new Uint8Array(W * H);
  const gap = (i) => !on[i] && !outside[i] && !fill[i] && !seen[i];
  for (let s = 0; s < W * H; s++) {
    if (!gap(s)) continue;
    const part = [s];
    seen[s] = 1;
    for (let n = 0; n < part.length; n++) {
      const i = part[n];
      for (const j of [i - 1, i + 1, i - W, i + W]) if (gap(j)) { seen[j] = 1; part.push(j); }
    }
    if (part.length < limit) for (const i of part) on[i] = 1;
  }
}

/** Empty pixels that can be reached from the border. */
function floodOutside(full, W, H) {
  const outside = new Uint8Array(W * H);
  const stack = [];
  const push = (i) => {
    if (!full[i] && !outside[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (i >= W) push(i - W);
    if (i < W * (H - 1)) push(i + W);
  }
  return outside;
}

/** Grows or shrinks a 0/1 mask by r pixels (square). */
export function boxMorph(src, w, h, r, grow) {
  const pass = (a, n, m, sn, sm) => {
    const o = new Uint8Array(a.length);
    for (let i = 0; i < n; i++) {
      let c = 0;
      const get = (j) => (j < 0 || j >= m ? (grow ? 0 : 1) : a[i * sn + j * sm]);
      for (let j = -r; j <= r; j++) c += get(j);
      for (let j = 0; j < m; j++) {
        o[i * sn + j * sm] = grow ? (c > 0 ? 1 : 0) : c === 2 * r + 1 ? 1 : 0;
        c += get(j + r + 1) - get(j - r);
      }
    }
    return o;
  };
  return pass(pass(src, h, w, w, 1), w, h, 1, w);
}

/** Recolours the marked pixels from the solid fabric around them, averaging at growing sizes. */
function inpaint(px, redo, W, H) {
  let w = W;
  let h = H;
  let a = new Float32Array(W * H * 4);
  for (let i = 0; i < W * H; i++)
    if (px[i * 4 + 3] >= 250 && !redo[i]) {
      a[i * 4] = px[i * 4];
      a[i * 4 + 1] = px[i * 4 + 1];
      a[i * 4 + 2] = px[i * 4 + 2];
      a[i * 4 + 3] = 1;
    }
  const levels = [{ a, w, h }];
  while (Math.max(w, h) > 2) {
    const nw = Math.max(1, w >> 1);
    const nh = Math.max(1, h >> 1);
    const b = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++) {
        let n = 0, r = 0, g = 0, bl = 0;
        for (let m = 0; m < 4; m++) {
          const j = (Math.min(h - 1, y * 2 + (m >> 1)) * w + Math.min(w - 1, x * 2 + (m & 1))) * 4;
          if (a[j + 3] > 0) {
            n += 1;
            r += a[j];
            g += a[j + 1];
            bl += a[j + 2];
          }
        }
        if (n) {
          const k = (y * nw + x) * 4;
          b[k] = r / n;
          b[k + 1] = g / n;
          b[k + 2] = bl / n;
          b[k + 3] = 1;
        }
      }
    a = b;
    w = nw;
    h = nh;
    levels.push({ a, w, h });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const lo = levels[l + 1];
    const hi = levels[l];
    for (let y = 0; y < hi.h; y++)
      for (let x = 0; x < hi.w; x++) {
        const k = (y * hi.w + x) * 4;
        if (hi.a[k + 3] > 0) continue;
        const fx = clamp((x + 0.5) / 2 - 0.5, 0, lo.w - 1);
        const fy = clamp((y + 0.5) / 2 - 0.5, 0, lo.h - 1);
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        let n = 0, r = 0, g = 0, bl = 0;
        for (let m = 0; m < 4; m++) {
          const wt = (m & 1 ? fx - ix : 1 - fx + ix) * (m >> 1 ? fy - iy : 1 - fy + iy);
          if (wt <= 0) continue;
          const j = (Math.min(lo.h - 1, iy + (m >> 1)) * lo.w + Math.min(lo.w - 1, ix + (m & 1))) * 4;
          if (lo.a[j + 3] > 0) {
            n += wt;
            r += lo.a[j] * wt;
            g += lo.a[j + 1] * wt;
            bl += lo.a[j + 2] * wt;
          }
        }
        if (n > 0) {
          hi.a[k] = r / n;
          hi.a[k + 1] = g / n;
          hi.a[k + 2] = bl / n;
          hi.a[k + 3] = 1;
        }
      }
  }
  const top = levels[0].a;
  for (let i = 0; i < W * H; i++)
    if (redo[i]) {
      px[i * 4] = top[i * 4];
      px[i * 4 + 1] = top[i * 4 + 1];
      px[i * 4 + 2] = top[i * 4 + 2];
      if (redo[i] === 2) px[i * 4 + 3] = 255;
    }
}

/** Solid stretches in one row, as [start, end) pairs. */
export function rowRuns(img, y, minLen) {
  const { data, width: w } = img;
  const out = [];
  let s = -1;
  for (let x = 0; x <= w; x++) {
    const on = x < w && data[(y * w + x) * 4 + 3] > SOLID;
    if (on && s < 0) s = x;
    if (!on && s >= 0) {
      if (x - s >= minLen) out.push([s, x]);
      s = -1;
    }
  }
  return out;
}

/** Reads one soft (bilinear) pixel at u, v into acc = [r, g, b, a], weighted by alpha. */
export function sample(img, u, v, acc) {
  const { data: d, width: w, height: h } = img;
  const uu = u - 0.5;
  const vv = v - 0.5;
  if (uu < -0.5 || vv < -0.5 || uu > w - 0.5 || vv > h - 0.5) return;
  const iu = Math.floor(uu);
  const iv = Math.floor(vv);
  const fu = uu - iu;
  const fv = vv - iv;
  for (let m = 0; m < 4; m++) {
    const x = clamp(iu + (m & 1), 0, w - 1);
    const y = clamp(iv + (m >> 1), 0, h - 1);
    const i = (y * w + x) * 4;
    const t = (m & 1 ? fu : 1 - fu) * (m >> 1 ? fv : 1 - fv) * d[i + 3];
    acc[0] += d[i] * t;
    acc[1] += d[i + 1] * t;
    acc[2] += d[i + 2] * t;
    acc[3] += t;
  }
}

/** Turns a picture by deg (clockwise on screen) and trims it. */
export function rotated(src, deg) {
  if (!deg) return src;
  const { width: w, height: h } = src;
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const n = Math.sin(a);
  const W = Math.ceil(Math.abs(w * c) + Math.abs(h * n)) + 2;
  const H = Math.ceil(Math.abs(w * n) + Math.abs(h * c)) + 2;
  const o = new Uint8ClampedArray(W * H * 4);
  const acc = [0, 0, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - W / 2;
      const dy = y + 0.5 - H / 2;
      const u = c * dx + n * dy + w / 2;
      const v = -n * dx + c * dy + h / 2;
      if (u < 0 || v < 0 || u > w || v > h) continue;
      acc[0] = acc[1] = acc[2] = acc[3] = 0;
      sample(src, u, v, acc);
      if (acc[3] < 1) continue;
      const j = (y * W + x) * 4;
      o[j] = acc[0] / acc[3];
      o[j + 1] = acc[1] / acc[3];
      o[j + 2] = acc[2] / acc[3];
      o[j + 3] = acc[3];
    }
  return prepare({ data: o, width: W, height: H }) || src;
}

/** Separate objects in a picture, biggest first (two shoes, two earrings). */
export function pieces(src, share = 0.3) {
  const { data, width: w, height: h } = src;
  const label = new Int32Array(w * h).fill(-1);
  const found = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (label[s] >= 0 || data[s * 4 + 3] <= SOLID) continue;
    const id = found.length;
    let size = 0;
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop();
      size += 1;
      const x = i % w;
      if (x > 0 && label[i - 1] < 0 && data[i * 4 - 1] > SOLID) { label[i - 1] = id; stack.push(i - 1); }
      if (x < w - 1 && label[i + 1] < 0 && data[i * 4 + 7] > SOLID) { label[i + 1] = id; stack.push(i + 1); }
      if (i >= w && label[i - w] < 0 && data[(i - w) * 4 + 3] > SOLID) { label[i - w] = id; stack.push(i - w); }
      if (i < w * (h - 1) && label[i + w] < 0 && data[(i + w) * 4 + 3] > SOLID) { label[i + w] = id; stack.push(i + w); }
    }
    found.push({ id, size });
  }
  if (!found.length) return [];
  found.sort((a, b) => b.size - a.size);
  return found
    .filter((f) => f.size >= found[0].size * share)
    .slice(0, 2)
    .map((f) => {
      const o = new Uint8ClampedArray(data);
      for (let i = 0; i < w * h; i++) if (label[i] >= 0 && label[i] !== f.id) o[i * 4 + 3] = 0;
      return prepare({ data: o, width: w, height: h });
    })
    .filter(Boolean);
}

/** Tilt of the long side in degrees (0 = level) and how much longer it is than the short side. */
export function tiltOf(src) {
  const { data, width: w, height: h } = src;
  let n = 0, mx = 0, my = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4 + 3] > SOLID) { n += 1; mx += x; my += y; }
  if (!n) return { deg: 0, ratio: 1 };
  mx /= n;
  my /= n;
  let a = 0, b = 0, c = 0;
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (data[(y * w + x) * 4 + 3] > SOLID) {
        a += (x - mx) ** 2;
        b += (x - mx) * (y - my);
        c += (y - my) ** 2;
      }
  const half = Math.sqrt(((a - c) / 2) ** 2 + b * b);
  const mid = (a + c) / 2;
  return { deg: (0.5 * Math.atan2(2 * b, a - c) * 180) / Math.PI, ratio: Math.sqrt((mid + half) / Math.max(1, mid - half)) };
}

/** Small 0/1 outline of a picture, for shape checks. */
function thumbMask(src, size) {
  const s = size / Math.max(src.width, src.height);
  const w = Math.max(1, Math.round(src.width * s));
  const h = Math.max(1, Math.round(src.height * s));
  const pts = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = Math.floor((y + 0.5) / s) * src.width + Math.floor((x + 0.5) / s);
      if (src.data[i * 4 + 3] > SOLID) pts.push([x, y]);
    }
  return pts;
}

/** How well the left half of an outline matches the right half, 0..1. */
export function symmetry(src) {
  const pts = thumbMask(src, 84);
  const key = new Set(pts.map(([x, y]) => y * 1000 + x));
  const mx = pts.reduce((s, p) => s + p[0], 0) / Math.max(1, pts.length);
  let best = 0;
  for (let a = Math.round(mx * 2) - 6; a <= mx * 2 + 6; a++) best = Math.max(best, pts.reduce((s, [x, y]) => s + (a - x >= 0 && key.has(y * 1000 + a - x) ? 1 : 0), 0) / Math.max(1, pts.length));
  return best;
}

/** Straightens clothes laid at an angle: finds the turn that makes left and right match best. */
export function upright(src, limit = 45) {
  const pts = thumbMask(src, 84);
  if (pts.length < 50) return { image: src, deg: 0 };
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const N = 128;
  const grid = new Uint8Array(N * N);
  const score = (deg) => {
    const a = (deg * Math.PI) / 180;
    const c = Math.cos(a);
    const n = Math.sin(a);
    grid.fill(0);
    const xs = [];
    for (const [x, y] of pts) {
      const u = Math.round(c * (x - mx) - n * (y - my)) + 64;
      const v = Math.round(n * (x - mx) + c * (y - my)) + 64;
      if (u >= 0 && v >= 0 && u < N && v < N) {
        grid[v * N + u] = 1;
        xs.push([u, v]);
      }
    }
    let best = 0;
    for (let axis = 124; axis <= 132; axis++) {
      let hit = 0;
      for (const [u, v] of xs) {
        const m = axis - u;
        if (m >= 0 && m < N && grid[v * N + m]) hit += 1;
      }
      best = Math.max(best, hit / xs.length);
    }
    return best;
  };
  const base = score(0);
  let top = { deg: 0, s: base };
  for (let d = -limit; d <= limit; d += 5) {
    const s = score(d) - Math.abs(d) * 0.0012;
    if (s > top.s) top = { deg: d, s };
  }
  for (let d = top.deg - 4; d <= top.deg + 4; d++) {
    const s = score(d) - Math.abs(d) * 0.0012;
    if (s > top.s) top = { deg: d, s };
  }
  if (Math.abs(top.deg) < 3 || top.s < base + 0.035) return { image: src, deg: 0 };
  return { image: rotated(src, top.deg), deg: top.deg };
}

/** The cloth of a piece as a square that repeats without seams: its main colour with its fine weave. */
export function fabricTile(src, size = 64) {
  const { data, width: w, height: h } = src;
  let best = null;
  for (let side = Math.floor(Math.min(w, h) * 0.45); side > 12 && !best; side = Math.floor(side * 0.8)) {
    for (const [fx, fy] of [[0.5, 0.55], [0.5, 0.7], [0.35, 0.6], [0.65, 0.6], [0.5, 0.35]]) {
      const x0 = clamp(Math.round(w * fx - side / 2), 0, w - side);
      const y0 = clamp(Math.round(h * fy - side / 2), 0, h - side);
      let ok = true;
      for (let y = y0; y < y0 + side && ok; y += 3) for (let x = x0; x < x0 + side; x += 3) if (data[(y * w + x) * 4 + 3] < 240) { ok = false; break; }
      if (ok) { best = { x0, y0, side }; break; }
    }
  }
  if (!best) return null;
  const n = size * 2;
  const o = new Uint8ClampedArray(n * n * 4);
  const acc = [0, 0, 0, 0];
  const k = best.side / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      acc[0] = acc[1] = acc[2] = acc[3] = 0;
      for (let m = 0; m < 4; m++) sample(src, best.x0 + (x + 0.25 + 0.5 * (m & 1)) * k, best.y0 + (y + 0.25 + 0.5 * (m >> 1)) * k, acc);
      if (!acc[3]) continue;
      for (const X of [x, n - 1 - x])
        for (const Y of [y, n - 1 - y]) {
          const j = (Y * n + X) * 4;
          o[j] = acc[0] / acc[3];
          o[j + 1] = acc[1] / acc[3];
          o[j + 2] = acc[2] / acc[3];
          o[j + 3] = 255;
        }
    }
  // Pockets, seams and folds would repeat as a pattern: keep only the main colour and the fine grain
  const px = [];
  for (let i = 0; i < w * h; i += 11) if (data[i * 4 + 3] > 240) px.push(i * 4);
  const main = [0, 1, 2].map((c) => median(px.map((i) => data[i + c])));
  for (let c = 0; c < 3; c++) {
    const soft = blur(o, c, n, n, 2);
    for (let i = 0; i < n * n; i++) o[i * 4 + c] = main[c] + clamp(o[i * 4 + c] - soft[i], -12, 12);
  }
  return { data: o, width: n, height: n };
}
