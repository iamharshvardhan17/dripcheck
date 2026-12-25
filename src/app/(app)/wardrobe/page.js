'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Check, Heart, Plus, Search, X } from 'lucide-react';
import Chip, { ChipRow } from '@/components/Chip';
import ItemPhoto from '@/components/ItemPhoto';
import ItemSheet from '@/components/ItemSheet';
import SampleNote from '@/components/SampleNote';
import { openAdd } from '@/lib/addClothes';
import { getCurrentUser } from '@/lib/auth';
import { useMyPlan } from '@/lib/billing';
import { CATEGORIES } from '@/lib/constants';
import { clothesLimit, openPlans } from '@/lib/plans';
import { retryFull } from '@/lib/store';
import { useClothes } from '@/lib/useClothes';
import { useWearLog, withLastWorn } from '@/lib/wearLog';

const added = (c) => new Date(c.dateAdded || 0).getTime();
const SORTS = {
  newest: { label: 'Newest first', by: (a, b) => added(b) - added(a) },
  oldest: { label: 'Oldest first', by: (a, b) => added(a) - added(b) },
  most_worn: { label: 'Most worn', by: (a, b) => (b.timesWorn || 0) - (a.timesWorn || 0) },
  // Never worn first, then the longest since the last time
  not_lately: { label: 'Not worn lately', by: (a, b) => order(b.lastWornDays) - order(a.lastWornDays) || (a.timesWorn || 0) - (b.timesWorn || 0) },
};
const order = (days) => (days === undefined ? 1e6 : days);

export default function WardrobePage() {
  const { clothes, ready, failed, retry } = useClothes();
  const days = useWearLog();
  const [kind, setKind] = useState('all'); // 'all' | 'favorites' | a category
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [openId, setOpenId] = useState(null);
  const [mine, setMine] = useState(false);
  const plan = useMyPlan();
  const limit = clothesLimit(plan);

  // Opened with a wish, e.g. /wardrobe?category=shoes or /wardrobe?add=1
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('show') === 'favorites') setKind('favorites');
    if (SORTS[params.get('sort')]) setSort(params.get('sort'));
    if (CATEGORIES.some((c) => c.value === params.get('category'))) setKind(params.get('category'));
    if (params.get('add')) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
      setTimeout(() => openAdd(), 0); // once everything on the page is listening
    }
    const look = () => setMine(Boolean(getCurrentUser()?.id));
    look();
    window.addEventListener('capsul_auth_changed', look);
    return () => window.removeEventListener('capsul_auth_changed', look);
  }, []);

  // Clothes that didn't fit go to the account as soon as there is room
  useEffect(() => {
    if (plan) retryFull(plan);
  }, [plan, clothes.length]);

  const live = useMemo(() => withLastWorn(clothes, days), [clothes, days]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return live
      .filter((c) => kind === 'all' || (kind === 'favorites' ? c.favorite : c.category === kind))
      .filter((c) => !q || [c.name, c.subcategory, c.colorName].some((v) => v?.toLowerCase().includes(q)))
      .sort(SORTS[sort].by);
  }, [live, kind, query, sort]);
  const count = (value) => live.filter((c) => c.category === value).length;

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 pt-1 md:pt-8 pb-10 animate-fade-in">
      <div className="md:flex md:items-center md:gap-6 md:mb-5">
        <h1 className="sr-only md:not-sr-only md:font-display md:text-4xl md:font-extrabold md:tracking-tight text-gray-900">Wardrobe</h1>
        <div className="flex items-center gap-2 md:ml-auto md:w-96">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              placeholder={live.length ? `Search ${live.length} clothes` : 'Search'}
              aria-label="Search your clothes"
              className="w-full h-12 pl-11 pr-11 rounded-full bg-gray-100 text-base text-gray-900 placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-900"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-0.5 top-0.5 w-11 h-11 rounded-full flex items-center justify-center text-gray-600">
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
          {/* The phone's own picker opens over this button */}
          <label className="relative w-12 h-12 flex-shrink-0 rounded-full bg-gray-100 flex items-center justify-center text-gray-900 focus-within:ring-2 focus-within:ring-gray-900" title={SORTS[sort].label}>
            <ArrowUpDown className="w-5 h-5" aria-hidden="true" />
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
              {Object.entries(SORTS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </div>

      <ChipRow label="Show" className="mt-3 -mx-5 px-5 md:mx-0 md:px-0">
        <Chip on={kind === 'all'} onClick={() => setKind('all')}>All</Chip>
        <Chip on={kind === 'favorites'} onClick={() => setKind('favorites')} aria-label="Favorites">
          <Heart className={`w-4 h-4 ${kind === 'favorites' ? 'fill-white' : ''}`} aria-hidden="true" />
        </Chip>
        {CATEGORIES.filter((c) => count(c.value) || c.value === kind).map((c) => (
          <Chip key={c.value} on={kind === c.value} onClick={() => setKind(c.value)}>{c.label}</Chip>
        ))}
      </ChipRow>

      <SampleNote className="mt-4" />
      {mine && plan && limit !== Infinity && live.length >= limit * 0.7 && (
        <button type="button" onClick={() => openPlans({ reason: live.length >= limit ? 'limit' : 'browse' })} className="mt-4 w-full flex items-center justify-between gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-left text-sm text-gray-800">
          {live.length} of {limit} clothes used
          <span className="font-semibold text-brand-700">Get more space</span>
        </button>
      )}

      {!ready ? (
        <ul className="mt-5 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-x-2.5 gap-y-5 md:gap-x-5 md:gap-y-8" aria-busy="true">
          {Array.from({ length: 12 }, (_, i) => <li key={i} className="aspect-[3/4] rounded-2xl bg-tile animate-pulse" />)}
        </ul>
      ) : failed ? (
        <Message title="We couldn’t load your clothes" text="They are safe. Check your internet and try again." button="Try again" onClick={retry} alert />
      ) : !clothes.length ? (
        <Message title="Your wardrobe is empty" text="Start with the things you wear most. You can pick several photos at once." button="Add clothes" onClick={() => openAdd()} />
      ) : !shown.length ? (
        kind === 'favorites' && !query ? (
          <Message title="No favorites yet" text="Open a piece and tap the heart to find it here." button="Show all" onClick={() => setKind('all')} />
        ) : (
          <Message title="Nothing found" text="Try another word, or look through everything." button="Show all" onClick={() => { setKind('all'); setQuery(''); }} />
        )
      ) : (
        <ul className="mt-5 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-x-2.5 gap-y-5 md:gap-x-5 md:gap-y-8">
          {shown.map((item, i) => (
            <li key={item.id}>
              <button type="button" onClick={() => setOpenId(item.id)} className="block w-full text-left active:scale-[0.98] transition-transform">
                <span className="relative block">
                  <ItemPhoto item={item} eager={i < 9} className="w-full aspect-[3/4] rounded-2xl" />
                  {item.favorite && <Heart className="absolute top-2.5 right-2.5 w-4 h-4 fill-brand-600 text-brand-600" aria-label="Favorite" />}
                  {item.lastWornDays === 0 && (
                    <span className="absolute bottom-2 left-2 h-6 pl-1.5 pr-2 rounded-full bg-white inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                      <Check className="w-3 h-3" strokeWidth={3.5} aria-hidden="true" /> Today
                    </span>
                  )}
                </span>
                <span className="block mt-2 text-sm font-medium leading-tight text-gray-900 truncate">{item.name}</span>
                <span className="block mt-0.5 text-xs text-gray-600">
                  {item._full ? 'Only on this phone' : item.timesWorn ? `Worn ${item.timesWorn}×` : 'Not worn yet'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <ItemSheet item={openId && live.find((c) => c.id === openId)} onClose={() => setOpenId(null)} />
    </main>
  );
}

function Message({ title, text, button, onClick, alert }) {
  return (
    <div role={alert ? 'alert' : undefined} className="py-16 max-w-sm mx-auto text-center">
      <h2 className="font-display text-xl font-bold tracking-tight text-gray-900">{title}</h2>
      <p className="mt-1.5 text-gray-600">{text}</p>
      <button type="button" onClick={onClick} className="mt-5 h-12 px-6 rounded-full inline-flex items-center gap-2 text-sm font-semibold text-white bg-gray-900">
        {button === 'Add clothes' && <Plus className="w-4 h-4" aria-hidden="true" />} {button}
      </button>
    </div>
  );
}
