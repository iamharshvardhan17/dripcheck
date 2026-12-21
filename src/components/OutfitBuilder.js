'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Search,
  Shirt,
  Layers,
  Footprints,
  Watch,
  CloudSnow,
  Sparkles,
  Bookmark,
  CheckCircle2,
  Pencil,
  Trash2,
  Plus,
  PersonStanding,
} from 'lucide-react';
import { MAX_LOOKS, getLooks, saveLook, deleteLook } from '@/lib/looks';
import { useWearLog, dayKey, dayLabel } from '@/lib/wearLog';
import OutfitFigure, { Thumb } from './OutfitFigure';
import TryOnModal from './TryOn';

// The order people usually dress in; also the order the tabs appear.
const SLOTS = [
  { value: 'tops', label: 'Tops', icon: Shirt, max: 1 },
  { value: 'bottoms', label: 'Bottoms', icon: Layers, max: 1 },
  { value: 'shoes', label: 'Shoes', icon: Footprints, max: 1 },
  { value: 'accessories', label: 'Bags & accessories', icon: Watch, max: 3 },
  { value: 'outerwear', label: 'Outerwear', icon: CloudSnow, max: 1 },
  { value: 'ethnic', label: 'Traditional & dresses', icon: Sparkles, max: 1 },
];
const SLOT_BY_VALUE = Object.fromEntries(SLOTS.map((slot) => [slot.value, slot]));
// Order pieces are shown in the tray: head to toe, then extras
const TRAY_ORDER = ['outerwear', 'ethnic', 'tops', 'bottoms', 'shoes', 'accessories'];
const lookKey = (ids) => ids.map(String).sort().join('|');
const EMPTY = { tops: [], bottoms: [], shoes: [], accessories: [], outerwear: [], ethnic: [] };

/** Lets a person build an outfit piece by piece from their own clothes. */
export default function OutfitBuilder({ clothes, initialItemId, onWear, wearDate = null }) {
  const [picks, setPicks] = useState(EMPTY);
  const [tab, setTab] = useState('tops');
  const [query, setQuery] = useState('');
  const [looks, setLooks] = useState([]);
  const [notice, setNotice] = useState('');
  const [tryItems, setTryItems] = useState(null);
  const closeTry = useCallback(() => setTryItems(null), []);
  const days = useWearLog();

  const byId = useMemo(() => new Map(clothes.map((c) => [String(c.id), c])), [clothes]);

  // Each account has its own looks
  useEffect(() => {
    setLooks(getLooks());
    const onAuth = () => {
      setLooks(getLooks());
      setPicks(EMPTY);
    };
    window.addEventListener('capsul_auth_changed', onAuth);
    return () => window.removeEventListener('capsul_auth_changed', onAuth);
  }, []);

  // Start from the item the person tapped "Make outfit" on (once; later wardrobe updates keep the picks)
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    const item = initialItemId && byId.get(String(initialItemId));
    if (!item || !SLOT_BY_VALUE[item.category]) return;
    startedRef.current = true;
    setPicks({ ...EMPTY, [item.category]: [item.id] });
    setTab(nextTab(item.category, { ...EMPTY, [item.category]: [item.id] }));
  }, [initialItemId, byId]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 2200);
    return () => clearTimeout(t);
  }, [notice]);

  const pickedItems = useMemo(
    () =>
      TRAY_ORDER.flatMap((cat) => picks[cat].map((id) => byId.get(String(id)))).filter(Boolean),
    [picks, byId]
  );
  const isPicked = (item) => picks[item.category]?.includes(item.id);

  const countBy = useMemo(() => {
    const counts = {};
    clothes.forEach((c) => {
      counts[c.category] = (counts[c.category] || 0) + 1;
    });
    return counts;
  }, [clothes]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return clothes.filter((c) =>
        [c.name, c.subcategory, c.colorName, c.category].some((v) => v?.toLowerCase().includes(q))
      );
    }
    return clothes.filter((c) => c.category === tab);
  }, [clothes, tab, query]);

  const toggle = (item) => {
    const cat = item.category;
    if (!SLOT_BY_VALUE[cat]) return;
    const adding = !isPicked(item);
    // Updater form, so quick taps in a row all count
    setPicks((p) => togglePick(p, item));
    if (adding && picks[cat].length === 0 && !query) setTab(nextTab(cat, togglePick(picks, item)));
  };

  const removeId = (item) => setPicks((p) => ({ ...p, [item.category]: p[item.category].filter((id) => id !== item.id) }));

  const hasEthnic = picks.ethnic.length > 0;
  const missing = hasEthnic
    ? null
    : picks.tops.length === 0
      ? 'Add a top'
      : picks.bottoms.length === 0
        ? 'Add a bottom'
        : picks.shoes.length === 0
          ? 'Add shoes to finish the look'
          : null;

  const pickedKey = lookKey(pickedItems.map((i) => i.id));
  const alreadySaved = looks.some((look) => lookKey(look.itemIds) === pickedKey);
  // Which day "wear" records: today, or the past day chosen on the history page
  const logDay = wearDate || dayKey();
  const loggedOn = (items) => items.length > 0 && items.every((i) => (days[logDay] || []).includes(String(i.id)));
  const wornNow = loggedOn(pickedItems);
  const wearLabel = wearDate ? `Log for ${dayLabel(wearDate)}` : 'Wear today';
  const wornLabel = wearDate ? `Logged for ${dayLabel(wearDate)}` : 'Worn today';

  const handleSave = () => {
    if (alreadySaved || pickedItems.length === 0) return;
    if (looks.length >= MAX_LOOKS) {
      setNotice(`You have ${MAX_LOOKS} saved looks. Delete one to save this.`);
      return;
    }
    setLooks(saveLook(pickedItems.map((i) => i.id)));
    setNotice('Look saved');
  };
  // Each piece counts once per day, so tapping twice never double-counts
  const handleWear = (items) => {
    if (loggedOn(items)) return;
    onWear(items.map((i) => i.id));
    setNotice(wearDate ? `Saved to ${dayLabel(wearDate)}` : 'Logged as worn today');
  };
  const loadLook = (look) => {
    const next = { tops: [], bottoms: [], shoes: [], accessories: [], outerwear: [], ethnic: [] };
    look.itemIds.forEach((id) => {
      const item = byId.get(String(id));
      if (item && next[item.category]) next[item.category].push(item.id);
    });
    setPicks(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (clothes.length === 0) {
    return (
      <div className="bg-white rounded-3xl p-10 border border-gray-100 shadow-sm text-center max-w-xl mx-auto">
        <h3 className="text-lg font-bold text-gray-900 mb-1">Your wardrobe is empty</h3>
        <p className="text-sm text-gray-500 mb-6">Add some clothes first, then build outfits from them here.</p>
        <Link
          href="/wardrobe?add=1"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700"
        >
          <Plus className="w-3.5 h-3.5" />
          Add clothes
        </Link>
      </div>
    );
  }

  return (
    <div className={pickedItems.length > 0 ? 'pb-80 md:pb-52' : ''}>
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-sm">
        {/* Search across everything */}
        <div className="relative mb-4">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your clothes, e.g. blue jeans, red bag"
            aria-label="Search your clothes"
            className="w-full h-12 pl-10 pr-4 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        {/* What to pick next */}
        {!query && (
          <div role="tablist" aria-label="Choose a piece" className="flex gap-2 overflow-x-auto no-scrollbar pb-1 mb-4 -mx-1 px-1">
            {SLOTS.map((slot) => {
              const active = tab === slot.value;
              const done = picks[slot.value].length > 0;
              const Icon = slot.icon;
              return (
                <button
                  key={slot.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(slot.value)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap border transition-all ${
                    active
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  {done ? <CheckCircle2 className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-emerald-600'}`} /> : <Icon className="w-3.5 h-3.5" />}
                  {slot.label}
                  <span className={active ? 'text-white/60' : 'text-gray-500'}>{countBy[slot.value] || 0}</span>
                </button>
              );
            })}
          </div>
        )}

        {query && (
          <p className="text-xs text-gray-500 mb-3">
            {shown.length} {shown.length === 1 ? 'match' : 'matches'} for &ldquo;{query.trim()}&rdquo;
          </p>
        )}
        {!query && tab === 'accessories' && (
          <p className="text-xs text-gray-500 mb-3">Pick up to 3, like a bag, a watch and earrings.</p>
        )}
        {!query && tab === 'ethnic' && (
          <p className="text-xs text-gray-500 mb-3">These take the place of a top and bottom.</p>
        )}

        {/* Clothes to choose from */}
        {shown.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {query ? 'Nothing matches that search.' : `No ${SLOT_BY_VALUE[tab].label.toLowerCase()} yet.`}{' '}
            <Link href="/wardrobe?add=1" className="font-semibold text-brand-600 hover:underline">
              Add clothes
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {shown.map((item) => {
              const picked = isPicked(item);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggle(item)}
                    aria-pressed={picked}
                    aria-label={`${picked ? 'Remove' : 'Add'} ${item.name}`}
                    className={`group w-full text-left rounded-2xl p-1.5 border-2 transition-all active:scale-[0.97] ${
                      picked ? 'border-brand-600 bg-brand-50' : 'border-transparent hover:border-gray-200'
                    }`}
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-gray-100">
                      <Thumb item={item} className="w-full h-full" />
                      {item.lastWornDays !== undefined && item.lastWornDays <= 3 && (
                        <span className="absolute left-1 bottom-1 px-1.5 py-0.5 rounded-md text-[9px] font-semibold bg-amber-100/95 text-amber-800">
                          {item.lastWornDays === 0 ? 'Worn today' : item.lastWornDays === 1 ? 'Yesterday' : `${item.lastWornDays} days ago`}
                        </span>
                      )}
                      {picked && (
                        <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-brand-600 text-white flex items-center justify-center shadow">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 px-0.5 text-[11px] sm:text-xs font-medium text-gray-800 truncate">{item.name}</p>
                    <p className="px-0.5 text-[10px] text-gray-500 capitalize truncate">{item.subcategory || item.category}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Saved looks */}
      {looks.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold text-gray-900 mb-1">Your saved looks</h2>
          <p className="text-xs text-gray-500 mb-4">Saved on this device.</p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {looks.map((look) => {
              const items = look.itemIds.map((id) => byId.get(String(id))).filter(Boolean);
              if (items.length === 0) return null;
              return (
                <li key={look.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 flex gap-4">
                  <OutfitFigure items={items} size="sm" />
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{items.length} pieces</p>
                      <p className="text-[11px] text-gray-500">
                        Saved {new Date(look.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {loggedOn(items) ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50">
                          <Check className="w-3.5 h-3.5" />
                          {wornLabel}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleWear(items)}
                          className="px-3 h-10 rounded-lg text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700"
                        >
                          {wearLabel}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setTryItems(items)}
                        aria-label="Try this look on"
                        className="p-3 rounded-lg text-gray-500 hover:text-brand-600 hover:bg-brand-50"
                      >
                        <PersonStanding className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => loadLook(look)}
                        aria-label="Edit this look"
                        className="p-3 rounded-lg text-gray-500 hover:text-brand-600 hover:bg-brand-50"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLooks(deleteLook(look.id))}
                        aria-label="Delete this look"
                        className="p-3 rounded-lg text-gray-500 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Floating tray: slides up with everything picked so far */}
      <div
        aria-live="polite"
        className={`fixed inset-x-3 z-40 mx-auto max-w-3xl bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 transition-all duration-300 ease-out ${
          pickedItems.length > 0 ? 'translate-y-0 opacity-100' : 'translate-y-[140%] opacity-0 invisible'
        }`}
      >
        <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-gray-200 shadow-lift p-3 sm:p-4 flex gap-3 sm:gap-5">
          {/* The outfit laid out like a person: top, bottom, shoes, with bags at the side */}
          <OutfitFigure items={pickedItems} size="md" onRemove={removeId} showEmpty />

          <div className="flex-1 min-w-0 flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-bold text-gray-900">
                Your outfit <span className="font-medium text-gray-500">· {pickedItems.length}</span>
              </p>
              <button
                type="button"
                onClick={() => setPicks(EMPTY)}
                className="-mt-2 -mr-2 px-3 py-2.5 rounded-lg text-xs font-semibold text-gray-500 hover:text-gray-800 hover:bg-gray-100"
              >
                Clear
              </button>
            </div>
            {wearDate && <p className="text-[11px] font-semibold text-brand-700">For {dayLabel(wearDate)}</p>}
            <p className={`mt-0.5 text-xs ${notice ? 'text-emerald-700 font-semibold' : missing ? 'text-amber-700' : 'text-emerald-700'}`}>
              {notice || missing || 'Looks complete'}
            </p>

            <div className="mt-auto pt-3 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setTryItems(pickedItems)}
                className="sm:flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold text-white bg-gray-900 hover:bg-gray-800"
              >
                <PersonStanding className="w-3.5 h-3.5" />
                Try it on
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={alreadySaved}
                className="sm:flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold text-gray-800 border border-gray-200 hover:bg-gray-50 disabled:text-emerald-700 disabled:bg-emerald-50 disabled:border-emerald-100 disabled:hover:bg-emerald-50"
              >
                {alreadySaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                {alreadySaved ? 'Saved' : 'Save look'}
              </button>
              <button
                type="button"
                onClick={() => handleWear(pickedItems)}
                disabled={wornNow}
                className="sm:flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:bg-emerald-600 disabled:hover:bg-emerald-600"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {wornNow ? wornLabel : wearLabel}
              </button>
            </div>
          </div>
        </div>
      </div>

      <TryOnModal items={tryItems} onClose={closeTry} />
    </div>
  );
}

/** Add or remove one item, keeping one top/bottom/shoes/outerwear and up to 3 accessories. */
function togglePick(picks, item) {
  const cat = item.category;
  const slot = SLOT_BY_VALUE[cat];
  if (picks[cat].includes(item.id)) {
    return { ...picks, [cat]: picks[cat].filter((id) => id !== item.id) };
  }
  const next = { ...picks };
  // A saree, lehenga or suit is the whole outfit, so it replaces a separate top and bottom
  if (cat === 'ethnic') {
    next.tops = [];
    next.bottoms = [];
  }
  if (cat === 'tops' || cat === 'bottoms') next.ethnic = [];
  next[cat] = slot.max > 1 ? [...picks[cat], item.id].slice(-slot.max) : [item.id];
  return next;
}

/** After picking something, jump to the next piece the outfit still needs. */
function nextTab(justPicked, picks) {
  const order = picks.ethnic.length > 0 ? ['shoes', 'accessories', 'outerwear'] : ['tops', 'bottoms', 'shoes', 'accessories'];
  return order.find((cat) => cat !== justPicked && picks[cat].length === 0) || justPicked;
}
