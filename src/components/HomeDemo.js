'use client';

import { useState } from 'react';
import { Shuffle } from 'lucide-react';
import { SAMPLE_CLOTHES } from '@/lib/sampleClothes';
import SwipeRow from './SwipeRow';

const ROWS = [
  { kind: 'tops', label: 'Top', size: 'h-40 sm:h-48' },
  { kind: 'bottoms', label: 'Bottom', size: 'h-52 sm:h-60' },
  { kind: 'shoes', label: 'Shoes', size: 'h-24 sm:h-28' },
].map((row) => ({ ...row, items: SAMPLE_CLOTHES.filter((c) => c.category === row.kind) }));

/** The outfit maker itself, with sample clothes, to play with on the homepage. */
export default function HomeDemo() {
  const [picks, setPicks] = useState({ tops: 'sample-2', bottoms: 'sample-6', shoes: 'sample-10' });
  const shuffle = () =>
    setPicks((now) =>
      Object.fromEntries(
        ROWS.map(({ kind, items }) => {
          const others = items.filter((i) => i.id !== now[kind]);
          return [kind, others[Math.floor(Math.random() * others.length)].id];
        })
      )
    );

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="rounded-[2rem] bg-tile overflow-hidden py-3">
        {ROWS.map(({ kind, label, size, items }) => (
          <SwipeRow key={kind} label={label} items={items} value={picks[kind]} onPick={(id) => setPicks((p) => ({ ...p, [kind]: id }))} size={size} />
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 pl-2">
        <p className="text-gray-700">Swipe a row to change the outfit</p>
        <button type="button" onClick={shuffle} className="h-12 pl-4 pr-5 rounded-full inline-flex items-center gap-2 text-sm font-semibold text-gray-900 bg-gray-100 hover:bg-gray-200 active:scale-95">
          <Shuffle className="w-4 h-4" aria-hidden="true" /> Shuffle
        </button>
      </div>
    </div>
  );
}
