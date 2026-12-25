'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Heart, Pencil, Trash2 } from 'lucide-react';
import { OCCASIONS, SEASONS } from '@/lib/constants';
import { openEdit } from '@/lib/addClothes';
import { buzz } from '@/lib/nativeApp';
import { deleteCloth, toggleFavorite } from '@/lib/store';
import { toast } from '@/lib/toast';
import { dayKey, lastWornText, logWear, unlogWear } from '@/lib/wearLog';
import ItemPhoto from './ItemPhoto';
import Sheet from './Sheet';

const labels = (list, values) => list.filter((o) => values?.includes(o.value)).map((o) => o.label).join(', ');

/** Everything about one piece of clothing, and what you can do with it. */
export default function ItemSheet({ item, onClose }) {
  const [sure, setSure] = useState(false);
  const router = useRouter();
  useEffect(() => setSure(false), [item?.id]);

  const wornToday = item?.lastWornDays === 0;
  const wear = () => {
    buzz();
    if (wornToday) unlogWear(item.id, dayKey());
    else {
      logWear([item.id]);
      toast('Added to what you wore today');
    }
  };

  return (
    <Sheet
      open={Boolean(item)}
      onClose={onClose}
      title={item?.name || ''}
      footer={
        item && (sure ? (
          <div className="flex items-center gap-2">
            <p className="flex-1 text-sm font-medium text-gray-900">Delete it for good?</p>
            <button type="button" onClick={() => setSure(false)} className="h-12 px-5 rounded-full text-sm font-semibold text-gray-700 bg-gray-100">Keep</button>
            <button
              type="button"
              onClick={() => {
                deleteCloth(item.id);
                onClose();
                toast('Deleted');
              }}
              className="h-12 px-5 rounded-full text-sm font-semibold text-white bg-red-700"
            >
              Delete
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                router.push(`/outfit?build=${encodeURIComponent(item.id)}`);
              }}
              className="flex-1 h-12 rounded-full text-sm font-semibold text-gray-900 bg-gray-100 hover:bg-gray-200 active:scale-[0.99]"
            >
              Make an outfit
            </button>
            <button
              type="button"
              onClick={wear}
              aria-pressed={wornToday}
              className={`flex-1 h-12 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.99] ${
                wornToday ? 'text-emerald-800 bg-emerald-50' : 'text-white bg-brand-600 hover:bg-brand-700'
              }`}
            >
              {wornToday && <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />}
              {wornToday ? 'Worn today' : 'Wear today'}
            </button>
          </div>
        ))
      }
    >
      {item && (
        <div>
          <div className="relative">
            <ItemPhoto item={item} alt={item.name} eager className="w-full h-[min(44dvh,24rem)] rounded-3xl [&>img]:object-contain" />
            <button
              type="button"
              onClick={() => {
                buzz();
                toggleFavorite(item.id);
              }}
              aria-pressed={Boolean(item.favorite)}
              aria-label={item.favorite ? 'Remove from favorites' : 'Add to favorites'}
              className="absolute top-2 right-2 w-12 h-12 rounded-full bg-white/90 flex items-center justify-center active:scale-90"
            >
              <Heart className={`w-5 h-5 ${item.favorite ? 'fill-brand-600 text-brand-600' : 'text-gray-700'}`} />
            </button>
          </div>

          <p className="mt-4 text-sm text-gray-600 first-letter:uppercase">
            {[item.subcategory || item.category, item.colorName].filter(Boolean).join(' · ')}
          </p>
          {item._full && (
            <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Your plan is full, so this piece is only on this phone.</p>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-px rounded-2xl overflow-hidden bg-gray-100 border border-gray-100">
            {[
              ['Worn', item.timesWorn ? `${item.timesWorn} ${item.timesWorn === 1 ? 'time' : 'times'}` : 'Not yet'],
              ['Last time', item.timesWorn || item.lastWornDays !== undefined ? lastWornText(item) : 'Never'],
              ['Good for', labels(OCCASIONS, item.occasions) || 'Anything'],
              ['Season', labels(SEASONS, item.seasons) || 'All Seasons'],
            ].map(([k, v]) => (
              <div key={k} className="bg-white px-4 py-3">
                <dt className="text-xs text-gray-600">{k}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-gray-900">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-2 flex -mx-2">
            <button type="button" onClick={() => { onClose(); openEdit(item); }} className="h-12 px-3 inline-flex items-center gap-2 text-sm font-semibold text-gray-900">
              <Pencil className="w-4 h-4" aria-hidden="true" /> Edit
            </button>
            <button type="button" onClick={() => setSure(true)} className="h-12 px-3 inline-flex items-center gap-2 text-sm font-semibold text-red-700">
              <Trash2 className="w-4 h-4" aria-hidden="true" /> Delete
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
