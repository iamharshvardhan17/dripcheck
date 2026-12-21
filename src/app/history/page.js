'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import OutfitFigure, { Thumb, groupOutfit, bodyOrder } from '@/components/OutfitFigure';
import { getClothes, fetchClothesFromCloud } from '@/lib/store';
import {
  useToday,
  useWearLog,
  syncWearLog,
  unlogWear,
  withLastWorn,
  dayKey,
  dayLabel,
  parseDay,
  lastWornText,
} from '@/lib/wearLog';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X, Wand2 } from 'lucide-react';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// The piece that best stands for a day's outfit in the calendar
function mainPiece(items) {
  const g = groupOutfit(items);
  return g.ethnic[0] || g.tops[0] || g.outerwear[0] || g.bottoms[0] || items[0];
}

function buildLink(day, today) {
  return day === today ? '/outfit?mode=build' : `/outfit?mode=build&date=${day}`;
}

// Dates depend on the visitor's own clock and language, so the page is drawn only in the browser
export default function HistoryPage() {
  const today = useToday();
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Navbar />
      {today ? (
        <HistoryView today={today} />
      ) : (
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10" aria-busy="true">
          <div className="h-9 w-48 rounded-xl bg-gray-200/70 animate-pulse mb-6" />
          <div className="h-96 rounded-3xl bg-white border border-gray-100 animate-pulse" />
        </main>
      )}
    </div>
  );
}

function HistoryView({ today }) {
  const [clothes, setClothes] = useState([]);
  const [selected, setSelected] = useState(today);
  // Left open overnight: move on to the new day
  const lastToday = useRef(today);
  useEffect(() => {
    if (selected === lastToday.current) setSelected(today);
    lastToday.current = today;
  }, [today]);
  const [month, setMonth] = useState(() => today.slice(0, 7)); // 'YYYY-MM'
  const days = useWearLog();

  useEffect(() => {
    const sync = () => {
      setClothes(getClothes());
      fetchClothesFromCloud().then((synced) => {
        setClothes(synced);
        syncWearLog();
      });
    };
    sync();
    window.addEventListener('capsul_auth_changed', sync);
    return () => window.removeEventListener('capsul_auth_changed', sync);
  }, []);

  const byId = useMemo(() => new Map(clothes.map((c) => [String(c.id), c])), [clothes]);
  // Items for a day, leaving out anything that has since been deleted
  const itemsOn = (day) => (days[day] || []).map((id) => byId.get(id)).filter(Boolean);

  // Calendar cells for the shown month (weeks start on Monday)
  const cells = useMemo(() => {
    const first = parseDay(`${month}-01`);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
    ];
  }, [month]);

  const monthTitle = parseDay(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const stepMonth = (by) => {
    const d = parseDay(`${month}-01`);
    d.setMonth(d.getMonth() + by);
    setMonth(dayKey(d).slice(0, 7));
  };
  const canGoForward = month < today.slice(0, 7);

  const selectedItems = bodyOrder(itemsOn(selected));
  const isFuture = selected > today;

  // Last 7 days that have something logged
  const recentDays = useMemo(
    () =>
      Object.keys(days)
        .filter((d) => d <= today && (days[d] || []).some((id) => byId.has(id)))
        .sort()
        .reverse()
        .slice(0, 7),
    [days, byId, today]
  );

  // This month at a glance
  const monthStats = useMemo(() => {
    const monthDays = Object.keys(days).filter((d) => d.startsWith(today.slice(0, 7)));
    const worn = new Set(monthDays.flatMap((d) => days[d]).filter((id) => byId.has(id)));
    return { daysLogged: monthDays.length, pieces: worn.size, notWorn: Math.max(0, clothes.length - worn.size) };
  }, [days, byId, clothes.length, today]);

  // Clothes that haven't had a turn in 3+ weeks (never-worn first)
  const forgotten = useMemo(
    () =>
      withLastWorn(clothes, days)
        .filter((c) => c.lastWornDays === undefined || c.lastWornDays >= 21)
        .sort((a, b) => (b.lastWornDays ?? Infinity) - (a.lastWornDays ?? Infinity))
        .slice(0, 12),
    [clothes, days]
  );

  const panelRef = useRef(null);
  const pickDay = (day) => {
    setSelected(day);
    if (day.slice(0, 7) !== month) setMonth(day.slice(0, 7));
    // On phones the day's outfit sits below the calendar, so bring it into view
    requestAnimationFrame(() => {
      const rect = panelRef.current?.getBoundingClientRect();
      if (rect && (rect.top < 64 || rect.top > window.innerHeight * 0.6)) {
        panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  return (
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        <header className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 flex items-center gap-2">
            <CalendarDays className="w-7 h-7 text-brand-600" />
            What I wore
          </h1>
          <p className="mt-1 text-sm text-gray-500">See what you wore each day, so you don&apos;t repeat outfits and every piece gets a turn.</p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Calendar */}
          <section aria-label="Calendar" className="lg:col-span-7 bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
                className="w-11 h-11 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="text-base font-bold text-gray-900">{monthTitle}</h2>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                disabled={!canGoForward}
                aria-label="Next month"
                className="w-11 h-11 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center mb-1" aria-hidden="true">
              {WEEKDAYS.map((d, i) => (
                <span key={i} className="text-[11px] font-semibold text-gray-500">
                  {d}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, i) => {
                if (!day) return <span key={`blank-${i}`} />;
                const items = itemsOn(day);
                const main = items.length ? mainPiece(items) : null;
                const future = day > today;
                const isSel = day === selected;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={future}
                    onClick={() => pickDay(day)}
                    aria-pressed={isSel}
                    aria-label={`${dayLabel(day, today)}: ${items.length ? `${items.length} pieces` : 'nothing logged'}`}
                    className={`relative h-14 sm:h-16 rounded-xl flex flex-col items-center justify-start pt-1 gap-0.5 border transition-colors ${
                      isSel ? 'border-brand-500 bg-brand-50' : 'border-transparent hover:bg-gray-50'
                    } ${future ? 'opacity-30' : ''}`}
                  >
                    <span
                      className={`text-[11px] leading-4 font-semibold ${
                        day === today ? 'px-1.5 rounded-full bg-brand-600 text-white' : 'text-gray-700'
                      }`}
                    >
                      {Number(day.slice(8))}
                    </span>
                    {main && (
                      <span className="relative">
                        <Thumb item={main} className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-white shadow-sm" />
                        {items.length > 1 && (
                          <span className="absolute -bottom-0.5 -right-1.5 min-w-[1rem] h-4 px-0.5 rounded-full bg-gray-900 text-white text-[9px] font-bold flex items-center justify-center">
                            {items.length}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="mt-4 text-xs text-gray-500">
              This month: <strong className="text-gray-800">{monthStats.daysLogged}</strong> days logged ·{' '}
              <strong className="text-gray-800">{monthStats.pieces}</strong> different pieces worn ·{' '}
              <strong className="text-gray-800">{monthStats.notWorn}</strong> not worn yet
            </p>
          </section>

          {/* The chosen day, head to toe */}
          <section
            ref={panelRef}
            aria-live="polite"
            className="lg:col-span-5 bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-sm scroll-mt-20"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              {parseDay(selected).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h2 className="text-lg font-bold text-gray-900 mb-4">{dayLabel(selected, today)}</h2>

            {selectedItems.length > 0 ? (
              <div className="flex gap-4">
                <OutfitFigure items={selectedItems} size="md" />
                <ul className="flex-1 min-w-0 space-y-1.5">
                  {selectedItems.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-gray-900 truncate">{item.name}</span>
                        <span className="block text-[11px] text-gray-500 capitalize truncate">{item.subcategory || item.category}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setClothes(unlogWear(item.id, selected))}
                        aria-label={`Remove ${item.name} from ${dayLabel(selected, today)}`}
                        title="Remove from this day"
                        className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-gray-500 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-gray-500 mb-1">{isFuture ? 'This day hasn’t come yet.' : 'Nothing logged for this day.'}</p>
            )}

            {!isFuture && (
              <Link
                href={buildLink(selected, today)}
                className="mt-5 w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700"
              >
                <Plus className="w-3.5 h-3.5" />
                {selectedItems.length ? 'Add more to this day' : selected === today ? 'Log what I’m wearing' : 'Log what I wore'}
              </Link>
            )}
          </section>
        </div>

        {/* Recent days */}
        {recentDays.length > 0 && (
          <section className="mt-8">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Recent days</h2>
            <ul className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
              {recentDays.map((day) => (
                <li key={day} className="flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => pickDay(day)}
                    className={`bg-white rounded-2xl border p-3 shadow-sm text-left hover:border-brand-300 ${
                      day === selected ? 'border-brand-500' : 'border-gray-100'
                    }`}
                  >
                    <p className="text-xs font-bold text-gray-900 mb-2">{dayLabel(day, today)}</p>
                    <OutfitFigure items={itemsOn(day)} size="sm" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Forgotten clothes */}
        {forgotten.length > 0 && (
          <section className="mt-8">
            <h2 className="text-lg font-bold text-gray-900">Give these a turn</h2>
            <p className="text-xs text-gray-500 mb-3">Not worn in the last 3 weeks. Tap one to build an outfit around it.</p>
            <ul className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {forgotten.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/outfit?build=${encodeURIComponent(item.id)}`}
                    className="group block bg-white rounded-2xl border border-gray-100 p-1.5 shadow-sm hover:border-brand-300"
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden">
                      <Thumb item={item} alt="" className="w-full h-full" />
                      <span className="absolute right-1 top-1 w-6 h-6 rounded-full bg-white/90 text-brand-600 flex items-center justify-center shadow-sm">
                        <Wand2 className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <p className="mt-1.5 px-0.5 text-[11px] font-medium text-gray-800 truncate">{item.name}</p>
                    <p className="px-0.5 text-[10px] text-gray-500 truncate">{lastWornText(item.lastWornDays)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
  );
}
