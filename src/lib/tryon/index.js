/*
 * "Try it on" for the app: hands work to the worker and remembers finished cut-outs on this
 * device (IndexedDB), so each photo is only worked on once.
 */
const DB = 'capsul_tryon';
const VERSION = 1; // raise when cutting gets better, so old cut-outs are made again

// ---------- Worker ----------
let worker = null;
let next = 0;
const waiting = new Map();

function start() {
  if (worker || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return worker;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) w?.reject(new Error(data.error));
    else w?.resolve(data.result);
  };
  worker.onerror = () => {
    waiting.forEach((w) => w.reject(new Error('The try-on helper stopped')));
    waiting.clear();
    worker = null;
  };
  return worker;
}

async function run(job, args) {
  const w = start();
  if (!w) return (await import('./engine'))[job](args);
  next += 1;
  const id = next;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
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
  worker?.terminate();
  worker = null;
  waiting.forEach((w) => w.reject(new Error('Signed out')));
  waiting.clear();
}

/** Identifies a photo and the kind of piece, so a changed photo is cut again. */
function stamp(item) {
  const s = `${VERSION}|${item.category}|${item.subcategory}|${item.imageUrl}`;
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
  const old = saved?.stamp === key ? saved : null;
  if (old && !taps) return old;
  const blob = await (await fetch(item.imageUrl)).blob();
  const marks = taps || [];
  const cut = await run('cut', { key: `${item.id}:${key}`, blob, opts: { category: item.category, subcategory: String(item.subcategory || ''), taps: marks } });
  const piece = { stamp: key, cut, taps: marks, adjust: old?.adjust || {} };
  if (!taps) await savePiece(item, piece);
  return piece;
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

export const savePiece = (item, piece) => store('readwrite', (s) => s.put(piece, item.id));

export const dressUp = (name, list) => run('dress', { name, list: list.map(({ item, cut, adjust }) => ({ item: { id: item.id, name: item.name, category: item.category, subcategory: item.subcategory, color: item.color }, cut, adjust })) });
