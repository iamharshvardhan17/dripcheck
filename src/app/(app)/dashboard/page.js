'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Camera, ChevronRight, Images, Plus } from 'lucide-react';
import Chip, { ChipRow } from '@/components/Chip';
import ItemPhoto from '@/components/ItemPhoto';
import ItemSheet from '@/components/ItemSheet';
import LookCard from '@/components/LookCard';
import SampleNote from '@/components/SampleNote';
import { openAdd } from '@/lib/addClothes';
import { getCurrentUser } from '@/lib/auth';
import { CATEGORIES, OCCASIONS } from '@/lib/constants';
import { seasonNow, useFinder } from '@/lib/finder';
import { bodyOrder, mainPiece, outfitItems } from '@/lib/outfits';
import { openPlans } from '@/lib/plans';
import { useClothes } from '@/lib/useClothes';
import { suggestOutfits } from '@/lib/wardrobeEngine';
import { lastWornText, parseDay, shiftDay, useToday, useWearLog, withLastWorn } from '@/lib/wearLog';

const RESTED = 21; // days without a turn before a piece is brought up

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Hello';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function HomePage() {
  const { clothes, ready, failed, retry } = useClothes();
  const days = useWearLog();
  const today = useToday();
  const [name, setName] = useState('');
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    const look = () => setName(getCurrentUser()?.name?.split(' ')[0] || '');
    look();
    window.addEventListener('capsul_auth_changed', look);
    return () => window.removeEventListener('capsul_auth_changed', look);
  }, []);

  const live = useMemo(() => withLastWorn(clothes, days), [clothes, days]);
  const byId = useMemo(() => new Map(live.map((c) => [String(c.id), c])), [live]);
  const wornOn = (day) => (days[day] || []).map((id) => byId.get(id)).filter(Boolean);

  const rested = useMemo(
    () =>
      live
        .filter((c) => c.lastWornDays === undefined || c.lastWornDays >= RESTED)
        .sort((a, b) => (b.lastWornDays ?? Infinity) - (a.lastWornDays ?? Infinity))
        .slice(0, 12),
    [live]
  );
  const inUse = live.filter((c) => c.lastWornDays <= 30).length;

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 pt-2 md:pt-8 pb-10 animate-fade-in">
      <header className="mb-5">
        <h1 className="font-display text-[1.75rem] leading-9 md:text-4xl font-extrabold tracking-tight text-gray-900">
          {today ? greeting() : 'Hello'}{name && `, ${name}`}
        </h1>
        <p className="mt-0.5 text-base text-gray-600">
          {today ? parseDay(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : '\u00a0'}
        </p>
      </header>
      <SampleNote className="mb-6" />

      {!ready || !today ? (
        <div className="lg:grid lg:grid-cols-[25rem_1fr] lg:gap-14" aria-busy="true">
          <div className="aspect-square md:aspect-[4/5] rounded-[1.75rem] bg-tile animate-pulse" />
        </div>
      ) : failed ? (
        <div role="alert" className="py-10">
          <h2 className="text-lg font-bold text-gray-900">We couldn’t load your clothes</h2>
          <p className="mt-1 text-gray-600">They are safe. Check your internet and try again.</p>
          <button type="button" onClick={retry} className="mt-4 h-12 px-6 rounded-full text-sm font-semibold text-white bg-gray-900">Try again</button>
        </div>
      ) : clothes.length === 0 ? (
        <FirstClothes />
      ) : (
        <div className="lg:grid lg:grid-cols-[25rem_1fr] lg:gap-14 lg:items-start">
          <Today clothes={live} wearing={bodyOrder(wornOn(today))} />

          <div className="mt-10 lg:mt-0 space-y-10 min-w-0">
            <Shelf title="This week" href="/history" link="See calendar">
              <Week today={today} wornOn={wornOn} />
            </Shelf>

            <Shelf title="Your wardrobe" href="/wardrobe" link="See all">
              <ul className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 md:mx-0 md:px-0">
                {CATEGORIES.map((cat) => {
                  const all = live.filter((c) => c.category === cat.value);
                  if (!all.length) return null;
                  return (
                    <li key={cat.value} className="w-32 flex-shrink-0">
                      <Link href={`/wardrobe?category=${cat.value}`} className="block active:scale-[0.98] transition-transform">
                        <ItemPhoto item={all[0]} className="w-full aspect-[4/5] rounded-2xl" />
                        <span className="block mt-2 text-sm font-semibold text-gray-900 truncate">{cat.label}</span>
                        <span className="block text-sm text-gray-600">{all.length}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Shelf>

            {rested.length > 0 && (
              <Shelf title="Waiting for a turn" href="/wardrobe?sort=not_lately" link="See all">
                <ul className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 md:mx-0 md:px-0">
                  {rested.map((item) => (
                    <li key={item.id} className="w-28 flex-shrink-0">
                      <button type="button" onClick={() => setOpenId(item.id)} className="block w-full text-left active:scale-[0.98]">
                        <ItemPhoto item={item} className="w-full aspect-[4/5] rounded-2xl" />
                        <span className="block mt-2 text-sm font-medium text-gray-900 truncate">{item.name}</span>
                        <span className="block text-xs text-gray-600 truncate">{lastWornText(item)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Shelf>
            )}

            <section aria-label="How much of your wardrobe you use" className="rounded-3xl bg-tile p-5">
              <p className="font-display text-2xl font-extrabold tracking-tight text-gray-900">
                {inUse} of {live.length}
              </p>
              <p className="text-sm text-gray-700">pieces worn in the last 30 days</p>
              <div className="mt-4 h-2 rounded-full bg-white overflow-hidden" aria-hidden="true">
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.round((inUse / live.length) * 100)}%` }} />
              </div>
            </section>
          </div>
        </div>
      )}
      <ItemSheet item={openId && live.find((c) => c.id === openId)} onClose={() => setOpenId(null)} />
    </main>
  );
}

function Shelf({ title, href, link, children }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-display text-lg font-bold tracking-tight text-gray-900">{title}</h2>
        <Link href={href} className="h-11 inline-flex items-center gap-0.5 -mr-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
          {link} <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
      {children}
    </section>
  );
}

/** What they are wearing, or an idea for today. */
function Today({ clothes, wearing }) {
  const finder = useFinder();
  const [occasion, setOccasion] = useState('casual');
  const [at, setAt] = useState(0);
  const ideas = useMemo(
    () => (finder === 'open' ? suggestOutfits(clothes, occasion, seasonNow()) : []),
    // Logging something shouldn't swap the idea that is on screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finder, occasion, clothes.length]
  );
  useEffect(() => setAt(0), [occasion]);

  if (wearing.length) {
    return (
      <section aria-label="Today">
        <h2 className="mb-3 font-display text-lg font-bold tracking-tight text-gray-900">You’re wearing</h2>
        <LookCard items={wearing} />
        <Link href="/outfit?mode=build" className="mt-1 h-11 inline-flex items-center text-sm font-semibold text-gray-900 underline underline-offset-4 decoration-gray-300">
          Add or change something
        </Link>
      </section>
    );
  }

  const byId = new Map(clothes.map((c) => [c.id, c]));
  const idea = ideas.length ? ideas[at % ideas.length] : null;
  return (
    <section aria-label="Today">
      <h2 className="mb-2 font-display text-lg font-bold tracking-tight text-gray-900">Wear this today</h2>
      {finder !== 'locked' && (
        <ChipRow label="What for" className="mb-3 -mx-5 px-5 md:mx-0 md:px-0">
          {OCCASIONS.map((o) => <Chip key={o.value} on={occasion === o.value} onClick={() => setOccasion(o.value)}>{o.label}</Chip>)}
        </ChipRow>
      )}
      {finder === null ? (
        <div className="aspect-square md:aspect-[4/5] rounded-[1.75rem] bg-tile animate-pulse" />
      ) : idea ? (
        <LookCard items={outfitItems(idea).map((i) => byId.get(i.id) || i)} note={idea.reason} onShuffle={ideas.length > 1 ? () => setAt((n) => n + 1) : undefined} />
      ) : (
        <div className="aspect-square w-full rounded-[1.75rem] bg-tile p-8 flex flex-col items-center justify-center text-center">
          <p className="font-display text-xl font-bold tracking-tight text-gray-900">{finder === 'locked' ? 'Let Pro pick for you' : 'Not enough clothes yet'}</p>
          <p className="mt-1 text-gray-600">
            {finder === 'locked' ? 'Pro finds outfits from your own clothes, for any occasion.' : 'Add a top, a bottom and shoes, and we’ll put outfits together here.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {finder === 'locked' ? (
              <>
                <Link href="/outfit?mode=build" className="h-12 px-5 rounded-full inline-flex items-center text-sm font-semibold text-gray-900 bg-white">Make my own</Link>
                <button type="button" onClick={() => openPlans({ reason: 'find' })} className="h-12 px-5 rounded-full text-sm font-semibold text-white bg-brand-600">See Pro</button>
              </>
            ) : (
              <button type="button" onClick={() => openAdd()} className="h-12 px-5 rounded-full text-sm font-semibold text-white bg-brand-600">Add clothes</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Week({ today, wornOn }) {
  const monday = shiftDay(today, -((parseDay(today).getDay() + 6) % 7));
  return (
    <ul className="grid grid-cols-7 gap-1.5 md:gap-2.5">
      {Array.from({ length: 7 }, (_, i) => shiftDay(monday, i)).map((day) => {
        const items = wornOn(day);
        const main = mainPiece(items);
        const date = parseDay(day);
        const now = day === today;
        const later = day > today;
        const box = `relative w-full aspect-[3/4] rounded-xl overflow-hidden flex items-center justify-center ${main ? '' : 'bg-tile'} ${later ? 'opacity-50' : ''}`;
        const inner = main ? <ItemPhoto item={main} className="w-full h-full" /> : now ? <Plus className="w-5 h-5 text-gray-500" aria-hidden="true" /> : null;
        return (
          <li key={day} className="text-center">
            <span className={`block text-xs ${now ? 'font-bold text-gray-900' : 'text-gray-600'}`}>
              {date.toLocaleDateString(undefined, { weekday: 'narrow' })} {date.getDate()}
            </span>
            {later ? (
              <span className={`mt-1 ${box}`} />
            ) : (
              <Link
                href={now && !main ? '/outfit?mode=build' : `/history?day=${day}`}
                aria-label={`${date.toLocaleDateString(undefined, { weekday: 'long' })}: ${items.length ? `${items.length} pieces` : 'nothing logged'}`}
                className={`mt-1 ${box} ${now ? 'ring-2 ring-gray-900 ring-offset-2' : ''}`}
              >
                {inner}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The very first step for somebody new. */
function FirstClothes() {
  return (
    <section className="max-w-md">
      <div className="rounded-[1.75rem] bg-tile p-6">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-gray-900">Start with what you wore this week</h2>
        <p className="mt-2 text-gray-700">Five or six pieces are enough for the first outfit ideas. Take a photo, we take the background away and name it.</p>
        <div className="mt-6 grid gap-2">
          <button type="button" onClick={() => openAdd('camera')} className="hidden [@media(pointer:coarse)]:flex h-[3.25rem] rounded-full items-center justify-center gap-2 text-base font-semibold text-white bg-brand-600 active:scale-[0.99]">
            <Camera className="w-5 h-5" aria-hidden="true" /> Take photo
          </button>
          <button type="button" onClick={() => openAdd('gallery')} className="h-[3.25rem] rounded-full flex items-center justify-center gap-2 text-base font-semibold text-gray-900 bg-white active:scale-[0.99]">
            <Images className="w-5 h-5" aria-hidden="true" /> Choose from gallery
          </button>
        </div>
      </div>
    </section>
  );
}
