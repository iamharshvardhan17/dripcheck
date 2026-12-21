/*
 * Dresses the mannequin: decides how each kind of piece is worn, fits its photo to the body
 * and stacks everything in the right order (shirt under jacket, shoes under trousers...).
 * A piece without a usable photo is replaced by a similar garment in its own fabric or colour.
 */
import { BODY, FRAME, armPoint, blank, clipHand, fitAt, fitLong, fitPants, fitShoes, fitSkirt, fitTop, lay, lowerSleeves, placeHand, tuckBody, tuckInner } from './fit';
import { at, fabricTile, pieces, rotated, tiltOf, upright } from './pixels';
import { wearable } from './shape';
import { drawExtra, dye, matches, standInFor } from './standin';

const lower = (v) => String(v || '').toLowerCase();
const S = FRAME.scale;

// Highest and lowest place the hem may end up, in frame units
const HEMS = {
  tops: [182, 264], 'kurta top': [215, 300],
  dress: [285, 420], outerwear: [190, 285], coat: [255, 385],
  kurta: [285, 372], sherwani: [300, 385], 'salwar suit': [300, 400],
};

/** Fits one piece. Returns { image, ... }, { fabric } when only the cloth is usable, or null. */
export function fitPiece(item, cut, B, adjust = {}) {
  const { category } = item;
  const sub = lower(item.subcategory);
  const opts = { ...cut.fit, ...adjust, grow: (cut.fit?.grow || 1) * (adjust.grow || 1) };
  let src = cut.image;
  const flat = !cut.worn;

  // A pair heaped together from above can't stand on the feet
  if (category === 'shoes' && (opts.show === 'similar' || (!opts.show && !cut.fit && heaped(src, sub)))) {
    const tile = fabricTile(src);
    return tile ? { fabric: tile } : null;
  }
  if (category === 'shoes') return fitShoes(src, B, { upright: sub === 'heels' || sub === 'boots', length: sub === 'boots' ? 38 : 42, ...opts });
  if (category === 'accessories') return { image: null, cut: src, accessory: sub };

  if (!opts.straight) src = upright(src, category === 'bottoms' ? 60 : 45).image;
  if (opts.show === 'similar' || (opts.show !== 'photo' && !wearable(cut, src, category, sub))) {
    const tile = fabricTile(src);
    return tile ? { fabric: tile } : null;
  }
  if (category === 'bottoms') {
    if (sub === 'skirt') return fitSkirt(src, B, opts);
    return fitPants(src, B, { short: sub === 'shorts', hemDrop: sub === 'leggings' ? 0 : 5, ...opts });
  }
  const tall = flat ? 1.16 : 1;
  const extend = (cut.cutOff?.bottom || 0) > 0.3;
  const hang = (s) => (flat ? lowerSleeves(s) : s);
  if (category === 'ethnic') {
    const whole = sub === 'saree' || (cut.worn && !['kurta', 'sherwani'].includes(sub) && src.height > src.width * 1.35) || (sub === 'lehenga' && src.height > src.width * 1.2);
    if (opts.whole ?? whole) return fitLong(src, B, { auto: !cut.fit, ...opts });
    return fitTop(hang(src), B, { tall, extend, width: 1.02, hem: HEMS[sub] || HEMS.kurta, ...opts });
  }
  if (category === 'outerwear') {
    const coat = sub === 'coat' || /\bcoat\b|trench|parka/.test(lower(item.name));
    return fitTop(hang(src), B, { tall, extend, width: 1.08, hem: coat ? HEMS.coat : HEMS.outerwear, ...opts });
  }
  if (category === 'tops') {
    const roomy = /hoodie|sweat/.test(sub) ? 1.04 : 1;
    return fitTop(hang(src), B, { tall, extend, width: roomy, hem: HEMS[sub] || HEMS.tops, ...opts });
  }
  return null;
}

function heaped(src, sub) {
  if (sub === 'heels' || sub === 'boots') return false;
  const parts = pieces(src, 0.45);
  if (parts.length === 2 && parts.every((p) => p.height > p.width * 1.15)) return false;
  const p = parts[0];
  return !p || (p.width / p.height < 1.25 && tiltOf(p).ratio < 1.5);
}

const handPoint = (B, side, sl) => {
  if (sl?.hidden) return armPoint(B, side, 14, B.upper + B.fore + 15);
  if (sl?.long) {
    const a = (Math.max(-4, sl.dir) * Math.PI) / 180;
    return [sl.tip[0] + side * Math.sin(a) * 15, sl.tip[1] + Math.cos(a) * 15];
  }
  return armAt(B, side, sl, B.upper + B.fore + 15);
};

/** Point on the arm as it is shown: turned and slid to fit its sleeve. */
const armAt = (B, side, sl, len) => {
  const p = armPoint(B, side, sl?.angle ?? 14, len);
  return [p[0] + side * (sl?.shift || 0), p[1]];
};

const copy = (img) => ({ ...img, data: new Uint8ClampedArray(img.data) });

/** The body with each arm in the position its sleeve needs. */
async function bodyFor(name, B, sides, art) {
  const pick = (side) => (sides[side]?.long || sides[side]?.hidden ? 'noarms' : String(sides[side]?.angle ?? 14));
  const left = await art(`${name}-${pick(-1)}`);
  const right = pick(1) === pick(-1) ? left : await art(`${name}-${pick(1)}`);
  const out = copy(left);
  if (right !== left) {
    const { width: W, height: H } = out;
    const mid = W / 2;
    for (let y = 0; y < H; y++) out.data.set(right.data.subarray((y * W + mid) * 4, (y + 1) * W * 4), (y * W + mid) * 4);
  }
  for (const side of [-1, 1]) slideArm(out, B, side, sides[side]);
  return out;
}

/** Moves the arm in or out a little, so it comes out of the middle of a short sleeve. */
function slideArm(img, B, side, sl) {
  const by = Math.round((sl?.shift || 0) * S);
  if (!by || sl.long || sl.hidden) return;
  const { width: W, height: H, data } = img;
  const cx = W / 2;
  const rad = (sl.angle * Math.PI) / 180;
  for (let y = 118 * S; y < 270 * S && y < H; y++) {
    const inner = B.joint[0] + Math.tan(rad) * (y / S - B.joint[1]) - B.arm / 2;
    const gap = Math.round(Math.max(at(B.half, y / S) + 1, (at(B.half, y / S) + inner) / 2) * S);
    const row = [];
    for (let d = gap; d < cx; d++) row.push(data.slice((y * W + cx + side * d - (side < 0 ? 1 : 0)) * 4, (y * W + cx + side * d - (side < 0 ? 1 : 0)) * 4 + 4));
    for (let d = gap; d < cx; d++) {
      const from = row[d - gap - by];
      const j = (y * W + cx + side * d - (side < 0 ? 1 : 0)) * 4;
      if (from) data.set(from, j);
      else data[j + 3] = 0;
    }
  }
}

/** Only the part of a picture inside a circle (a hand closing over a bag's handle). */
function around(img, [cx, cy], r) {
  const o = blank();
  const { width: W, height: H } = o;
  for (let y = Math.max(0, Math.floor((cy - r) * S)); y < Math.min(H, (cy + r) * S); y++)
    for (let x = Math.max(0, Math.floor((cx - r) * S)); x < Math.min(W, (cx + r) * S); x++)
      if (Math.hypot(x / S - cx, y / S - cy) < r) {
        const i = (y * W + x) * 4;
        o.data.set(img.data.subarray(i, i + 4), i);
      }
  return o;
}

/** Arms and hands only, to show in front of a wide skirt. */
function armsOf(img) {
  const o = copy(img);
  const { width: W, height: H } = o;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (y > 246 * S || Math.abs(x - FRAME.cx * S) < 48 * S) o.data[(y * W + x) * 4 + 3] = 0;
  return o;
}

/** The head alone, to show in front of a hood that hangs behind it. */
function headOf(img) {
  const o = copy(img);
  const { width: W, height: H } = o;
  for (let y = 0; y < H; y++) {
    const k = Math.min(1, Math.max(0, (74 - y / S) / 4));
    if (k < 1) for (let x = 0; x < W; x++) o.data[(y * W + x) * 4 + 3] *= k;
  }
  return o;
}

/**
 * name:  'woman' | 'man'
 * list:  [{ item, cut, adjust }] where cut is { image, worn, fit } or null
 * art:   async (name) => picture of the body ('woman-14', 'woman-hand'...)
 * clothes: async (name) => picture of a sample garment, used as a stand-in
 * pause: async () => void, called between heavy steps so the page stays responsive
 *
 * Resolves to { image, standIns: { id: 'fabric' | 'colour' }, missing: [items that can't be shown] }
 */
export async function dressLook({ name, list, art, clothes, pause = async () => {} }) {
  const B = BODY[name] || BODY.woman;
  const first = (cat) => list.find((p) => p.item.category === cat);
  const ethnic = first('ethnic');
  const wholeLook = ethnic && !['kurta', 'sherwani'].includes(lower(ethnic.item.subcategory));
  // A kurta or sherwani without trousers would leave the legs bare
  const example = ethnic && !wholeLook && !first('bottoms');
  if (example) list = [...list, { item: { id: '_trousers', name: 'Trousers', category: 'bottoms', subcategory: 'trousers', color: '#F5F5DC' }, cut: null, adjust: {} }];
  const worn = [first('shoes'), !wholeLook && first('bottoms'), ethnic || first('tops'), first('outerwear'), ...list.filter((p) => p.item.category === 'accessories')].filter(Boolean);

  const fits = new Map();
  const standIns = {};
  for (const p of worn) {
    await pause();
    let f = null;
    try {
      f = p.cut && fitPiece(p.item, p.cut, B, p.adjust);
    } catch {
      f = null; // an outline we can't read
    }
    if (!f || f.fabric) {
      const kind = p.item.category === 'accessories' && lower(p.item.subcategory) !== 'bag' ? null : standInFor(p.item);
      if (!kind) continue;
      const tile = f?.fabric && matches(f.fabric, p.item.color) ? f.fabric : null;
      const { name: picture, trim, short, worn: onBody, ...fit } = kind;
      delete p.adjust?.show;
      p.cut = { image: dye(await clothes(picture), { color: p.item.color, tile, trim, short }), worn: onBody, fit };
      standIns[p.item.id] = tile ? 'fabric' : 'colour';
      f = fitPiece(p.item, p.cut, B, p.adjust);
    }
    if (f) fits.set(p.item.id, f);
  }
  const fit = (p) => (p ? fits.get(p.item.id) : null);
  const shoes = fit(first('shoes'));
  const bottom = wholeLook ? null : fit(first('bottoms'));
  const topPiece = ethnic || first('tops');
  const top = fit(topPiece);
  const outerPiece = first('outerwear');
  const outer = fit(outerPiece);

  // The outermost sleeves decide where the arms go
  const sides = {};
  for (const side of [-1, 1]) {
    const own = outer?.sleeves[side] || top?.sleeves?.[side];
    sides[side] = own || null;
  }
  // A sleeve folded over the front or behind: that arm is inside the garment, so it isn't shown
  const lead = outer || top;
  const longKind = /sweat|hoodie|jacket|blazer|coat|cardigan|windbreaker|sherwani/.test(lower((outer ? outerPiece : topPiece)?.item.subcategory));
  if (lead && !lead.long && !(outer ? outerPiece : topPiece).cut.fit?.sleeveless)
    for (const side of [-1, 1]) {
      const other = sides[-side];
      const folded = other?.long && (!sides[side] || sides[side].length < other.length * 0.7);
      if (folded || (longKind && !sides[side] && (!other || other.hidden))) sides[side] = { hidden: true };
    }
  const extras = worn.filter((p) => p.item.category === 'accessories').map((p) => {
    const placed = fits.has(p.item.id) ? placeExtra(p, fits.get(p.item.id).cut, B, sides) : null;
    if (placed?.image) return placed;
    const made = drawExtra(lower(p.item.subcategory), lower(p.item.name), p.item.color, B, sides);
    if (made) standIns[p.item.id] = 'colour';
    return { piece: p, ...(made || {}) };
  });
  const placedExtras = extras.filter((e) => e.image);
  const shown = new Set([...fits.keys()].filter((id) => !extras.some((e) => e.piece.item.id === id)).concat(placedExtras.map((e) => e.piece.item.id)));
  const missing = worn.filter((p) => !shown.has(p.item.id)).map((p) => p.item);

  const hand = sides[-1]?.long || sides[1]?.long ? await art(`${name}-hand`) : null;
  const body = await bodyFor(name, B, sides, art);
  if (outer) tuckBody(body, B, outer);
  if (top && !top.long) tuckBody(body, B, outer ? { ...top, sleeves: {} } : top);
  if (top && outer) tuckInner(top, outer, B);

  const cur = copy(body);
  const add = (image, shadow) => lay(cur, image, shadow);

  await pause();
  if (shoes) add(shoes.image);
  if (bottom) add(bottom.image);
  if ((bottom?.half || 0) > 46) add(armsOf(body), 0);
  const reach = (side) => clipHand(placeHand(hand, B, side, sides[side]), lead, side);
  for (const side of [-1, 1]) if (hand && sides[side]?.long) add(reach(side), 0);
  await pause();
  for (const e of placedExtras) if (e.layer === 'under') add(e.image);
  if (top) add(top.image);
  if (top?.hood && !outer) add(headOf(body), 0);
  for (const e of placedExtras) if (e.layer === 'mid') add(e.image);
  if (outer) add(outer.image);
  if (outer?.hood) add(headOf(body), 0);
  for (const e of placedExtras)
    if (e.layer === 'front') {
      add(e.image, e.shadow);
      // Fingers close over the handle
      if (e.grip) add(sides[e.grip.side]?.long ? around(reach(e.grip.side), e.grip.at, 13) : around(body, e.grip.at, 13), 0);
    }
  return { image: cur, standIns, missing };
}

/** Where small things go. Returns { image } only when the photo can really be worn there. */
function placeExtra(piece, cut, B, sides) {
  const k = piece.item.subcategory ? lower(piece.item.subcategory) : '';
  const name = lower(piece.item.name);
  const a = { ...piece.cut.fit, ...piece.adjust };
  const g = a.grow || 1;
  const mx = a.dx || 0;
  const my = a.dy || 0;
  const src = a.tilt ? rotated(cut, a.tilt) : cut;
  const tall = src.height / src.width;
  const out = (image, layer = 'front', more = {}) => ({ piece, image, layer, ...more });

  if (k === 'bag' || (!k && /bag|purse|clutch|tote|satchel/.test(name))) {
    piece.cut.side = sides.bagSide = sides.bagSide === 1 ? -1 : 1; // first bag in one hand, second in the other
    const side = sides.bagSide;
    const p = handPoint(B, side, sides[side]);
    const image = fitAt(src, { x: p[0] + mx, y: p[1] + my + 1, w: 60 * g, h: 64 * g, ay: a.handle ?? 0.03 });
    return out(image, 'front', { grip: { side, at: p } });
  }
  if (k === 'watch') {
    const sl = sides[-1];
    if (sl?.long) return out(null);
    const p = armAt(B, -1, sl, B.upper + B.fore - 4);
    return out(fitAt(src, { x: p[0] + mx, y: p[1] + my, w: (B.arm - 3) * g, h: 20 * g }));
  }
  if (k === 'sunglasses' && tall < 0.75) return out(fitAt(src, { x: FRAME.cx + mx, y: B.eyeY + my, w: 33 * g, h: 18 * g }), 'front', { shadow: 0 });
  if (k === 'tie' && tall > 2.4) return out(fitAt(src, { x: FRAME.cx + mx, y: B.neckY + 4 + my, w: 17 * g, h: 100 * g, ay: 0 }), 'mid');
  if (k === 'scarf' && tall > 1.4) return out(fitAt(src, { x: FRAME.cx + mx, y: B.neckY - 8 + my, w: 46 * g, h: 120 * g, ay: 0 }));
  if (k === 'jewelry' || k === 'jewellery') {
    if (/neck|chain|pendant|mala|choker/.test(name)) return out(fitAt(src, { x: FRAME.cx + mx, y: B.neckY - 3 + my, w: 36 * g, h: 46 * g, ay: 0 }));
    if (/bracelet|bangle|kada|cuff|ring\b/.test(name) && !/earring/.test(name)) {
      if (sides[1]?.long) return out(null);
      const p = armAt(B, 1, sides[1], B.upper + B.fore - 4);
      return out(fitAt(src, { x: p[0] + mx, y: p[1] + my, w: (B.arm - 2) * g, h: 12 * g }));
    }
    const two = pieces(src, 0.5);
    if (!two.length) return out(null);
    const image = blank();
    for (const side of [-1, 1]) fitAt(two[side > 0 && two[1] ? 1 : 0], { x: FRAME.cx + mx + side * B.earX, y: B.earY + 2 + my, w: 10 * g, h: 15 * g, ay: 0, flip: side }, image);
    return out(image);
  }
  return out(null); // belts and the like are drawn
}
