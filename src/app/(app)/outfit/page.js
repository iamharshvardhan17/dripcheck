'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Lock, Pencil, Trash2 } from 'lucide-react';
import Chip, { ChipRow } from '@/components/Chip';
import LookCard, { LookActions } from '@/components/LookCard';
import MixAndMatch from '@/components/MixAndMatch';
import OutfitCollage from '@/components/OutfitCollage';
import Sheet from '@/components/Sheet';
import { openAdd } from '@/lib/addClothes';
import { aiEnabled, aiSuggestOutfits } from '@/lib/aiClient';
import { getCurrentUser } from '@/lib/auth';
import { useMyPlan } from '@/lib/billing';
import { OCCASIONS, SEASONS } from '@/lib/constants';
import { seasonNow, useFinder } from '@/lib/finder';
import { deleteLook, useLooks } from '@/lib/looks';
import { outfitItems, outfitNames } from '@/lib/outfits';
import { hasFinder, money, openPlans, planById } from '@/lib/plans';
import { toast } from '@/lib/toast';
import { useClothes } from '@/lib/useClothes';
import { suggestOutfits } from '@/lib/wardrobeEngine';
import { dayKey, dayLabel, isDayKey, useWearLog, withLastWorn } from '@/lib/wearLog';

const MODES = [
  { value: 'ideas', label: 'Ideas' },
  { value: 'build', label: 'Mix and match' },
  { value: 'saved', label: 'Saved' },
];

export default function OutfitPage() {
  const { clothes, ready } = useClothes();
  const days = useWearLog();
  const live = useMemo(() => withLastWorn(clothes, days), [clothes, days]);
  const [mode, setMode] = useState(null); // known once we have read the address
  const [startIds, setStartIds] = useState(null); // clothes to begin mixing with
  const [day, setDay] = useState(null); // a past day to log for, from the history page

  // /outfit?mode=build, /outfit?build=<id of a piece>, and &date=YYYY-MM-DD to log it for that day
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const piece = params.get('build');
    const wanted = piece ? 'build' : params.get('mode');
    setMode(MODES.some((m) => m.value === wanted) ? wanted : 'ideas');
    if (piece) setStartIds([piece]);
    const date = params.get('date');
    if (isDayKey(date) && date < dayKey()) setDay(date);
  }, []);

  const go = (next, ids = null) => {
    setMode(next);
    setStartIds(ids);
    setDay(null);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${next === 'ideas' ? '' : `?mode=${next}`}`);
    window.scrollTo({ top: 0 });
  };

  const start = useMemo(() => {
    const found = startIds?.map((id) => clothes.find((c) => String(c.id) === String(id))).filter(Boolean);
    return found?.length ? found : null;
    // Only when it is asked for: later changes to the clothes must not reset what was picked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startIds, ready && clothes.length > 0]);

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 pt-1 md:pt-8 pb-10 animate-fade-in">
      <h1 className="sr-only md:not-sr-only md:block md:font-display md:text-4xl md:font-extrabold md:tracking-tight md:text-gray-900 md:mb-5">Outfits</h1>
      <div role="tablist" aria-label="Outfits" className="grid grid-cols-3 p-1 rounded-full bg-gray-100 max-w-md">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            role="tab"
            aria-selected={mode === m.value}
            onClick={() => go(m.value)}
            className={`h-10 rounded-full text-sm font-semibold ${mode === m.value ? 'bg-white text-gray-900 shadow-soft' : 'text-gray-600'}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {!ready || !mode ? (
        <div className="mt-6 max-w-sm aspect-[4/5] rounded-[1.75rem] bg-tile animate-pulse" aria-busy="true" />
      ) : !clothes.length ? (
        <div className="py-16 max-w-sm mx-auto text-center">
          <h2 className="font-display text-xl font-bold tracking-tight text-gray-900">Add some clothes first</h2>
          <p className="mt-1.5 text-gray-600">A top, a bottom and shoes are enough for the first outfit.</p>
          <button type="button" onClick={() => openAdd()} className="mt-5 h-12 px-6 rounded-full text-sm font-semibold text-white bg-gray-900">Add clothes</button>
        </div>
      ) : mode === 'ideas' ? (
        <Ideas clothes={live} onMix={() => go('build')} />
      ) : mode === 'build' ? (
        <div className="mt-5">
          {day && (
            <p className="mb-3 text-sm font-semibold text-gray-900">What did you wear? {dayLabel(day)}</p>
          )}
          <MixAndMatch clothes={live} start={start} day={day} />
        </div>
      ) : (
        <Saved clothes={live} onEdit={(ids) => go('build', ids)} onMix={() => go('build')} />
      )}
    </main>
  );
}

/** "Find My Outfit": pick an occasion, get looks from your own clothes. */
function Ideas({ clothes, onMix }) {
  const finder = useFinder();
  const plan = useMyPlan();
  const [occasion, setOccasion] = useState('casual');
  const [season, setSeason] = useState(() => seasonNow());
  const [aiOn, setAiOn] = useState(false);
  const [ai, setAi] = useState(null); // { looks, tip } from the AI stylist, 'working', or null
  const [note, setNote] = useState('');

  useEffect(() => {
    aiEnabled().then((on) => setAiOn(on));
  }, []);
  const canAsk = aiOn && hasFinder(plan) && Boolean(getCurrentUser()?.id);
  useEffect(() => setAi(null), [occasion, season]);

  const found = useMemo(
    () => (finder === 'open' ? suggestOutfits(clothes, occasion, season) : []),
    // Logging a look shouldn't reorder the ones on screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finder, occasion, season, clothes.length]
  );
  const byId = useMemo(() => new Map(clothes.map((c) => [c.id, c])), [clothes]);
  const looks = ai?.looks || found;

  const ask = async () => {
    setAi('working');
    const res = await aiSuggestOutfits(clothes, { occasion, season, note });
    if (res.ok && res.outfits.length) setAi({ looks: res.outfits, tip: res.tip });
    else {
      setAi(null);
      toast('The stylist didn’t answer. Try again in a minute.');
    }
  };

  return (
    <section className="mt-5" aria-label="Find My Outfit">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold tracking-tight text-gray-900">Find My Outfit</h2>
        <label className="relative h-11 inline-flex items-center gap-1 text-sm font-semibold text-gray-700 rounded-full focus-within:ring-2 focus-within:ring-gray-900 px-2 -mr-2">
          {SEASONS.find((s) => s.value === season)?.label}
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
          <select value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
            {SEASONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>
      <ChipRow label="What for" className="mt-1 -mx-5 px-5 md:mx-0 md:px-0 md:flex-wrap">
        {OCCASIONS.map((o) => <Chip key={o.value} on={occasion === o.value} onClick={() => setOccasion(o.value)}>{o.label}</Chip>)}
      </ChipRow>

      {canAsk && (
        <form className="mt-4 flex gap-2 max-w-md" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Tell the stylist more, like “rooftop, cold”" aria-label="Tell the stylist more" className="flex-1 min-w-0 h-12 px-4 rounded-full bg-gray-100 text-base placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-900" />
          <button type="submit" disabled={ai === 'working'} className="h-12 px-5 rounded-full text-sm font-semibold text-white bg-gray-900 disabled:opacity-50">{ai === 'working' ? 'Thinking' : 'Ask'}</button>
        </form>
      )}
      {ai?.tip && <p className="mt-3 max-w-md text-sm text-gray-700">{ai.tip}</p>}

      {finder === null || ai === 'working' ? (
        <div className="mt-5 max-w-sm aspect-[4/5] rounded-[1.75rem] bg-tile animate-pulse" aria-busy="true" />
      ) : finder === 'locked' ? (
        <Locked clothes={clothes} onMix={onMix} />
      ) : !looks.length ? (
        <div className="mt-5 max-w-md rounded-[1.75rem] bg-tile p-8 text-center">
          <p className="font-display text-xl font-bold tracking-tight text-gray-900">No match yet</p>
          <p className="mt-1 text-gray-600">Try another occasion or season, or add a few more tops, bottoms and shoes.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {season !== 'all' && <button type="button" onClick={() => setSeason('all')} className="h-12 px-5 rounded-full text-sm font-semibold text-gray-900 bg-white">All seasons</button>}
            <button type="button" onClick={() => openAdd()} className="h-12 px-5 rounded-full text-sm font-semibold text-white bg-brand-600">Add clothes</button>
          </div>
        </div>
      ) : (
        <ul key={`${occasion}-${season}`} className="mt-4 -mx-5 px-5 flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-5 md:mx-0 md:px-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-x-8 md:gap-y-12 md:overflow-visible">
          {looks.map((look) => (
            <li key={look.id} className={`flex-shrink-0 snap-start md:w-auto ${looks.length > 1 ? 'w-[86%]' : 'w-full'}`}>
              <LookCard items={outfitItems(look).map((i) => byId.get(i.id) || i)} note={look.reason} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Shown when finding outfits is part of a plan this person doesn't have. */
function Locked({ clothes, onMix }) {
  const peek = useMemo(() => suggestOutfits(clothes, 'casual', 'all')[0], [clothes]);
  return (
    <div className="mt-5 max-w-sm">
      <div className="relative rounded-[1.75rem] overflow-hidden">
        <OutfitCollage items={outfitItems(peek)} label="An outfit from your clothes, blurred" className="w-full aspect-square md:aspect-[4/5] blur-md scale-105" />
        <div className="absolute inset-0 bg-white/40 flex flex-col items-center justify-center text-center p-8">
          <span className="w-14 h-14 rounded-full bg-gray-900 text-white flex items-center justify-center"><Lock className="w-6 h-6" aria-hidden="true" /></span>
          <p className="mt-4 font-display text-xl font-bold tracking-tight text-gray-900">Let Pro pick for you</p>
          <p className="mt-1 text-gray-800">Outfits from your own clothes, for any occasion and season. {money(planById('pro').monthly)} a month.</p>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onMix} className="flex-1 h-12 rounded-full text-sm font-semibold text-gray-900 bg-gray-100">Make my own</button>
        <button type="button" onClick={() => openPlans({ reason: 'find' })} className="flex-1 h-12 rounded-full text-sm font-semibold text-white bg-brand-600">See Pro</button>
      </div>
    </div>
  );
}

function Saved({ clothes, onEdit, onMix }) {
  const looks = useLooks();
  const [openId, setOpenId] = useState(null);
  const byId = useMemo(() => new Map(clothes.map((c) => [String(c.id), c])), [clothes]);
  const list = looks.map((l) => ({ id: l.id, items: l.itemIds.map((id) => byId.get(String(id))).filter(Boolean) })).filter((l) => l.items.length);
  const open = list.find((l) => l.id === openId);

  if (!list.length) {
    return (
      <div className="py-16 max-w-sm mx-auto text-center">
        <h2 className="font-display text-xl font-bold tracking-tight text-gray-900">No saved looks yet</h2>
        <p className="mt-1.5 text-gray-600">Tap the bookmark on an outfit you like, and it waits for you here.</p>
        <button type="button" onClick={onMix} className="mt-5 h-12 px-6 rounded-full text-sm font-semibold text-white bg-gray-900">Mix and match</button>
      </div>
    );
  }
  return (
    <>
      <ul className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5 md:gap-6">
        {list.map((l) => (
          <li key={l.id}>
            <button type="button" onClick={() => setOpenId(l.id)} className="block w-full text-left active:scale-[0.98] transition-transform">
              <OutfitCollage items={l.items} className="w-full aspect-[4/5] rounded-3xl" />
              <span className="block mt-2 text-sm font-medium text-gray-900 truncate">{outfitNames(l.items, 2)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={Boolean(open)} onClose={() => setOpenId(null)} title="Saved look">
        {open && (
          <>
            <OutfitCollage items={open.items} className="w-full h-[min(46dvh,26rem)] rounded-3xl" />
            <p className="mt-3 mb-3 text-sm font-medium text-gray-900">{outfitNames(open.items, 6)}</p>
            <LookActions items={open.items} />
            <div className="mt-2 flex -mx-2">
              <button type="button" onClick={() => { setOpenId(null); onEdit(open.items.map((i) => i.id)); }} className="h-12 px-3 inline-flex items-center gap-2 text-sm font-semibold text-gray-900">
                <Pencil className="w-4 h-4" aria-hidden="true" /> Change it
              </button>
              <button type="button" onClick={() => { setOpenId(null); deleteLook(open.id); toast('Deleted'); }} className="h-12 px-3 inline-flex items-center gap-2 text-sm font-semibold text-red-700">
                <Trash2 className="w-4 h-4" aria-hidden="true" /> Delete
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
