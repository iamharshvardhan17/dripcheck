/*
 * The heavy part of "Try it on". It runs in a worker (or on the page where workers can't draw).
 * Photos are not uploaded for this: the two small models are downloaded once and run here.
 */
import { cutPhoto } from './cut';
import { mainColors } from './color';
import { prepare } from './pixels';
import { dressLook } from './dress';

const base = () => `${self.location.origin}/tryon/`;

function canvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}

async function pixels(blob, max = 0) {
  const bmp = await createImageBitmap(blob);
  const k = max ? Math.min(1, max / Math.max(bmp.width, bmp.height)) : 1;
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const g = canvas(w, h).getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return { data: g.getImageData(0, 0, w, h).data, width: w, height: h }; // a plain object, safe to copy
}

const loaded = new Map();
/** A picture from public/tryon, kept in memory. */
function picture(path) {
  if (!loaded.has(path)) {
    const p = fetch(base() + path).then((r) => {
      if (!r.ok) throw new Error(`Missing ${path}`);
      return r.blob();
    }).then((b) => pixels(b));
    p.catch(() => loaded.delete(path));
    loaded.set(path, p);
  }
  return loaded.get(path);
}

let models = null;
function loadModels() {
  if (!models) {
    models = (async () => {
      const ort = await import(/* webpackIgnore: true */ `${base()}ort/ort.wasm.min.mjs`);
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = `${base()}ort/`;
      const open = (f) => ort.InferenceSession.create(`${base()}models/${f}.onnx`, { executionProviders: ['wasm'] });
      const subject = await open('subject');
      const parts = await open('parts');
      return { ort, subject, parts };
    })();
    models.catch(() => { models = null; }); // offline: try again next time
  }
  return models;
}

function scaled(photo, size) {
  const a = canvas(photo.width, photo.height);
  a.getContext('2d').putImageData(new ImageData(photo.data, photo.width, photo.height), 0, 0);
  const g = canvas(size, size).getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(a, 0, 0, size, size);
  return g.getImageData(0, 0, size, size).data;
}

async function readPhoto(photo) {
  const { ort, subject, parts } = await loadModels();
  const run = async (model, data, dims) => {
    const out = await model.run({ [model.inputNames[0]]: new ort.Tensor('float32', data, dims) });
    return out[model.outputNames[0]].data;
  };
  let n = 320 * 320;
  let px = scaled(photo, 320);
  let top = 1;
  for (let i = 0; i < n * 4; i++) if (i % 4 !== 3 && px[i] > top) top = px[i];
  let x = new Float32Array(n * 3);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (px[i * 4 + c] / top - mean[c]) / std[c];
  const s = await run(subject, x, [1, 3, 320, 320]);
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, s[i]); hi = Math.max(hi, s[i]); }
  const stands = new Uint8Array(n);
  for (let i = 0; i < n; i++) stands[i] = ((s[i] - lo) / (hi - lo || 1)) * 255;

  n = 256 * 256;
  px = scaled(photo, 256);
  x = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[i * 3 + c] = px[i * 4 + c] / 255;
  const l = await run(parts, x, [1, 256, 256, 3]);
  const kinds = new Uint8Array(n * 6);
  for (let i = 0; i < n; i++) {
    let m = -Infinity;
    for (let c = 0; c < 6; c++) m = Math.max(m, l[i * 6 + c]);
    let t = 0;
    for (let c = 0; c < 6; c++) t += Math.exp(l[i * 6 + c] - m);
    for (let c = 0; c < 6; c++) kinds[c * n + i] = (Math.exp(l[i * 6 + c] - m) / t) * 255 + 0.5;
  }
  return { subject: { data: stands, width: 320, height: 320 }, parts: { data: kinds, width: 256, height: 256 } };
}

const recent = new Map(); // photo and model answers, so a tap in the fix panel is quick

/** A photo whose background was removed before: its see-through part already says where the garment is. */
function alreadyCut({ data, width, height }) {
  const mask = new Uint8Array(width * height);
  let on = 0;
  for (let i = 0; i < mask.length; i++) if (data[i * 4 + 3] > 127) { mask[i] = 1; on += 1; }
  const share = on / mask.length;
  if (share > 0.97 || share < 0.02) return null; // an ordinary photo
  const image = prepare({ data: new Uint8ClampedArray(data), width, height });
  return image && { image, worn: false, share, cutOff: { top: 0, bottom: 0, left: 0, right: 0 }, mask: { data: mask, width, height } };
}

function onWhite({ data }) {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * a + 255 * (1 - a);
    data[i + 3] = 255;
  }
}

/** Cuts the garment out of a photo. Resolves to { image, worn, cutOff, mask, colors } or null. */
export async function cut({ key, blob, opts }) {
  let r = recent.get(key);
  if (!r) {
    const photo = await pixels(blob, 800);
    r = { photo, ready: alreadyCut(photo) };
    onWhite(photo);
    recent.set(key, r);
    if (recent.size > 4) recent.delete(recent.keys().next().value);
  }
  let result = opts.taps?.length ? null : r.ready;
  if (!result) {
    r.maps ||= await readPhoto(r.photo);
    result = cutPhoto(r.photo, r.maps, opts);
  }
  return result && { ...result, colors: mainColors(result.image) };
}

/** list: [{ item, cut, adjust }]; cut is null, { sample, worn, fit } or a result of cut(). */
export async function dress({ name, list }) {
  const ready = [];
  for (const p of list) {
    let c = p.cut;
    if (c?.sample) {
      const image = await picture(`clothes/${c.sample}.webp`).catch(() => null);
      c = image && { ...c, image };
    }
    ready.push({ ...p, adjust: { ...p.adjust }, cut: c });
  }
  return dressLook({ name, list: ready, art: (n) => picture(`body/${n}.webp`), clothes: (n) => picture(`clothes/${n}.webp`) });
}
