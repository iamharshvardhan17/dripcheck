'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Loader2, Minus, Plus, SlidersHorizontal, Undo2, X } from 'lucide-react';
import { useDialog } from '@/lib/useDialog';
import { Thumb } from './OutfitFigure';
import { dressUp, pieceFor, sampleCut, savePiece } from '@/lib/tryon';

/*
 * "Try it on": a glossy black shop mannequin (woman or man) wearing the real clothes, cut out
 * of their photos. The cutting and dressing run on the visitor's device, not on a server.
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

const BODIES = [
  { v: 'woman', label: 'Woman' },
  { v: 'man', label: 'Man' },
];

const canFix = (item) => Boolean(item.imageUrl) && !sampleCut(item);

/** Finds the cut-out for every piece, then dresses the mannequin. */
function useLook(body, items) {
  const [pieces, setPieces] = useState(null); // { [id]: { cut, adjust, taps, failed } }
  const [look, setLook] = useState(null);
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!items?.length) return undefined;
    let live = true;
    setPieces(null);
    setLook(null);
    (async () => {
      const found = {};
      const photos = items.filter(canFix);
      for (const item of items) {
        const sample = sampleCut(item);
        if (sample) {
          found[item.id] = { cut: sample, adjust: {}, taps: [] };
          continue;
        }
        if (live && item.imageUrl) setStatus(photos.length > 1 ? `Cutting out your clothes… ${photos.indexOf(item) + 1} of ${photos.length}` : 'Cutting out your clothes…');
        const slow = setTimeout(() => live && setStatus('First time: downloading about 12 MB…'), 5000);
        try {
          found[item.id] = await pieceFor(item);
        } catch (e) {
          found[item.id] = { cut: null, adjust: {}, taps: [], failed: true, old: /simd/i.test(e?.message) };
        }
        clearTimeout(slow);
        if (!live) return;
      }
      if (live) setPieces(found);
    })();
    return () => { live = false; };
  }, [items, attempt]);

  useEffect(() => {
    if (!body || !pieces || !items?.length) return undefined;
    let live = true;
    setStatus('Dressing the mannequin…');
    dressUp(body, items.map((item) => ({ item, cut: pieces[item.id]?.cut || null, adjust: pieces[item.id]?.adjust || {} })))
      .then((r) => { if (live) { setLook(r); setStatus(''); } })
      .catch(() => { if (live) setStatus('failed'); });
    return () => { live = false; };
  }, [body, pieces, items]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const update = useCallback((id, piece) => setPieces((p) => ({ ...p, [id]: piece })), []);
  return { pieces, look, status, retry, update };
}

function Figure({ body, look, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !look) return;
    const { data, width, height } = look.image;
    c.width = width;
    c.height = height;
    c.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  }, [look]);
  const size = 'h-[min(58vh,480px)] aspect-[2/3] w-auto';
  return look ? (
    <canvas ref={ref} role="img" aria-label={label} className={size} />
  ) : (
    <img src={`/tryon/body/${body}-14.webp`} alt="" className={size} />
  );
}

/** Bottom sheet (phone) / dialog (desktop) showing the outfit on the mannequin. */
export default function TryOnModal({ items, onClose }) {
  const [body, setBody] = useState(null);
  const [ready, setReady] = useState(false);
  const [fixing, setFixing] = useState(null);
  const closeRef = useRef(null);
  const open = Array.isArray(items) && items.length > 0;
  const boxRef = useDialog(open && ready, onClose);
  const { pieces, look, status, retry, update } = useLook(open && ready ? body : null, open && ready && body ? items : null);

  useEffect(() => {
    if (!open) return undefined;
    setBody(readBodyChoice());
    setFixing(null);
    setReady(true);
    // The phone's Back button closes this sheet instead of leaving the page and losing the outfit
    window.history.pushState({ ...window.history.state, tryon: 1 }, '');
    const onBack = () => onClose();
    window.addEventListener('popstate', onBack);
    return () => {
      window.removeEventListener('popstate', onBack);
      if (window.history.state?.tryon) window.history.back();
    };
  }, [open, onClose]);

  // Runs once the sheet is on screen, and again when its content changes
  const view = fixing ? 'fix' : body ? 'look' : 'ask';
  useEffect(() => {
    if (open && ready) closeRef.current?.focus({ preventScroll: true });
  }, [open, ready, view]);

  if (!open || !ready) return null;

  const choose = (v) => {
    saveBodyChoice(v);
    setBody(v);
  };

  const failed = status === 'failed' || (pieces && items.some((i) => pieces[i.id]?.failed));
  const tooOld = pieces && items.some((i) => pieces[i.id]?.old); // no use trying again on this phone
  const similar = look ? items.filter((i) => i.imageUrl && look.standIns[i.id] && !pieces?.[i.id]?.failed && pieces?.[i.id]?.adjust?.show !== 'similar') : [];
  const anyFix = items.some(canFix);
  const names = (list) => list.map((i) => i.name).join(', ');

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-gray-900/50 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tryon-title"
        className="relative w-full sm:max-w-md outline-none max-h-[94dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-fade-in"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          {fixing && (
            <button type="button" onClick={() => setFixing(null)} aria-label="Back" className="p-2 -ml-2 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-100">
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <h2 id="tryon-title" className="flex-1 min-w-0 truncate text-base font-bold text-gray-900">
            {fixing ? `Adjust ${fixing.name}` : body ? 'Your outfit' : 'Show your outfit on'}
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

        {view === 'ask' && (
          <div>
            <p className="text-sm text-gray-500 mb-4">Pick a body so we can dress it in your outfit. You can change it any time.</p>
            <div className="grid grid-cols-2 gap-3">
              {BODIES.map(({ v, label }) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => choose(v)}
                  className="rounded-2xl border-2 border-gray-100 hover:border-brand-500 focus:border-brand-500 focus:outline-none bg-gradient-to-b from-gray-50 to-gray-100 pt-4 pb-3 flex flex-col items-center gap-2 transition-colors"
                >
                  <img src={`/tryon/body/${v}-14.webp`} alt="" className="h-52 w-auto" />
                  <span className="text-sm font-semibold text-gray-900">{label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'fix' && (
          <FixPiece
            item={fixing}
            piece={pieces?.[fixing.id]}
            onDone={(piece) => {
              update(fixing.id, piece);
              savePiece(fixing, piece);
              setFixing(null);
            }}
          />
        )}

        {view === 'look' && (
          <div>
            <div role="radiogroup" aria-label="Mannequin" className="flex justify-center mb-3">
              <div className="inline-flex p-1 rounded-full bg-gray-100">
                {BODIES.map(({ v, label }) => (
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

            <div className="relative rounded-2xl bg-gradient-to-b from-gray-50 to-gray-200/70 flex justify-center py-2 overflow-hidden" aria-busy={Boolean(status && status !== 'failed')}>
              <Figure body={body} look={look} label={`${body === 'man' ? 'Man' : 'Woman'} mannequin wearing ${names(items)}`} />
              {status && status !== 'failed' && (
                <p role="status" className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 shadow text-xs font-medium text-gray-700">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  {status}
                </p>
              )}
            </div>

            {tooOld && <p className="mt-3 text-xs text-gray-600">This phone is too old to cut out photos, so similar pieces are shown.</p>}
            {failed && !tooOld && (
              <p role="alert" className="mt-3 text-xs text-gray-600">
                {status === 'failed' ? 'We couldn’t dress the mannequin.' : 'We couldn’t cut out every photo, so a similar piece in its colour is shown.'} Check your internet and{' '}
                <button type="button" onClick={retry} className="font-semibold text-brand-600 underline">try again</button>.
              </p>
            )}
            {similar.length > 0 && (
              <p className="mt-3 text-xs text-gray-600">
                {names(similar)}: shown as a similar piece in {similar.length > 1 ? 'their' : 'its'} colour. A photo of the whole piece laid flat, hung up or worn works best.
              </p>
            )}
            {look?.standIns._trousers && <p className="mt-3 text-xs text-gray-600">The trousers are only an example.</p>}
            {look?.missing.length > 0 && <p className="mt-3 text-xs text-gray-600">Not visible with this outfit: {names(look.missing)}.</p>}

            <ul className="mt-4 flex flex-wrap gap-2">
              {items.map((item) => {
                const inner = (
                  <>
                    <Thumb item={item} className="w-7 h-7 rounded-full" />
                    <span className="text-xs font-medium text-gray-800 max-w-[9rem] truncate">{item.name}</span>
                  </>
                );
                const cls = 'flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-gray-50 border border-gray-100';
                return (
                  <li key={item.id}>
                    {canFix(item) ? (
                      <button type="button" disabled={!pieces} onClick={() => setFixing(item)} aria-label={`Adjust ${item.name}`} className={`${cls} hover:border-brand-500 disabled:opacity-60`}>
                        {inner}
                        <SlidersHorizontal className="w-3.5 h-3.5 text-gray-500" aria-hidden="true" />
                      </button>
                    ) : (
                      <span className={cls}>{inner}</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[11px] text-gray-500">
              {anyFix ? 'Doesn’t look right? Tap a piece to adjust it. ' : ''}A styling preview, not an exact size fit. The cutting out happens on your device.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

const limit = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Lets people correct a cut-out by tapping the photo, and nudge its size and position. */
function FixPiece({ item, piece, onDone }) {
  const [draft, setDraft] = useState(() => ({ cut: null, taps: [], adjust: {}, ...piece }));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const maskRef = useRef(null);
  const run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);

  const mask = draft.cut?.mask || null;
  useEffect(() => {
    const c = maskRef.current;
    if (!c) return;
    const g = c.getContext('2d');
    if (!mask) {
      c.width = c.height = 1;
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(0, 0, 1, 1);
      return;
    }
    c.width = mask.width;
    c.height = mask.height;
    const im = g.createImageData(mask.width, mask.height);
    for (let i = 0; i < mask.data.length; i++) {
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255;
      im.data[i * 4 + 3] = mask.data[i] ? 0 : 205;
    }
    g.putImageData(im, 0, 0);
  }, [mask]);

  const recut = async (taps) => {
    run.current += 1;
    const mine = run.current;
    setBusy(true);
    setProblem('');
    try {
      const r = await pieceFor(item, taps);
      if (mine === run.current) setDraft((d) => ({ ...r, adjust: { ...d.adjust, show: taps.length ? 'photo' : undefined } }));
    } catch {
      if (mine === run.current) setProblem('That didn’t work. Check your internet and try again.');
    }
    if (mine === run.current) setBusy(false);
  };

  const onTap = (e) => {
    if (busy) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = limit((e.clientX - r.left) / r.width, 0, 0.999);
    const y = limit((e.clientY - r.top) / r.height, 0, 0.999);
    const on = mask && mask.data[Math.floor(y * mask.height) * mask.width + Math.floor(x * mask.width)];
    recut([...draft.taps, { x, y, keep: !on }]);
  };

  const a = draft.adjust;
  const set = (more) => setDraft((d) => ({ ...d, adjust: { ...d.adjust, ...more } }));
  const round = 'w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-50 disabled:opacity-40';
  const size = Math.round((a.grow || 1) * 100);

  return (
    <div>
      <p className="text-sm text-gray-600 mb-3">The clear part is worn. Tap a faded part to add it, or a clear part to remove it.</p>
      <div className="flex justify-center rounded-2xl bg-gray-100 p-2">
        <div className="relative cursor-crosshair" onClick={onTap}>
          <img src={item.imageUrl} alt={item.name} draggable="false" className="block max-h-[42vh] w-auto max-w-full rounded-xl select-none" />
          <canvas ref={maskRef} aria-hidden="true" className="absolute inset-0 w-full h-full rounded-xl pointer-events-none" />
          {busy && (
            <span role="status" className="absolute inset-0 flex items-center justify-center">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white shadow text-xs font-medium text-gray-700">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Updating…
              </span>
            </span>
          )}
        </div>
      </div>
      {problem && <p role="alert" className="mt-2 text-xs text-red-600">{problem}</p>}

      <div className="mt-3 flex items-center gap-2">
        <button type="button" disabled={busy || !draft.taps.length} onClick={() => recut(draft.taps.slice(0, -1))} className="inline-flex items-center gap-1.5 px-3 h-10 rounded-full border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40">
          <Undo2 className="w-4 h-4" aria-hidden="true" /> Undo tap
        </button>
        <label className="ml-auto flex items-center gap-2 text-xs font-medium text-gray-700">
          <input type="checkbox" checked={a.show === 'similar'} onChange={(e) => set({ show: e.target.checked ? 'similar' : 'photo' })} className="w-4 h-4 accent-brand-600" />
          Use a similar piece instead
        </label>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="flex items-center justify-between rounded-2xl bg-gray-50 p-2">
          <button type="button" aria-label="Smaller" disabled={size <= 70} onClick={() => set({ grow: (size - 5) / 100 })} className={round}><Minus className="w-4 h-4" /></button>
          <span className="text-xs font-medium text-gray-700" aria-live="polite">Size {size}%</span>
          <button type="button" aria-label="Bigger" disabled={size >= 140} onClick={() => set({ grow: (size + 5) / 100 })} className={round}><Plus className="w-4 h-4" /></button>
        </div>
        <div className="flex items-center justify-between rounded-2xl bg-gray-50 p-2">
          <button type="button" aria-label="Move up" disabled={(a.dy || 0) <= -40} onClick={() => set({ dy: (a.dy || 0) - 4 })} className={round}><ArrowUp className="w-4 h-4" /></button>
          <span className="text-xs font-medium text-gray-700">Position</span>
          <button type="button" aria-label="Move down" disabled={(a.dy || 0) >= 40} onClick={() => set({ dy: (a.dy || 0) + 4 })} className={round}><ArrowDown className="w-4 h-4" /></button>
        </div>
      </div>

      <div className="mt-4 flex gap-3">
        <button type="button" disabled={busy} onClick={() => { setDraft((d) => ({ ...d, adjust: {} })); if (draft.taps.length) recut([]); }} className="flex-1 h-11 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40">
          Start over
        </button>
        <button type="button" disabled={busy} onClick={() => onDone({ ...draft, failed: false })} className="flex-1 h-11 rounded-full bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40">
          Done
        </button>
      </div>
    </div>
  );
}
