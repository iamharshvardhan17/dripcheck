'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Shuffle } from 'lucide-react';
import { openAdd } from '@/lib/addClothes';
import { seasonNow } from '@/lib/finder';
import { buzz } from '@/lib/nativeApp';
import { outfitItems, outfitNames } from '@/lib/outfits';
import { suggestOutfits } from '@/lib/wardrobeEngine';
import Chip, { ChipRow } from './Chip';
import ItemPhoto from './ItemPhoto';
import { LookActions } from './LookCard';
import Sheet from './Sheet';
import SwipeRow from './SwipeRow';

const CARRY = 3; // bags, watches and the like at once
const LABELS = { tops: 'Top', bottoms: 'Bottom', shoes: 'Shoes', ethnic: 'Dress or traditional', outerwear: 'Layer', accessories: 'Bags and accessories' };
const EMPTY = { tops: null, bottoms: null, shoes: null, ethnic: null, outerwear: null, accessories: [] };

/** Turns a list of clothes into picks, one per place on the body. */
function picksFrom(items) {
  const p = { ...EMPTY, accessories: [] };
  items.forEach((i) => {
    if (i.category === 'accessories') p.accessories = [...p.accessories, i.id].slice(0, CARRY);
    else if (i.category in p) p[i.category] = i.id;
  });
  return p;
}

/**
 * Make an outfit by swiping: tops above bottoms above shoes, the way they are worn. The piece in
 * the middle of each row is the one that is picked. `start` is a list of clothes to begin with.
 */
export default function MixAndMatch({ clothes, start, day }) {
  const by = useMemo(() => {
    const g = { tops: [], bottoms: [], shoes: [], ethnic: [], outerwear: [], accessories: [] };
    clothes.forEach((c) => g[c.category]?.push(c));
    return g;
  }, [clothes]);
  const byId = useMemo(() => new Map(clothes.map((c) => [c.id, c])), [clothes]);

  const [picks, setPicks] = useState(null);
  const [one, setOne] = useState(false); // a dress or saree instead of a top and a bottom
  const [picker, setPicker] = useState(null); // the row whose clothes are shown all at once

  // Begin with what was asked for, completed with something that goes with it
  const begun = useRef(null);
  useEffect(() => {
    if (!clothes.length || (begun.current && begun.current === (start || 'none'))) return;
    begun.current = start || 'none';
    const wanted = picksFrom(start || []);
    const whole = Boolean(wanted.ethnic) && !wanted.tops && !wanted.bottoms;
    let base = EMPTY;
    if (!start || start.length === 1) {
      const looks = suggestOutfits(clothes, 'casual', seasonNow()).map(outfitItems);
      const match = start ? looks.find((l) => l.some((i) => i.id === start[0].id)) : looks[0];
      base = picksFrom(match || []);
    }
    const first = (cat) => by[cat][0]?.id || null;
    setPicks({
      tops: wanted.tops || base.tops || first('tops'),
      bottoms: wanted.bottoms || base.bottoms || first('bottoms'),
      shoes: wanted.shoes || base.shoes || first('shoes'),
      ethnic: wanted.ethnic || base.ethnic || first('ethnic'),
      outerwear: wanted.outerwear || null,
      accessories: wanted.accessories,
    });
    setOne(whole || (!by.tops.length && !by.bottoms.length && by.ethnic.length > 0));
  }, [clothes, start, by]);

  const pick = (cat, id) => setPicks((p) => ({ ...p, [cat]: id }));
  const rows = one ? ['ethnic', 'shoes'] : ['tops', 'bottoms', 'shoes'];
  const items = picks
    ? [picks.outerwear, ...rows.map((r) => picks[r]), ...picks.accessories].map((id) => byId.get(id)).filter(Boolean)
    : [];

  const shuffle = () => {
    buzz();
    const any = (cat) => by[cat][Math.floor(Math.random() * by[cat].length)]?.id || null;
    setPicks((p) => ({ ...p, ...Object.fromEntries(rows.map((r) => [r, any(r)])) }));
  };
  const choose = (item) => {
    buzz();
    if (picker === 'accessories') {
      setPicks((p) => {
        const has = p.accessories.includes(item.id);
        return { ...p, accessories: has ? p.accessories.filter((id) => id !== item.id) : [...p.accessories, item.id].slice(-CARRY) };
      });
      return;
    }
    pick(picker, picker === 'outerwear' && picks.outerwear === item.id ? null : item.id);
    setPicker(null);
  };

  if (!picks) return <div className="mt-4 h-[30rem] rounded-[1.75rem] bg-tile animate-pulse" aria-busy="true" />;

  return (
    <div className="lg:grid lg:grid-cols-[1fr_20rem] lg:gap-12 lg:items-start max-w-4xl">
      <div>
        <div className="flex items-center justify-between gap-3 mb-3">
          {by.ethnic.length > 0 ? (
            <ChipRow label="Kind of outfit">
              <Chip on={!one} onClick={() => setOne(false)}>Top and bottom</Chip>
              <Chip on={one} onClick={() => setOne(true)}>Dress</Chip>
            </ChipRow>
          ) : <span />}
          <button type="button" onClick={shuffle} className="h-10 pl-3 pr-4 flex-shrink-0 rounded-full inline-flex items-center gap-2 text-sm font-semibold text-gray-900 bg-gray-100 active:scale-95">
            <Shuffle className="w-4 h-4" aria-hidden="true" /> Shuffle
          </button>
        </div>

        <div className="relative rounded-[1.75rem] bg-tile overflow-hidden py-2">
          {rows.map((cat) => (
            <SwipeRow
              key={cat}
              label={LABELS[cat]}
              items={by[cat]}
              value={picks[cat]}
              onPick={(id) => pick(cat, id)}
              onAll={() => setPicker(cat)}
              onAdd={() => openAdd()}
              size={{ tops: 'h-40 md:h-52', bottoms: 'h-52 md:h-72', ethnic: 'h-[23rem] md:h-[31rem]', shoes: 'h-24 md:h-32' }[cat]}
            />
          ))}
          {/* What goes over and beside it */}
          <Extra className="top-3" label="Layer" item={byId.get(picks.outerwear)} show={by.outerwear.length > 0} onClick={() => setPicker('outerwear')} />
          <Extra
            className="top-[5.25rem]"
            label="Bag"
            item={byId.get(picks.accessories[0])}
            count={picks.accessories.length}
            show={by.accessories.length > 0}
            onClick={() => setPicker('accessories')}
          />
        </div>
      </div>

      <div className="mt-3 lg:mt-14">
        <p className="mb-3 text-sm text-gray-700 min-h-[1.25rem] line-clamp-2" aria-live="polite">{outfitNames(items, 5)}</p>
        <LookActions items={items} day={day} />
      </div>

      <Sheet open={Boolean(picker)} onClose={() => setPicker(null)} title={LABELS[picker] || ''} wide
        footer={picker === 'accessories' ? (
          <button type="button" onClick={() => setPicker(null)} className="w-full h-12 rounded-full text-base font-semibold text-white bg-gray-900">
            {picks.accessories.length ? `Done, ${picks.accessories.length} picked` : 'Done'}
          </button>
        ) : null}
      >
        {picker && <PickGrid items={by[picker]} picked={picker === 'accessories' ? picks.accessories : [picks[picker]]} onPick={choose} />}
      </Sheet>
    </div>
  );
}

function Extra({ label, item, count = 0, show, onClick, className }) {
  if (!show) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={item ? `${label}: ${item.name}. Change` : `Add a ${label.toLowerCase()}`}
      className={`absolute right-3 z-10 w-16 h-16 rounded-2xl bg-white flex flex-col items-center justify-center overflow-hidden active:scale-95 ${className}`}
    >
      {item ? (
        <ItemPhoto item={item} className="w-full h-full !bg-white" />
      ) : (
        <>
          <Plus className="w-5 h-5 text-gray-900" aria-hidden="true" />
          <span className="text-xs font-medium text-gray-700">{label}</span>
        </>
      )}
      {count > 1 && <span className="absolute bottom-1 right-1 min-w-[1.25rem] h-5 px-1 rounded-full bg-gray-900 text-white text-xs font-semibold flex items-center justify-center">{count}</span>}
    </button>
  );
}

function PickGrid({ items, picked, onPick }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = items.filter((c) => !q || [c.name, c.subcategory, c.colorName].some((v) => v?.toLowerCase().includes(q)));
  return (
    <div>
      {items.length > 9 && (
        <div className="relative mb-4">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" aria-hidden="true" />
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search" className="w-full h-12 pl-11 pr-4 rounded-full bg-gray-100 text-base placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-900" />
        </div>
      )}
      {!shown.length && <p className="py-8 text-center text-gray-600">Nothing found.</p>}
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-x-2.5 gap-y-4">
        {shown.map((item) => {
          const on = picked.includes(item.id);
          return (
            <li key={item.id}>
              <button type="button" aria-pressed={on} onClick={() => onPick(item)} className="block w-full text-left active:scale-[0.98]">
                <ItemPhoto item={item} className={`w-full aspect-[3/4] rounded-2xl ${on ? 'ring-2 ring-gray-900 ring-offset-2' : ''}`} />
                <span className="block mt-2 text-sm font-medium text-gray-900 truncate">{item.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
