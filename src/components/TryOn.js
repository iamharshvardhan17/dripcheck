'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Thumb } from './OutfitFigure';

/*
 * "Try it on": a dark, faceless mannequin (woman or man) dressed in the chosen pieces.
 * Each piece is drawn in its own colour and shape (a tee has short sleeves, jeans reach
 * the ankle, a saree drapes over the shoulder), so people can see the whole look on a body.
 */

const BODY_KEY = 'capsul_tryon_body';

function readBodyChoice() {
  try {
    const v = localStorage.getItem(BODY_KEY);
    return v === 'woman' || v === 'man' ? v : null;
  } catch {
    return null;
  }
}
function saveBodyChoice(v) {
  try {
    localStorage.setItem(BODY_KEY, v);
  } catch {
    // Private mode: the choice just isn't remembered
  }
}

// ---------- Body geometry (viewBox 0 0 200 480, centre line x = 100) ----------

const CX = 100;
const BODIES = {
  woman: {
    sh: 33, waist: 20, hip: 33, waistY: 182, hipY: 236, crotchY: 262, kneeY: 360, ankleY: 452,
    kneeOut: 23, kneeIn: 6, ankleOut: 17, ankleIn: 9, arm: 12, neck: 8, rise: 6, headRx: 18, headRy: 23,
  },
  man: {
    sh: 40, waist: 28, hip: 30, waistY: 190, hipY: 240, crotchY: 266, kneeY: 362, ankleY: 452,
    kneeOut: 25, kneeIn: 6, ankleOut: 18, ankleIn: 8, arm: 15, neck: 10, rise: 12, headRx: 19, headRy: 24,
  },
};

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const ease = (a, b, t) => a + ((b - a) * (1 - Math.cos(Math.PI * clamp01(t)))) / 2;

/** Smoothly interpolates a value through [y, value] stops (sorted by y). */
function curve(y, stops) {
  if (y <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [y0, v0] = stops[i - 1];
    const [y1, v1] = stops[i];
    if (y <= y1) return ease(v0, v1, (y - y0) / (y1 - y0 || 1));
  }
  return stops[stops.length - 1][1];
}

/** y values from a to b (either direction), always including b. */
function steps(a, b, step = 6) {
  const out = [];
  const dir = b >= a ? 1 : -1;
  for (let y = a; dir > 0 ? y < b : y > b; y += step * dir) out.push(y);
  out.push(b);
  return out;
}

const torsoHalf = (B, y) =>
  curve(y, [[96, B.sh], [124, B.sh - 4], [B.waistY, B.waist], [B.hipY, B.hip], [B.crotchY, B.hip]]);
const legOuter = (B, y) =>
  curve(y, [[B.hipY, B.hip], [B.kneeY, B.kneeOut], [B.kneeY + 30, B.kneeOut + 0.5], [B.ankleY, B.ankleOut]]);
const legInner = (B, y) => curve(y, [[B.crotchY, 2], [B.kneeY, B.kneeIn], [B.ankleY, B.ankleIn]]);

const r1 = (n) => Math.round(n * 10) / 10;
const P = (x, y) => `${r1(x)} ${r1(y)}`;
const poly = (pts) => `M ${pts.map(([x, y]) => P(x, y)).join(' L ')} Z`;
const line = (pts) => `M ${pts.map(([x, y]) => P(x, y)).join(' L ')}`;

/** Closed shape from its left edge ([offset from centre, y], top to bottom), mirrored to the right. */
function mirrored(side, closeCmd = '') {
  const left = side.map(([dx, y]) => [CX - dx, y]);
  const right = [...side].reverse().map(([dx, y]) => [CX + dx, y]);
  return `M ${[...left, ...right].map(([x, y]) => P(x, y)).join(' L ')} ${closeCmd} Z`;
}

// Arms hang slightly away from the body: shoulder, elbow, wrist
const armPoints = (B, s) => [
  [CX + s * (B.sh - 3), 104],
  [CX + s * (B.sh + 8), 186],
  [CX + s * (B.sh + 12), 262],
];
const handAt = (B, s) => [CX + s * (B.sh + 13), 276];

/** The arm line from the shoulder down to endY (for sleeves). */
function alongArm(B, s, endY) {
  const pts = armPoints(B, s);
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (endY >= y1) {
      out.push(pts[i]);
      continue;
    }
    const t = (endY - y0) / (y1 - y0);
    out.push([x0 + (x1 - x0) * t, endY]);
    break;
  }
  return out;
}

// ---------- Colour helpers ----------

function hexToRgb(hex) {
  let h = String(hex || '').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const FALLBACK = '#9ca3af';
function mix(hex, target, t) {
  const a = hexToRgb(hex) || hexToRgb(FALLBACK);
  const b = hexToRgb(target);
  return toHex(a.map((v, i) => v + (b[i] - v) * t));
}
function lum(hex) {
  const [r, g, b] = hexToRgb(hex) || hexToRgb(FALLBACK);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
function colorDistance(a, b) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return Math.sqrt(x.reduce((sum, v, i) => sum + (v - y[i]) ** 2, 0));
}
const colorOf = (item) => (hexToRgb(item?.color) ? toHex(hexToRgb(item.color)) : FALLBACK);
// Outlines stay visible on the dark mannequin: light edges for dark clothes, dark edges otherwise
const edgeOf = (c) => (lum(c) < 0.3 ? mix(c, '#ffffff', 0.4) : mix(c, '#000000', 0.3));
const detailOf = (c) => (lum(c) < 0.3 ? mix(c, '#ffffff', 0.3) : mix(c, '#000000', 0.22));

// ---------- Drawing pieces ----------

function Cloth({ d, c, opacity }) {
  return (
    <g opacity={opacity}>
      <path d={d} fill={c} stroke={edgeOf(c)} strokeWidth="1.1" strokeLinejoin="round" />
      <path d={d} fill="url(#tryon-shade)" />
    </g>
  );
}
function Detail({ d, c, w = 1 }) {
  return <path d={d} fill="none" stroke={detailOf(c)} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}
function Sleeves({ B, endY, extra, c }) {
  const w = B.arm + extra;
  return [-1, 1].map((s) => {
    const d = line(alongArm(B, s, endY));
    return (
      <g key={s}>
        <path d={d} fill="none" stroke={edgeOf(c)} strokeWidth={w + 2.2} strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  });
}

/** Width of a top at height y: fitted follows the body, looser cuts hang straighter. */
function bodyWidth(B, y, fit) {
  const base = y <= B.crotchY ? torsoHalf(B, y) : B.hip + (y - B.crotchY) * 0.12;
  if (fit === 'fitted') return base;
  const roomy = fit === 'loose' ? 0.55 : 0.3;
  return Math.max(base, base * (1 - roomy) + (B.sh - 3) * roomy);
}

const NECK_DIP = { crew: 14, scoop: 26, v: 26, high: 6 };

function topShape(B, { hemY, fit = 'regular', neck = 'crew', pad = 2.5, strap = false, flare = 0, flareFrom }) {
  const top = strap
    ? [[B.neck + 3, 84], [B.neck + 10, 84], [B.sh - 7, 110], [torsoHalf(B, 124) + pad, 124]]
    : [[B.neck + 2, 78], [B.sh * 0.62 + 1, 82], [B.sh - 1, 87], [B.sh + pad, 97]];
  const from = flareFrom ?? B.waistY;
  const side = [
    ...top,
    ...steps(strap ? 130 : 104, hemY).map((y) => {
      let w = bodyWidth(B, y, fit) + pad;
      if (flare && y > from) w += ((y - from) / (hemY - from)) * flare;
      return [w, y];
    }),
  ];
  const [ldx, ly] = side[0];
  const dip = NECK_DIP[neck] ?? 14;
  const close =
    neck === 'v' ? `L ${P(CX, ly + dip)} L ${P(CX - ldx, ly)}` : `Q ${P(CX, ly + dip)} ${P(CX - ldx, ly)}`;
  return mirrored(side, close);
}

function skirtShape(B, { topY, hemY, flare = 14, pad = 3 }) {
  const side = steps(topY, hemY).map((y) => {
    let w = (y <= B.crotchY ? torsoHalf(B, y) : B.hip) + pad;
    if (y > B.hipY) w += ((y - B.hipY) / (hemY - B.hipY)) * flare;
    return [w, y];
  });
  return mirrored(side);
}

function pantsEdges(B, { pad = 2.5, cut = 'slim', flare = 0 }) {
  const t = (y) => clamp01((y - B.hipY) / (B.ankleY - B.hipY));
  const extra = (y) =>
    cut === 'flare' ? t(y) * flare : cut === 'balloon' ? Math.sin(Math.PI * Math.min(1, t(y) * 1.1)) * flare : 0;
  const outer = (y) => {
    if (y <= B.hipY) return torsoHalf(B, y) + pad;
    const w = cut === 'straight' && y > B.kneeY ? B.kneeOut : legOuter(B, y);
    return w + extra(y) + pad;
  };
  const inner = (y) => {
    const w = cut === 'straight' && y > B.kneeY ? B.kneeIn : legInner(B, y);
    return Math.max(0.6, w - extra(y) * 0.5 - pad);
  };
  return { outer, inner };
}

function pantsShape(B, { topY, hemY, ...opts }) {
  const { outer, inner } = pantsEdges(B, opts);
  const crotch = B.crotchY + 4;
  const left = [
    ...steps(topY, hemY).map((y) => [CX - outer(y), y]),
    ...steps(hemY, crotch).map((y) => [CX - inner(y), y]),
  ];
  const right = [
    ...steps(crotch, hemY).map((y) => [CX + inner(y), y]),
    ...steps(hemY, topY).map((y) => [CX + outer(y), y]),
  ];
  return poly([...left, [CX, crotch], ...right]);
}

/** A sash from the left shoulder down to the right hip (saree pallu, dupatta). */
function sashShape(B) {
  return poly([
    [CX - (B.sh - 1), 90],
    [CX - (B.sh - 26), 84],
    [CX + torsoHalf(B, B.waistY + 4) + 4, B.waistY],
    [CX + torsoHalf(B, B.waistY + 38) + 4, B.waistY + 40],
  ]);
}

const kind = (item) => String(item?.subcategory || '').toLowerCase().replace(/[^a-z]/g, '');

// ---------- Clothing styles ----------

const TOPS = {
  tshirt: { hem: (B) => B.hipY - 6, sleeve: 142, neck: 'crew' },
  polo: { hem: (B) => B.hipY - 6, sleeve: 142, neck: 'high', collar: true, placket: 'short' },
  shirt: { hem: (B) => B.hipY + 6, sleeve: 252, neck: 'v', collar: true, placket: 'full' },
  sweater: { hem: (B) => B.hipY - 2, sleeve: 254, neck: 'crew', fit: 'loose', rib: true },
  hoodie: { hem: (B) => B.hipY, sleeve: 254, neck: 'crew', fit: 'loose', rib: true, hood: true },
  tanktop: { hem: (B) => B.hipY - 8, sleeve: 0, neck: 'scoop', fit: 'fitted', strap: true },
  blouse: { hem: (B) => B.waistY + 24, sleeve: 136, neck: 'v', fit: 'fitted' },
  kurtatop: { hem: (B) => B.crotchY + 44, sleeve: 214, neck: 'v', placket: 'short', slits: true },
};

const BOTTOMS = {
  jeans: { cut: 'slim', pad: 2.5, hem: (B) => B.ankleY - 3, fly: true, pockets: true },
  chinos: { cut: 'straight', pad: 3, hem: (B) => B.ankleY - 5, fly: true },
  trousers: { cut: 'straight', pad: 3.5, hem: (B) => B.ankleY - 1, fly: true, crease: true },
  shorts: { cut: 'straight', pad: 3, hem: () => 312, fly: true },
  leggings: { cut: 'slim', pad: 1, hem: (B) => B.ankleY - 8 },
  palazzo: { cut: 'flare', flare: 18, pad: 3, hem: (B) => B.ankleY + 6 },
  skirt: { skirt: true, hem: (B) => B.kneeY - 10, flare: 16 },
};

const OUTER = {
  jacket: { hem: (B) => B.hipY - 2, sleeve: 256, gap: (B, hem) => [[80, B.neck + 2], [112, 9], [hem, 11]], collar: true },
  blazer: { hem: (B) => B.hipY + 14, sleeve: 256, gap: (B, hem) => [[80, B.neck + 2], [B.waistY, 1], [hem, 7]], lapel: true, button: true },
  coat: { hem: (B) => B.kneeY + 8, sleeve: 258, gap: (B, hem) => [[80, B.neck + 2], [B.waistY - 20, 1], [hem, 3]], lapel: true, buttons: true },
  cardigan: { hem: (B) => B.hipY + 4, sleeve: 252, fit: 'loose', gap: (B, hem) => [[80, B.neck + 2], [B.waistY - 10, 3], [hem, 8]], knit: true },
  windbreaker: { hem: (B) => B.hipY - 2, sleeve: 256, closed: true },
};

function drawTop(B, item, out) {
  const c = colorOf(item);
  const st = TOPS[kind(item)] || TOPS.tshirt;
  const hemY = st.hem(B);
  if (st.sleeve) out.sleeves.push(<Sleeves key="ts" B={B} endY={st.sleeve} extra={7} c={c} />);
  out.tops.push(<Cloth key="t" d={topShape(B, { hemY, fit: st.fit, neck: st.neck, strap: st.strap })} c={c} />);
  const hw = bodyWidth(B, hemY - 7, st.fit || 'regular') + 2.5;
  if (st.rib) out.tops.push(<Detail key="rib" c={c} d={line([[CX - hw, hemY - 7], [CX + hw, hemY - 7]])} />);
  if (st.hood) {
    out.tops.push(
      <Cloth key="hood" c={c} d={`M ${P(CX - B.neck - 13, 88)} Q ${P(CX, 62)} ${P(CX + B.neck + 13, 88)} Q ${P(CX, 80)} ${P(CX - B.neck - 13, 88)} Z`} />,
      <Detail key="str" c={c} d={`${line([[CX - 5, 90], [CX - 6, 128]])} ${line([[CX + 5, 90], [CX + 6, 128]])}`} />,
      <Detail key="pk" c={c} w={1.1} d={poly([[CX - 16, hemY - 40], [CX + 16, hemY - 40], [CX + 21, hemY - 12], [CX - 21, hemY - 12]])} />
    );
  }
  if (st.collar) {
    [-1, 1].forEach((s) =>
      out.tops.push(
        <Cloth key={`col${s}`} c={mix(c, '#000000', 0.06)} d={poly([[CX + s * (B.neck + 3), 76], [CX + s * 2, 96], [CX + s * (B.neck + 9), 93]])} />
      )
    );
  }
  if (st.placket) {
    const end = st.placket === 'full' ? hemY - 2 : 124;
    out.tops.push(<Detail key="pl" c={c} d={line([[CX, 98], [CX, end]])} />);
    steps(108, end - 6, 22).forEach((y, i) =>
      out.tops.push(<circle key={`b${i}`} cx={CX + 2.5} cy={y} r="1.3" fill={detailOf(c)} />)
    );
  }
  if (st.slits) {
    const w = bodyWidth(B, hemY, 'regular') + 2.5;
    out.tops.push(<Detail key="sl" c={c} d={`${line([[CX - w + 1, hemY], [CX - w + 2, hemY - 30]])} ${line([[CX + w - 1, hemY], [CX + w - 2, hemY - 30]])}`} />);
  }
}

function drawBottom(B, item, out) {
  const c = colorOf(item);
  const st = BOTTOMS[kind(item)] || BOTTOMS.trousers;
  const topY = B.waistY + B.rise;
  const hemY = st.hem(B);
  if (st.skirt) {
    out.bottoms.push(<Cloth key="sk" c={c} d={skirtShape(B, { topY, hemY, flare: st.flare })} />);
    const hw = torsoHalf(B, topY + 6) + 3;
    out.bottoms.push(<Detail key="wb" c={c} d={line([[CX - hw, topY + 6], [CX + hw, topY + 6]])} />);
    [-2, -1, 1, 2].forEach((k) =>
      out.bottoms.push(<Detail key={`f${k}`} c={c} w={0.8} d={line([[CX + k * 7, B.hipY + 6], [CX + k * 12, hemY - 3]])} />)
    );
    return;
  }
  const opts = { cut: st.cut, pad: st.pad, flare: st.flare };
  out.bottoms.push(<Cloth key="p" c={c} d={pantsShape(B, { topY, hemY, ...opts })} />);
  const { outer, inner } = pantsEdges(B, opts);
  out.bottoms.push(<Detail key="wb" c={c} d={line([[CX - outer(topY + 6), topY + 6], [CX + outer(topY + 6), topY + 6]])} />);
  if (st.fly) out.bottoms.push(<Detail key="fly" c={c} d={`M ${P(CX, topY + 6)} L ${P(CX, B.crotchY - 10)} Q ${P(CX - 1, B.crotchY - 4)} ${P(CX - 6, B.crotchY - 8)}`} />);
  if (st.pockets) {
    [-1, 1].forEach((s) => {
      const x0 = CX + s * (outer(topY + 8) - 1.5);
      out.bottoms.push(<Detail key={`pk${s}`} c={c} d={`M ${P(x0, topY + 9)} Q ${P(CX + s * 13, topY + 11)} ${P(CX + s * 12, topY + 7)}`} />);
    });
  }
  if (st.crease) {
    [-1, 1].forEach((s) =>
      out.bottoms.push(
        <Detail key={`cr${s}`} c={c} w={0.8} d={line(steps(B.hipY + 16, hemY - 4, 12).map((y) => [CX + s * ((outer(y) + inner(y)) / 2), y]))} />
      )
    );
  }
}

function drawOuter(B, item, out) {
  const c = colorOf(item);
  const st = OUTER[kind(item)] || OUTER.jacket;
  const hemY = st.hem(B);
  out.outerSleeves.push(<Sleeves key="os" B={B} endY={st.sleeve} extra={10} c={c} />);
  if (st.closed) {
    out.outer.push(
      <Cloth key="w" c={c} d={topShape(B, { hemY, fit: 'loose', neck: 'high', pad: 5 })} />,
      <Cloth key="wc" c={mix(c, '#000000', 0.06)} d={poly([[CX - (B.neck + 3), 70], [CX + B.neck + 3, 70], [CX + B.neck + 4, 84], [CX - (B.neck + 4), 84]])} />,
      <Detail key="z" c={c} w={1.2} d={line([[CX, 72], [CX, hemY]])} />
    );
    return;
  }
  const stops = st.gap(B, hemY);
  const gap = (y) => curve(y, stops);
  [-1, 1].forEach((s) => {
    const outerSide = [
      [B.neck + 2, 78],
      [B.sh * 0.62 + 1, 82],
      [B.sh - 1, 87],
      [B.sh + 5, 97],
      ...steps(104, hemY).map((y) => [bodyWidth(B, y, st.fit || 'regular') + 5, y]),
    ];
    const innerSide = steps(hemY, 80).map((y) => [gap(y), y]);
    out.outer.push(<Cloth key={`pn${s}`} c={c} d={poly([...outerSide, ...innerSide].map(([dx, y]) => [CX + s * dx, y]))} />);
    if (st.lapel) {
      out.outer.push(
        <Cloth key={`lp${s}`} c={mix(c, '#000000', 0.1)} d={poly([[B.neck + 2, 80], [B.neck + 14, 90], [gap(128) + 13, 126], [gap(150), 150], [gap(110), 110]].map(([dx, y]) => [CX + s * dx, y]))} />
      );
    }
    if (st.collar) {
      out.outer.push(
        <Cloth key={`cl${s}`} c={mix(c, '#000000', 0.08)} d={poly([[B.neck + 2, 77], [B.neck + 15, 85], [B.neck + 11, 104], [gap(112), 112]].map(([dx, y]) => [CX + s * dx, y]))} />
      );
    }
    if (st.knit) out.outer.push(<Detail key={`kn${s}`} c={c} d={line([[CX + s * (bodyWidth(B, hemY - 6, 'loose') + 5), hemY - 6], [CX + s * gap(hemY - 6), hemY - 6]])} />);
  });
  if (st.button) out.outer.push(<circle key="bt" cx={CX} cy={B.waistY + 6} r="2" fill={detailOf(c)} />);
  if (st.buttons) {
    [B.waistY - 4, B.waistY + 30, B.waistY + 64].forEach((y, i) =>
      out.outer.push(<circle key={`cb${i}`} cx={CX - 8} cy={y} r="2" fill={detailOf(c)} />, <circle key={`cc${i}`} cx={CX + 8} cy={y} r="2" fill={detailOf(c)} />)
    );
  }
}

function drawEthnic(B, item, out) {
  const c = colorOf(item);
  const k = kind(item);
  const blouse = (key) => {
    const bc = mix(c, '#000000', 0.18);
    out.sleeves.push(<Sleeves key={`${key}s`} B={B} endY={132} extra={6} c={bc} />);
    out.tops.push(<Cloth key={`${key}b`} c={bc} d={topShape(B, { hemY: B.waistY - 16, fit: 'fitted', neck: 'scoop', pad: 2 })} />);
  };
  if (k === 'saree') {
    out.bottoms.push(<Cloth key="dr" c={c} d={skirtShape(B, { topY: B.waistY - 4, hemY: B.ankleY + 8, flare: 6 })} />);
    [0, 1, 2, 3].forEach((i) =>
      out.bottoms.push(<Detail key={`pl${i}`} c={c} w={0.8} d={line([[CX - 6 + i * 4, B.hipY + 8], [CX - 11 + i * 7, B.ankleY + 6]])} />)
    );
    blouse('sb');
    out.over.push(<Cloth key="pal" c={mix(c, '#ffffff', 0.08)} d={sashShape(B)} />);
    return;
  }
  if (k === 'lehenga') {
    out.bottoms.push(<Cloth key="lh" c={c} d={skirtShape(B, { topY: B.waistY - 2, hemY: B.ankleY + 8, flare: 34 })} />);
    [-3, -1.5, 0, 1.5, 3].forEach((i) =>
      out.bottoms.push(<Detail key={`lf${i}`} c={c} w={0.8} d={line([[CX + i * 6, B.hipY + 6], [CX + i * 17, B.ankleY + 5]])} />)
    );
    blouse('lb');
    out.over.push(<Cloth key="dp" c={mix(c, '#ffffff', 0.35)} opacity={0.85} d={sashShape(B)} />);
    return;
  }
  if (k === 'salwarsuit') {
    out.bottoms.push(<Cloth key="sw" c={mix(c, '#000000', 0.08)} d={pantsShape(B, { topY: B.waistY + B.rise, hemY: B.ankleY - 2, cut: 'balloon', flare: 9, pad: 3 })} />);
    out.sleeves.push(<Sleeves key="ss" B={B} endY={232} extra={7} c={c} />);
    out.tops.push(<Cloth key="sk" c={c} d={topShape(B, { hemY: B.kneeY + 6, fit: 'fitted', neck: 'scoop', flare: 22 })} />);
    out.over.push(<Cloth key="sd" c={mix(c, '#ffffff', 0.3)} opacity={0.85} d={sashShape(B)} />);
    return;
  }
  if (k === 'sherwani') {
    const hemY = B.kneeY + 4;
    out.sleeves.push(<Sleeves key="shs" B={B} endY={256} extra={9} c={c} />);
    out.tops.push(
      <Cloth key="sh" c={c} d={topShape(B, { hemY, neck: 'high', pad: 4 })} />,
      <Cloth key="shc" c={mix(c, '#000000', 0.08)} d={poly([[CX - (B.neck + 3), 70], [CX + B.neck + 3, 70], [CX + B.neck + 4, 84], [CX - (B.neck + 4), 84]])} />,
      <Detail key="shl" c={c} d={line([[CX, 84], [CX, hemY]])} />
    );
    steps(94, B.waistY + 40, 16).forEach((y, i) => out.tops.push(<circle key={`shb${i}`} cx={CX + 2.5} cy={y} r="1.5" fill={detailOf(c)} />));
    return;
  }
  // Kurta (and anything else ethnic)
  const hemY = B.kneeY - 12;
  out.sleeves.push(<Sleeves key="ks" B={B} endY={240} extra={7} c={c} />);
  out.tops.push(<Cloth key="k" c={c} d={topShape(B, { hemY, neck: 'v' })} />, <Detail key="kp" c={c} d={line([[CX, 104], [CX, 128]])} />);
  const w = bodyWidth(B, hemY, 'regular') + 2.5;
  out.tops.push(<Detail key="ksl" c={c} d={`${line([[CX - w + 1, hemY], [CX - w + 2, hemY - 34]])} ${line([[CX + w - 1, hemY], [CX + w - 2, hemY - 34]])}`} />);
}

function drawShoes(B, item, out) {
  const c = colorOf(item);
  const k = kind(item);
  const y = B.ankleY;
  [-1, 1].forEach((s) => {
    const cx = CX + s * 14;
    const key = `sh${s}`;
    if (k === 'sandals') {
      out.shoes.push(
        <g key={key}>
          <path d={line([[cx - 10, y + 17], [cx + 10, y + 17]])} stroke={edgeOf(c)} strokeWidth="3" strokeLinecap="round" />
          <path d={line([[cx - 9, y + 5], [cx + 9, y + 5]])} stroke={c} strokeWidth="3" strokeLinecap="round" />
          <path d={line([[cx - 10, y + 11], [cx + 10, y + 11]])} stroke={c} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
      return;
    }
    if (k === 'heels') {
      out.shoes.push(
        <Cloth key={key} c={c} d={`M ${P(cx - 6.5, y + 1)} Q ${P(cx, y + 4)} ${P(cx + 6.5, y + 1)} L ${P(cx + 8, y + 10)} Q ${P(cx + 7, y + 17)} ${P(cx, y + 18)} Q ${P(cx - 7, y + 17)} ${P(cx - 8, y + 10)} Z`} />
      );
      return;
    }
    if (k === 'boots') {
      const shaft = [
        ...steps(404, y).map((yy) => [CX + s * (legOuter(B, yy) + 2.2), yy]),
        ...steps(y, 404).map((yy) => [CX + s * Math.max(0.6, legInner(B, yy) - 1.2), yy]),
      ];
      out.shoes.push(<Cloth key={`${key}s`} c={c} d={poly(shaft)} />);
    }
    const sporty = k === 'sneakers' || k === 'boots' || !k || !['formalshoes', 'flats', 'loafers'].includes(k);
    out.shoes.push(
      <Cloth
        key={key}
        c={c}
        d={
          sporty
            ? `M ${P(cx - 8, y - 4)} Q ${P(cx, y - 7)} ${P(cx + 8, y - 4)} L ${P(cx + 10, y + 8)} Q ${P(cx + 11, y + 17)} ${P(cx, y + 17)} Q ${P(cx - 11, y + 17)} ${P(cx - 10, y + 8)} Z`
            : `M ${P(cx - 8, y + 2)} Q ${P(cx, y + 5)} ${P(cx + 8, y + 2)} L ${P(cx + 9.5, y + 10)} Q ${P(cx + 9, y + 17)} ${P(cx, y + 17)} Q ${P(cx - 9, y + 17)} ${P(cx - 9.5, y + 10)} Z`
        }
      />
    );
    if (k === 'sneakers' || !k) {
      out.shoes.push(
        <Detail key={`${key}l`} c={c} w={1.6} d={line([[cx - 10.4, y + 13], [cx + 10.4, y + 13]])} />,
        <Detail key={`${key}x`} c={c} w={0.9} d={`${line([[cx - 3, y + 1], [cx + 3, y + 1]])} ${line([[cx - 3, y + 4.5], [cx + 3, y + 4.5]])}`} />
      );
    }
    if (k === 'loafers') out.shoes.push(<Detail key={`${key}l`} c={c} d={line([[cx - 6, y + 7], [cx + 6, y + 7]])} />);
    if (k === 'formalshoes') out.shoes.push(<ellipse key={`${key}g`} cx={cx - 3} cy={y + 10} rx="2.5" ry="1.5" fill="#ffffff" opacity="0.35" />);
  });
}

function drawAccessory(B, item, out, state) {
  const c = colorOf(item);
  const k = kind(item);
  const name = String(item.name || '').toLowerCase();
  if (k === 'bag' || (!k && /bag|purse|clutch|tote|satchel/.test(name))) {
    // First bag in the right hand, second in the left
    const s = state.bags++ === 0 ? 1 : -1;
    const [hx, hy] = handAt(B, s);
    const x0 = hx - 15 + s * 4;
    const y0 = hy + 8;
    const handle = `M ${P(x0 + 7, y0)} Q ${P(hx, hy - 18)} ${P(x0 + 23, y0)}`;
    out.hands.push(
      <g key={`bag${item.id}`}>
        <path d={handle} fill="none" stroke={edgeOf(c)} strokeWidth="4.2" strokeLinecap="round" />
        <path d={handle} fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" />
        <Cloth c={c} d={`M ${P(x0 + 5, y0)} L ${P(x0 + 25, y0)} Q ${P(x0 + 30, y0)} ${P(x0 + 30, y0 + 5)} L ${P(x0 + 30, y0 + 22)} Q ${P(x0 + 30, y0 + 27)} ${P(x0 + 25, y0 + 27)} L ${P(x0 + 5, y0 + 27)} Q ${P(x0, y0 + 27)} ${P(x0, y0 + 22)} L ${P(x0, y0 + 5)} Q ${P(x0, y0)} ${P(x0 + 5, y0)} Z`} />
        <Detail c={c} d={line([[x0 + 1, y0 + 10], [x0 + 29, y0 + 10]])} />
      </g>
    );
    return;
  }
  if (k === 'watch') {
    const [wx, wy] = armPoints(B, -1)[2];
    out.hands.push(
      <g key={`w${item.id}`}>
        <rect x={wx - (B.arm + 3) / 2} y={wy - 7} width={B.arm + 3} height="6" rx="2" fill={c} stroke={edgeOf(c)} strokeWidth="0.8" />
        <circle cx={wx} cy={wy - 4} r="3.2" fill="#e5e7eb" stroke={edgeOf(c)} strokeWidth="0.8" />
      </g>
    );
    return;
  }
  if (k === 'belt') {
    const y = state.hasBottom ? B.waistY + B.rise + 3 : B.waistY + 6;
    const hw = torsoHalf(B, y) + 3.5;
    out.mid.push(
      <g key={`bl${item.id}`}>
        <rect x={CX - hw} y={y - 2.5} width={hw * 2} height="5" rx="1" fill={c} stroke={edgeOf(c)} strokeWidth="0.8" />
        <rect x={CX - 4} y={y - 3.5} width="8" height="7" rx="1" fill="none" stroke="#d1d5db" strokeWidth="1.6" />
      </g>
    );
    return;
  }
  if (k === 'tie') {
    out.mid.push(
      <Cloth key={`tk${item.id}`} c={c} d={poly([[CX - 4, 90], [CX + 4, 90], [CX + 3, 98], [CX - 3, 98]])} />,
      <Cloth key={`tb${item.id}`} c={c} d={poly([[CX - 3, 98], [CX + 3, 98], [CX + 6.5, B.waistY - 4], [CX, B.waistY + 6], [CX - 6.5, B.waistY - 4]])} />
    );
    return;
  }
  if (k === 'scarf') {
    const wrap = `M ${P(CX - B.neck - 7, 80)} Q ${P(CX, 96)} ${P(CX + B.neck + 7, 80)}`;
    out.neck.push(
      <g key={`sc${item.id}`}>
        <Cloth c={c} d={poly([[CX + 3, 86], [CX + 12, 86], [CX + 14, 168], [CX + 4, 170]])} />
        <path d={wrap} fill="none" stroke={edgeOf(c)} strokeWidth="10" strokeLinecap="round" />
        <path d={wrap} fill="none" stroke={c} strokeWidth="8" strokeLinecap="round" />
      </g>
    );
    return;
  }
  if (k === 'sunglasses') {
    const lens = lum(c) > 0.7 ? mix(c, '#000000', 0.5) : c;
    out.neck.push(
      <g key={`sg${item.id}`}>
        {[-1, 1].map((s) => (
          <ellipse key={s} cx={CX + s * 7} cy={33} rx="6.2" ry="4.2" fill={lens} stroke={mix(lens, '#ffffff', 0.45)} strokeWidth="0.9" />
        ))}
        <path d={line([[CX - 1.5, 32], [CX + 1.5, 32]])} stroke={mix(lens, '#ffffff', 0.45)} strokeWidth="1" />
      </g>
    );
    return;
  }
  if (k === 'jewelry' || k === 'jewellery') {
    if (/neck|chain|pendant|mala/.test(name)) {
      out.neck.push(
        <g key={`nk${item.id}`}>
          <path d={`M ${P(CX - B.neck - 1, 80)} Q ${P(CX, 98)} ${P(CX + B.neck + 1, 80)}`} fill="none" stroke={c} strokeWidth="1.8" />
          <circle cx={CX} cy={89.5} r="2.4" fill={c} stroke={edgeOf(c)} strokeWidth="0.6" />
        </g>
      );
    } else if (/bracelet|bangle|kada|cuff/.test(name)) {
      const [wx, wy] = armPoints(B, 1)[2];
      out.hands.push(<rect key={`bg${item.id}`} x={wx - (B.arm + 2) / 2} y={wy - 6} width={B.arm + 2} height="3.5" rx="1.5" fill={c} stroke={edgeOf(c)} strokeWidth="0.6" />);
    } else {
      out.neck.push(
        <g key={`er${item.id}`}>
          {[-1, 1].map((s) => (
            <g key={s}>
              <path d={line([[CX + s * B.headRx, 42], [CX + s * B.headRx, 46]])} stroke={c} strokeWidth="1" />
              <circle cx={CX + s * B.headRx} cy={48.5} r="2.6" fill={c} stroke={edgeOf(c)} strokeWidth="0.6" />
            </g>
          ))}
        </g>
      );
    }
  }
  // Other accessories are listed under the figure but not drawn on it
}

function dress(B, items) {
  const out = { bottoms: [], shoes: [], sleeves: [], tops: [], over: [], mid: [], outerSleeves: [], outer: [], neck: [], hands: [] };
  const first = (cat) => items.find((i) => i.category === cat);
  const top = first('tops');
  const bottom = first('bottoms');
  const ethnic = first('ethnic');
  const shoes = first('shoes');
  const outer = first('outerwear');
  if (ethnic) drawEthnic(B, ethnic, out);
  if (top && !ethnic) drawTop(B, top, out);
  if (bottom && !ethnic) {
    // A top and bottom in the same colour would merge into one shape, so shade the bottom a little
    const close = top && colorDistance(colorOf(top), colorOf(bottom)) < 48;
    const c = colorOf(bottom);
    drawBottom(B, close ? { ...bottom, color: lum(c) < 0.3 ? mix(c, '#ffffff', 0.18) : mix(c, '#000000', 0.22) } : bottom, out);
  }
  if (shoes) drawShoes(B, shoes, out);
  if (outer) drawOuter(B, outer, out);
  const state = { bags: 0, hasBottom: Boolean(bottom && !ethnic) };
  items.filter((i) => i.category === 'accessories').forEach((a) => drawAccessory(B, a, out, state));
  return out;
}

/** The mannequin itself, dressed in `items`. */
export function Mannequin({ body = 'woman', items = [], className = '', title }) {
  const B = BODIES[body] || BODIES.woman;
  const o = dress(B, items);
  const torso = mirrored([
    [B.neck, 52],
    [B.neck, 80],
    [B.sh * 0.62, 84],
    [B.sh - 2, 88],
    [B.sh, 96],
    ...steps(102, B.crotchY).map((y) => [torsoHalf(B, y), y]),
  ]);
  const leg = (s) =>
    poly([
      ...steps(B.hipY, B.ankleY, 8).map((y) => [CX + s * legOuter(B, y), y]),
      ...steps(B.ankleY, B.crotchY, 8).map((y) => [CX + s * legInner(B, y), y]),
    ]);
  const label =
    title ||
    `${body === 'man' ? 'Man' : 'Woman'} mannequin${items.length ? ` wearing ${items.map((i) => i.name).join(', ')}` : ''}`;

  return (
    <svg viewBox="0 0 200 480" role="img" aria-label={label} className={className}>
      <defs>
        <linearGradient id="tryon-skin" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#4a4f58" />
          <stop offset="0.45" stopColor="#2b2e34" />
          <stop offset="1" stopColor="#1a1c20" />
        </linearGradient>
        <linearGradient id="tryon-shade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="0.4" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.7" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {/* Floor shadow */}
      <ellipse cx={CX} cy={B.ankleY + 21} rx="48" ry="5" fill="#000000" opacity="0.12" />

      {/* Body */}
      <g fill="url(#tryon-skin)">
        {body === 'woman' && <circle cx={CX} cy={11} r="9" />}
        <ellipse cx={CX} cy={36} rx={B.headRx} ry={B.headRy} />
        <path d={torso} />
        <path d={leg(-1)} />
        <path d={leg(1)} />
        {[-1, 1].map((s) => (
          <ellipse key={s} cx={CX + s * 14} cy={B.ankleY + 10} rx="8.5" ry="7.5" />
        ))}
      </g>

      {o.bottoms}
      {o.shoes}

      {/* Arms hang in front of skirts and wide trousers */}
      <g>
        {[-1, 1].map((s) => (
          <g key={s}>
            <path d={line(armPoints(B, s))} fill="none" stroke="url(#tryon-skin)" strokeWidth={B.arm} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
      </g>

      {o.sleeves}
      {o.tops}
      {o.over}
      {o.mid}
      {o.outerSleeves}
      {o.outer}
      {o.neck}
      {/* Hands stay in front of long or flared clothes */}
      {[-1, 1].map((s) => (
        <ellipse key={`hand${s}`} cx={handAt(B, s)[0]} cy={handAt(B, s)[1]} rx={B.arm * 0.55} ry={B.arm * 0.95} fill="url(#tryon-skin)" />
      ))}
      {o.hands}
    </svg>
  );
}

/** Bottom sheet (phone) / dialog (desktop) showing the outfit on the mannequin. */
export default function TryOnModal({ items, onClose }) {
  const [body, setBody] = useState(null);
  const [ready, setReady] = useState(false);
  const closeRef = useRef(null);
  const open = Array.isArray(items) && items.length > 0;

  useEffect(() => {
    if (!open) return undefined;
    setBody(readBodyChoice());
    setReady(true);
    const opener = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      opener?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  // Runs once the sheet is on screen, and again when the woman/man question gives way to the figure
  const answered = Boolean(body);
  useEffect(() => {
    if (open && ready) closeRef.current?.focus({ preventScroll: true });
  }, [open, ready, answered]);

  if (!open || !ready) return null;

  const choose = (v) => {
    saveBodyChoice(v);
    setBody(v);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-gray-900/50 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tryon-title"
        className="relative w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-fade-in"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="tryon-title" className="text-base font-bold text-gray-900">
            {body ? 'How it looks on you' : 'Show your outfit on'}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 -mr-2 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!body ? (
          <div>
            <p className="text-sm text-gray-500 mb-4">Pick a body so we can dress it in your outfit. You can change it any time.</p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { v: 'woman', label: 'Woman' },
                { v: 'man', label: 'Man' },
              ].map(({ v, label }) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => choose(v)}
                  className="rounded-2xl border-2 border-gray-100 hover:border-brand-500 focus:border-brand-500 focus:outline-none bg-gradient-to-b from-gray-50 to-gray-100 pt-4 pb-3 flex flex-col items-center gap-2 transition-colors"
                >
                  <Mannequin body={v} className="h-40 w-auto" title={`${label} mannequin`} />
                  <span className="text-sm font-semibold text-gray-900">{label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div role="radiogroup" aria-label="Mannequin" className="flex justify-center mb-3">
              <div className="inline-flex p-1 rounded-full bg-gray-100">
                {[
                  { v: 'woman', label: 'Woman' },
                  { v: 'man', label: 'Man' },
                ].map(({ v, label }) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={body === v}
                    onClick={() => choose(v)}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      body === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-b from-gray-50 to-gray-200/70 flex justify-center py-4">
              <Mannequin key={body} body={body} items={items} className="h-[min(56vh,440px)] w-auto animate-fade-in" />
            </div>

            <ul className="mt-4 flex flex-wrap gap-2">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-gray-50 border border-gray-100">
                  <Thumb item={item} className="w-7 h-7 rounded-full" />
                  <span className="text-xs font-medium text-gray-800 max-w-[9rem] truncate">{item.name}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-gray-400">A preview using each piece&rsquo;s colour and type.</p>
          </div>
        )}
      </div>
    </div>
  );
}
