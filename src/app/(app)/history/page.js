'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import ItemPhoto from '@/components/ItemPhoto';
import OutfitCollage from '@/components/OutfitCollage';
import { bodyOrder, mainPiece } from '@/lib/outfits';
import { useClothes } from '@/lib/useClothes';
import { dayKey, dayLabel, isDayKey, parseDay, unlogWear, useToday, useWearLog } from '@/lib/wearLog';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// Dates depend on the visitor's own clock and language, so the calendar is drawn only in the browser
export default function HistoryPage() {
  const today = useToday();
  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 pt-1 md:pt-8 pb-10 animate-fade-in">
      <h1 className="sr-only md:not-sr-only md:block md:font-display md:text-4xl md:font-extrabold md:tracking-tight md:text-gray-900 md:mb-6">What I wore</h1>
      {today ? <Calendar today={today} /> : <div className="h-[28rem] max-w-lg rounded-3xl bg-tile animate-pulse" aria-busy="true" />}
    </main>
  );
}

function Calendar({ today }) {
  const { clothes } = useClothes();
  const days = useWearLog();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7)); // 'YYYY-MM'
  const panel = useRef(null);

  // /history?day=YYYY-MM-DD, from the week on the home screen
  useEffect(() => {
    const day = new URLSearchParams(window.location.search).get('day');
    if (isDayKey(day) && day <= today) {
      setSelected(day);
      setMonth(day.slice(0, 7));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Left open overnight: move on to the new day
  const before = useRef(today);
  useEffect(() => {
    if (selected === before.current) setSelected(today);
    before.current = today;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const byId = useMemo(() => new Map(clothes.map((c) => [String(c.id), c])), [clothes]);
  // Leaves out clothes that have since been deleted
  const itemsOn = (day) => (days[day] || []).map((id) => byId.get(id)).filter(Boolean);

  const cells = useMemo(() => {
    const first = parseDay(`${month}-01`);
    const blanks = (first.getDay() + 6) % 7; // weeks start on Monday
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return [...Array(blanks).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  }, [month]);

  const step = (by) => {
    const d = parseDay(`${month}-01`);
    d.setMonth(d.getMonth() + by);
    setMonth(dayKey(d).slice(0, 7));
  };
  const logged = Object.keys(days).filter((d) => d.startsWith(month) && itemsOn(d).length).length;
  const items = bodyOrder(itemsOn(selected));

  const pick = (day) => {
    setSelected(day);
    // On phones the outfit is below the calendar, so bring it into view
    requestAnimationFrame(() => {
      const top = panel.current?.getBoundingClientRect().top;
      if (top > window.innerHeight * 0.62) panel.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  return (
    <div className="lg:grid lg:grid-cols-[1fr_22rem] lg:gap-14 lg:items-start">
      <section aria-label="Calendar">
        <div className="flex items-center justify-between -mx-2">
          <button type="button" onClick={() => step(-1)} aria-label="Previous month" className="w-12 h-12 rounded-full flex items-center justify-center text-gray-900 active:bg-gray-100"><ChevronLeft className="w-5 h-5" /></button>
          <div className="text-center">
            <h2 className="font-display text-lg font-bold tracking-tight text-gray-900">{parseDay(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
            <p className="text-xs text-gray-600">{logged ? `${logged} ${logged === 1 ? 'day' : 'days'} logged` : 'Nothing logged yet'}</p>
          </div>
          <button type="button" onClick={() => step(1)} disabled={month >= today.slice(0, 7)} aria-label="Next month" className="w-12 h-12 rounded-full flex items-center justify-center text-gray-900 active:bg-gray-100 disabled:opacity-25"><ChevronRight className="w-5 h-5" /></button>
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1.5 md:gap-2.5 text-center text-xs text-gray-600" aria-hidden="true">
          {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5 md:gap-2.5">
          {cells.map((day, i) => {
            if (!day) return <span key={`blank-${i}`} />;
            const on = itemsOn(day);
            const main = mainPiece(on);
            const later = day > today;
            return (
              <button
                key={day}
                type="button"
                disabled={later}
                onClick={() => pick(day)}
                aria-pressed={day === selected}
                aria-label={`${dayLabel(day, today)}: ${on.length ? `${on.length} pieces` : 'nothing logged'}`}
                className={`relative aspect-[3/4] rounded-xl ${day === selected ? 'ring-2 ring-gray-900 ring-offset-2' : ''} ${later ? 'opacity-40' : 'active:scale-95'}`}
              >
                {main ? <ItemPhoto item={main} className="w-full h-full rounded-xl [&>img]:p-1 [&>img]:pt-5" /> : <span className="block w-full h-full rounded-xl bg-tile" />}
                <span className={`absolute top-1 left-1 min-w-[1.25rem] h-5 px-1 rounded-full text-xs flex items-center justify-center ${day === today ? 'bg-brand-600 text-white font-bold' : 'text-gray-800'}`}>
                  {Number(day.slice(8))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section ref={panel} aria-live="polite" className="mt-8 lg:mt-14">
        <h2 className="font-display text-lg font-bold tracking-tight text-gray-900">{dayLabel(selected, today)}</h2>
        {items.length > 0 ? (
          <>
            <OutfitCollage items={items} className="mt-3 w-full aspect-square max-w-sm rounded-[1.75rem]" />
            <ul className="mt-3 divide-y divide-gray-100">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-1.5">
                  <ItemPhoto item={item} className="w-11 h-14 rounded-xl flex-shrink-0" />
                  <span className="flex-1 min-w-0 text-sm font-medium text-gray-900 truncate">{item.name}</span>
                  <button type="button" onClick={() => unlogWear(item.id, selected)} aria-label={`Remove ${item.name} from ${dayLabel(selected, today)}`} className="w-11 h-11 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-900 active:bg-gray-100">
                    <X className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-gray-600">Nothing logged for this day.</p>
        )}
        <Link
          href={selected === today ? '/outfit?mode=build' : `/outfit?mode=build&date=${selected}`}
          className={`mt-4 h-12 px-6 rounded-full inline-flex items-center gap-2 text-sm font-semibold ${items.length ? 'text-gray-900 bg-gray-100' : 'text-white bg-brand-600'}`}
        >
          <Plus className="w-4 h-4" aria-hidden="true" /> {items.length ? 'Add more' : selected === today ? 'Add what I’m wearing' : 'Add what I wore'}
        </Link>
      </section>
    </div>
  );
}
