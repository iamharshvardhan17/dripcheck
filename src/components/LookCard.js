'use client';

import { useState } from 'react';
import { Bookmark, Check, PersonStanding, Shuffle } from 'lucide-react';
import { MAX_LOOKS, deleteLook, lookKey, saveLook, useLooks } from '@/lib/looks';
import { buzz } from '@/lib/nativeApp';
import { outfitNames } from '@/lib/outfits';
import { toast } from '@/lib/toast';
import { dayLabel, logWear, useToday, useWearLog } from '@/lib/wearLog';
import OutfitCollage from './OutfitCollage';
import TryOnModal from './TryOn';

const ICON = 'w-12 h-12 flex-shrink-0 rounded-full flex items-center justify-center bg-gray-100 text-gray-900 hover:bg-gray-200 active:scale-95';

/** Wear, try on and save: what you can do with a set of clothes. `day` is a past day to log it for. */
export function LookActions({ items, day = null, onShuffle }) {
  const today = useToday();
  const days = useWearLog();
  const looks = useLooks();
  const [trying, setTrying] = useState(null);

  const ids = items.map((i) => i.id);
  const when = day || today;
  const worn = Boolean(when) && ids.length > 0 && ids.every((id) => (days[when] || []).includes(String(id)));
  const saved = looks.find((l) => lookKey(l.itemIds) === lookKey(ids));

  const wear = () => {
    buzz();
    logWear(ids, when);
    toast(day ? `Saved to ${dayLabel(day)}` : 'Saved to what you wore today');
  };
  const keep = () => {
    buzz();
    if (saved) deleteLook(saved.id);
    else if (looks.length >= MAX_LOOKS) toast(`You have ${MAX_LOOKS} saved looks. Delete one first.`);
    else {
      saveLook(ids);
      toast('Look saved');
    }
  };

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={wear}
        disabled={worn || !ids.length}
        className={`flex-1 h-12 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.99] ${
          worn ? 'bg-emerald-50 text-emerald-800' : 'bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40'
        }`}
      >
        {worn && <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />}
        {worn ? (day ? 'Logged' : 'Worn today') : day ? `Log for ${dayLabel(day)}` : 'Wear this'}
      </button>
      {onShuffle && (
        <button type="button" onClick={() => { buzz(); onShuffle(); }} aria-label="Show another" title="Show another" className={ICON}>
          <Shuffle className="w-5 h-5" />
        </button>
      )}
      <button type="button" onClick={() => setTrying(items)} disabled={!ids.length} aria-label="Try it on" title="Try it on" className={ICON}>
        <PersonStanding className="w-5 h-5" />
      </button>
      <button type="button" onClick={keep} disabled={!ids.length} aria-pressed={Boolean(saved)} aria-label={saved ? 'Remove from saved looks' : 'Save this look'} title={saved ? 'Saved' : 'Save'} className={ICON}>
        <Bookmark className={`w-5 h-5 ${saved ? 'fill-gray-900' : ''}`} />
      </button>
      <TryOnModal items={trying} onClose={() => setTrying(null)} />
    </div>
  );
}

/** An outfit as a picture, with its names and what you can do with it. */
export default function LookCard({ items, note, onShuffle, className = '', board = 'aspect-square md:aspect-[4/5]' }) {
  return (
    <article className={className}>
      <OutfitCollage key={lookKey(items.map((i) => i.id))} items={items} className={`w-full ${board} rounded-[1.75rem] animate-fade-in`} />
      <div className="mt-3 mb-3 min-h-[2.75rem]">
        <p className="text-sm font-semibold text-gray-900 line-clamp-1">{outfitNames(items)}</p>
        {note && <p className="mt-0.5 text-sm text-gray-600 line-clamp-1">{note}</p>}
      </div>
      <LookActions items={items} onShuffle={onShuffle} />
    </article>
  );
}
