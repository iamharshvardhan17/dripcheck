'use client';

import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, Plus } from 'lucide-react';
import { buzz } from '@/lib/nativeApp';
import ItemPhoto from './ItemPhoto';

/** One row of clothes to swipe through. The one in the middle is picked. */
export default function SwipeRow({ label, items, value, onPick, onAll, onAdd, size }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const placed = useRef(false);
  const at = Math.max(0, items.findIndex((i) => i.id === value));

  // Bring the picked piece to the middle when it was changed from elsewhere
  useEffect(() => {
    const el = ref.current;
    const child = el?.children[at];
    if (!child) return;
    const left = child.offsetLeft - (el.clientWidth - child.clientWidth) / 2;
    if (Math.abs(el.scrollLeft - left) > 6) el.scrollTo({ left, behavior: placed.current ? 'smooth' : 'instant' });
    placed.current = true;
  }, [at, items]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onScroll = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const middle = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      [...el.children].forEach((c, i) => {
        const off = (n) => Math.abs(n.offsetLeft + n.clientWidth / 2 - middle);
        if (off(c) < off(el.children[best])) best = i;
      });
      if (items[best] && items[best].id !== value) {
        buzz();
        onPick(items[best].id);
      }
    }, 110);
  };
  const step = (by) => items[at + by] && onPick(items[at + by].id);

  if (!items.length) {
    return (
      <div className={`${size} flex items-center justify-center`}>
        <button type="button" onClick={onAdd} className="h-12 px-5 rounded-full inline-flex items-center gap-2 bg-white text-sm font-semibold text-gray-900">
          <Plus className="w-4 h-4" aria-hidden="true" /> Add {label.toLowerCase()}
        </button>
      </div>
    );
  }
  return (
    <div role="group" aria-label={`${label}: ${items[at]?.name}, ${at + 1} of ${items.length}`} className="relative group">
      <ul ref={ref} onScroll={onScroll} className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory px-[25%]">
        {items.map((item, i) => (
          <li key={item.id} className="w-full flex-shrink-0 snap-center [scroll-snap-stop:always]">
            <button
              type="button"
              tabIndex={i === at ? 0 : -1}
              onClick={() => (i === at ? onAll?.() : onPick(item.id))}
              aria-label={i === at && onAll ? `${item.name}. See all` : item.name}
              className={`block w-full ${size} transition-[opacity,transform] duration-200 ${i === at ? '' : 'opacity-30 scale-[0.8]'}`}
            >
              {Math.abs(i - at) < 4 && <RowPhoto item={item} />}
            </button>
          </li>
        ))}
      </ul>
      {onAll && (
        <button type="button" onClick={onAll} aria-label={`See all: ${label}`} className="absolute left-3 top-1 h-9 pl-2.5 pr-3 rounded-full bg-white/90 inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800">
          <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" /> {items.length}
        </button>
      )}
      {[[-1, ChevronLeft, 'left-3', 'Previous'], [1, ChevronRight, 'right-3', 'Next']].map(([by, Icon, side, name]) => (
        <button
          key={name}
          type="button"
          onClick={() => step(by)}
          disabled={!items[at + by]}
          aria-label={`${name}: ${label}`}
          className={`absolute ${side} bottom-1/3 hidden md:flex w-10 h-10 rounded-full bg-white items-center justify-center text-gray-900 shadow-soft disabled:opacity-0`}
        >
          <Icon className="w-5 h-5" />
        </button>
      ))}
    </div>
  );
}

const RowPhoto = ({ item }) => <ItemPhoto item={item} eager className="w-full h-full !bg-transparent [&>img]:p-2 [&>img]:object-contain [&>img]:rounded-xl" />;
