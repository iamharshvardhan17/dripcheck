/*
 * "Try it on" for the app: hands work to the worker and remembers finished cut-outs on this
 * device (IndexedDB), so each photo is only worked on once.
 */
import { photoBlob } from '../photos';

const DB = 'capsul_tryon';
const VERSION = 1; // raise when cutting gets better, so old cut-outs are made again

// ---------- Worker ----------
let worker = null;
let idle = null;
let next = 0;
const waiting = new Map();

/** Ends the worker. The next job gets a fresh one, which also clears a download that failed. */
function stop(why) {
  worker?.terminate();
  worker = null;
  const left = [...waiting.values()];
  waiting.clear();
  left.forEach((w) => w.reject(new Error(why)));
}

function start() {
  if (worker || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return worker;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) {
      w?.reject(new Error(data.error));
      stop(data.error);
    } else w?.resolve(data.result);
  };
  worker.onerror = () => stop('The try-on helper stopped');
  return worker;
}

async function run(job, args) {
  const w = start();
  if (!w) return (await import('./engine'))[job](args);
  next += 1;
  const id = next;
  clearTimeout(idle);
  return new Promise((resolve, reject) => {
    // A phone can kill the worker without a word, and the first cut downloads about 12 MB
    const timer = setTimeout(() => stop('Took too long'), job === 'cut' ? 240000 : 60000);
    const end = (done) => (value) => {
      clearTimeout(timer);
      clearTimeout(idle);
      if (!waiting.size) idle = setTimeout(() => stop('Not in use'), 30000); // gives back a lot of memory
      done(value);
    };
    waiting.set(id, { resolve: end(resolve), reject: end(reject) });
    w.postMessage({ id, job, args });
  });
}

// ---------- Saved cut-outs ----------
function store(mode, work) {
  return new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(DB, 1);
    } catch {
      resolve(null); // private mode: nothing is remembered
      return;
    }
    req.onupgradeneeded = () => req.result.createObjectStore('cuts');
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      let r;
      const tx = db.transaction('cuts', mode);
      try { r = work(tx.objectStore('cuts')); } catch { /* resolved below */ }
      tx.oncomplete = () => { db.close(); resolve(r?.result ?? null); };
      tx.onerror = tx.onabort = () => { db.close(); resolve(null); };
    };
  });
}

/** Forgets every cut-out on this device (used when signing out). */
export function forgetCuts() {
  try {
    indexedDB.deleteDatabase(DB);
  } catch {
    // Nothing was saved
  }
  stop('Signed out');
}

// Cut-outs are kept as small picture files; as plain pixels they'd fill the device
function sheet(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}
async function pack(piece) {
  const image = piece.cut?.image;
  if (!image?.data) return piece;
  try {
    const c = sheet(image.width, image.height);
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
    const opts = { type: 'image/webp', quality: 0.92 };
    const file = c.convertToBlob ? await c.convertToBlob(opts) : await new Promise((done) => c.toBlob(done, opts.type, opts.quality));
    return file ? { ...piece, cut: { ...piece.cut, image: { file } } } : piece;
  } catch {
    return piece;
  }
}
async function unpack(piece) {
  const file = piece?.cut?.image?.file;
  if (!file) return piece;
  try {
    const bmp = await createImageBitmap(file);
    const { width, height } = bmp;
    const g = sheet(width, height).getContext('2d');
    g.drawImage(bmp, 0, 0);
    bmp.close?.();
    return { ...piece, cut: { ...piece.cut, image: { data: g.getImageData(0, 0, width, height).data, width, height } } };
  } catch {
    return null; // can't be read any more: cut it again
  }
}

/** Identifies a photo and the kind of piece, so a changed photo is cut again. */
function stamp(item) {
  const s = `${VERSION}|${item.category}|${item.subcategory}|${item.photo || item.imageUrl}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${h}-${s.length}`;
}

// How the sample photos are worn (measured once by hand)
const SAMPLE = {
  2: { fit: { torso: 0.68, cx: 0.47, shoulder: 0.02, tall: 1, sleeveless: true } },
  3: { worn: true }, 7: { worn: true }, 8: { worn: true }, 18: { worn: true }, 19: { worn: true }, 20: { worn: true },
  13: { fit: { tilt: -28 } },
};
export function sampleCut(item) {
  const n = /^sample-(\d+)$/.exec(String(item.id))?.[1];
  return n ? { sample: n.padStart(2, '0'), fit: {}, ...SAMPLE[n] } : null;
}

/** Everything known about one piece: { stamp, cut, taps, adjust }. Cuts the photo when needed. */
export async function pieceFor(item, taps = null) {
  if (!item.imageUrl) return { cut: null, taps: [], adjust: {} };
  const key = stamp(item);
  const saved = await store('readonly', (s) => s.get(item.id));
  const old = saved?.stamp === key ? await unpack(saved) : null;
  if (old && !taps) return old;
  const blob = await photoBlob(item);
  const marks = taps || [];
  const cut = await run('cut', { key: `${item.id}:${key}`, blob, opts: { category: item.category, subcategory: String(item.subcategory || ''), taps: marks } });
  const piece = { stamp: key, cut, taps: marks, adjust: old?.adjust || {} };
  if (!taps) await savePiece(item, piece);
  return piece;
}

/** Cuts out a photo that isn't saved yet (the add form). Resolves to a cut or null. */
export const cutNewPhoto = (id, blob, { category, subcategory }) =>
  run('cut', { key: `new:${id}`, blob, opts: { category, subcategory: String(subcategory || ''), taps: [] } });

/** Remembers a cut-out made in the add form, so "Try it on" doesn't have to make it again. */
export const keepCut = (item, cut) => savePiece(item, { stamp: stamp(item), cut, taps: [], adjust: {} });

/** The same photo got a new address (it was uploaded): its cut-out is still good. */
export async function photoMoved(before, after) {
  const saved = await store('readonly', (s) => s.get(after.id));
  if (saved?.stamp === stamp(before)) await store('readwrite', (s) => s.put({ ...saved, stamp: stamp(after) }, after.id));
}

/** Gets a newly saved photo ready, but only for people who have used "Try it on" before. */
export async function prepare(item) {
  try {
    if (!item.imageUrl || navigator.connection?.saveData || !localStorage.getItem('capsul_tryon_body')) return;
  } catch {
    return;
  }
  await pieceFor(item);
}

/** Removes the cut-out of a deleted piece. */
export const forgetPiece = (id) => store('readwrite', (s) => s.delete(id));

export async function savePiece(item, piece) {
  const small = await pack(piece);
  return store('readwrite', (s) => s.put(small, item.id));
}

export const dressUp = (name, list) => run('dress', { name, list: list.map(({ item, cut, adjust }) => ({ item: { id: item.id, name: item.name, category: item.category, subcategory: item.subcategory, color: item.color }, cut, adjust })) });
