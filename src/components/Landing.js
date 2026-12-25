'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import ClothesStrip from '@/components/ClothesStrip';
import HomeDemo from '@/components/HomeDemo';
import ItemPhoto from '@/components/ItemPhoto';
import { PeoplePicker, PlanFeatures } from '@/components/PlanParts';
import { BUSINESS, LEGAL_LINKS } from '@/lib/business';
import { CLOTHES_LIMIT, PLANS, billingNote, money, monthlyPrice, openPlans } from '@/lib/plans';
import { SAMPLE_CLOTHES } from '@/lib/sampleClothes';

const sample = (n) => SAMPLE_CLOTHES[n - 1];

// One row of clothes in the order they are worn: top, bottom, shoes, bag, jacket, traditional, repeat
const STRIP = (() => {
  const groups = ['tops', 'bottoms', 'shoes', 'accessories', 'outerwear', 'ethnic'].map((cat) => SAMPLE_CLOTHES.filter((c) => c.category === cat));
  return groups[0].flatMap((_, i) => groups.map((g) => g[i]).filter(Boolean));
})();

// Two weeks of a made-up calendar
const WEEKS = [2, null, 4, 16, null, 18, 1, null, 3, 20, null, 17, 2, 19];

const Wordmark = () => <span className="font-display text-xl font-extrabold tracking-tight text-gray-900">Capsul Space</span>;

export default function LandingPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-white overflow-x-hidden">
      <header className="sticky top-0 z-40 bg-white">
        <div className="max-w-6xl mx-auto h-16 md:h-20 px-5 md:px-8 flex items-center justify-between">
          <Link href="/"><Wordmark /></Link>
          <nav aria-label="Pages" className="flex items-center gap-1 md:gap-2">
            <a href="#pricing" className="hidden sm:inline-flex h-11 px-4 items-center text-sm font-semibold text-gray-700 hover:text-gray-900">Pricing</a>
            <Link href="/login" className="h-11 px-4 inline-flex items-center text-sm font-semibold text-gray-700 hover:text-gray-900">Sign in</Link>
            <Link href="/dashboard" className="h-11 px-5 rounded-full inline-flex items-center text-sm font-semibold text-white bg-gray-900">Start free</Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="max-w-6xl mx-auto px-5 md:px-8 pt-8 pb-16 md:pt-14 md:pb-24 lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:items-center">
          <div className="max-w-xl">
            <h1 className="font-display text-[2.6rem] leading-[1.06] md:text-6xl lg:text-[4rem] font-extrabold tracking-tight text-gray-900">
              Know what to wear, from the clothes you own
            </h1>
            <p className="mt-5 text-lg md:text-xl text-gray-700">
              Take a photo of each piece. Capsul Space clears the background, keeps your whole wardrobe in one place, and helps you put outfits together.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link href="/dashboard" className="h-14 px-8 rounded-full inline-flex items-center justify-center text-base font-semibold text-white bg-brand-600 hover:bg-brand-700 active:scale-[0.99]">Start free</Link>
              <Link href="/wardrobe" className="h-14 px-8 rounded-full inline-flex items-center justify-center text-base font-semibold text-gray-900 bg-gray-100 hover:bg-gray-200 active:scale-[0.99]">Look around first</Link>
            </div>
            <p className="mt-4 text-sm text-gray-600">Free for {CLOTHES_LIMIT.free} clothes. No card needed.</p>
          </div>
          <div className="mt-12 lg:mt-0">
            <HomeDemo />
          </div>
        </section>

        <section aria-label="Sample clothes" className="pb-16 md:pb-24">
          <ClothesStrip items={STRIP} />
        </section>

        <Feature title="Every piece, clean and named" text="Pick several photos at once. The background goes away on your own device, and each piece gets its colour and a name by itself. You only tap Save.">
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            <figure>
              <img src="/home/photo.webp" alt="A blue T-shirt on a hanger, photographed at home" loading="lazy" className="w-full aspect-[4/5] object-cover rounded-3xl" />
              <figcaption className="mt-3 text-sm text-gray-600">Your photo</figcaption>
            </figure>
            <figure>
              <ItemPhoto item={sample(4)} alt="The same T-shirt without the background" className="w-full aspect-[4/5] rounded-3xl" />
              <figcaption className="mt-3 text-sm font-semibold text-gray-900">Sky blue T-shirt</figcaption>
            </figure>
          </div>
        </Feature>

        <Feature flip title="See it on before you put it on" text="Dress a mannequin in your real clothes, jacket and bag included, and change what doesn’t work. Nothing is uploaded for this.">
          <div className="rounded-3xl bg-tile flex justify-center py-6">
            <img src="/home/tryon.webp" alt="A mannequin wearing a cream crochet top, dark blue jeans and printed heels, with a red bag" loading="lazy" className="h-[26rem] md:h-[30rem] w-auto" />
          </div>
        </Feature>

        <Feature title="Remember what you wore" text="Tap once on what you’re wearing. The calendar keeps track, so you don’t repeat an outfit by accident, and forgotten pieces get a turn.">
          <div className="rounded-3xl border border-gray-200 p-4 md:p-6" role="img" aria-label="A calendar with the outfit of each day">
            <div className="grid grid-cols-7 gap-1.5 md:gap-2.5 text-center text-xs text-gray-600">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
              {WEEKS.map((n, i) => (n ? <ItemPhoto key={i} item={sample(n)} className="aspect-[3/4] rounded-xl" /> : <span key={i} className="aspect-[3/4] rounded-xl bg-tile" />))}
            </div>
          </div>
        </Feature>

        <Pricing />

        <section className="px-5 md:px-8 pb-16 md:pb-24">
          <div className="max-w-6xl mx-auto rounded-[2rem] bg-brand-600 px-6 py-14 md:py-20 text-center">
            <h2 className="font-display text-3xl md:text-5xl font-extrabold tracking-tight text-white">Start with what you wore this week</h2>
            <p className="mt-3 text-lg text-white/90">Six photos are enough for your first outfits.</p>
            <Link href="/dashboard" className="mt-8 h-14 px-9 rounded-full inline-flex items-center text-base font-semibold text-gray-900 bg-white active:scale-[0.99]">Start free</Link>
          </div>
        </section>
      </main>

      <footer className="mt-auto border-t border-gray-100">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <Wordmark />
            <p suppressHydrationWarning className="mt-1 text-sm text-gray-600">&copy; {new Date().getFullYear()} {BUSINESS.name}</p>
          </div>
          <nav aria-label="Policies" className="flex flex-wrap gap-x-6 text-sm text-gray-700">
            {LEGAL_LINKS.map(({ name, href }) => (
              <Link key={href} href={href} className="py-3 hover:text-gray-900">{name}</Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Feature({ title, text, flip, children }) {
  return (
    <section className="max-w-6xl mx-auto px-5 md:px-8 pb-20 md:pb-28 md:grid md:grid-cols-2 md:gap-16 md:items-center">
      <div className={`max-w-md ${flip ? 'md:order-2 md:justify-self-end' : ''}`}>
        <h2 className="font-display text-3xl md:text-[2.75rem] md:leading-[1.1] font-extrabold tracking-tight text-gray-900">{title}</h2>
        <p className="mt-4 text-lg text-gray-700">{text}</p>
      </div>
      <div className="mt-8 md:mt-0">{children}</div>
    </section>
  );
}

const FREE = [`${CLOTHES_LIMIT.free} clothes`, 'Clean backgrounds and names', 'Mix and match your own outfits', 'Try outfits on a mannequin', 'See what you wore each day'];

function Pricing() {
  const router = useRouter();
  const [cycle, setCycle] = useState('monthly');
  const [people, setPeople] = useState(5);
  const card = 'rounded-3xl p-6 flex flex-col';
  const price = 'mt-4 font-display text-4xl font-extrabold tracking-tight text-gray-900';

  return (
    <section id="pricing" className="max-w-6xl mx-auto px-5 md:px-8 pb-20 md:pb-28 scroll-mt-24">
      <div className="md:flex md:items-end md:justify-between">
        <div>
          <h2 className="font-display text-3xl md:text-5xl font-extrabold tracking-tight text-gray-900">Pricing</h2>
          <p className="mt-3 text-lg text-gray-700">Start free. Pay when your wardrobe outgrows it.</p>
        </div>
        <div role="group" aria-label="Billing" className="mt-6 md:mt-0 inline-flex p-1 rounded-full bg-gray-100">
          {[['monthly', 'Monthly'], ['yearly', 'Yearly, save 10%']].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={cycle === value} onClick={() => setCycle(value)} className={`h-11 px-5 rounded-full text-sm font-semibold ${cycle === value ? 'bg-white text-gray-900 shadow-soft' : 'text-gray-600'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={`${card} bg-tile`}>
          <h3 className="font-display text-xl font-bold tracking-tight text-gray-900">Free</h3>
          <p className={price}>$0</p>
          <p className="mt-1 text-sm text-gray-600">No card needed</p>
          <ul className="mt-6 mb-8 space-y-3">
            {FREE.map((f) => (
              <li key={f} className="flex items-start gap-3 text-sm text-gray-700">
                <Check className="w-4 h-4 text-brand-600 mt-0.5 flex-shrink-0" aria-hidden="true" /> {f}
              </li>
            ))}
          </ul>
          <Link href="/dashboard" className="mt-auto h-12 rounded-full inline-flex items-center justify-center text-sm font-semibold text-gray-900 bg-white">Start free</Link>
        </div>
        {PLANS.map((tier) => (
          <div key={tier.id} className={`${card} ${tier.highlight ? 'ring-2 ring-gray-900' : 'border border-gray-200'}`}>
            <h3 className="font-display text-xl font-bold tracking-tight text-gray-900">{tier.name}</h3>
            <p className={price}>
              {money(monthlyPrice(tier, cycle))}
              <span className="ml-1 text-base font-medium tracking-normal text-gray-600">a month</span>
            </p>
            <p className="mt-1 text-sm text-gray-600">{billingNote(tier, cycle)}</p>
            {tier.id === 'family' && <div className="mt-4"><PeoplePicker plan={tier} cycle={cycle} people={people} onChange={setPeople} /></div>}
            <PlanFeatures plan={tier} className="mt-6 mb-8 space-y-3" />
            <button
              type="button"
              onClick={() => openPlans({ reason: 'chosen', plan: tier.id, cycle, people, onContinue: () => router.push('/dashboard') })}
              className={`mt-auto h-12 rounded-full text-sm font-semibold ${tier.highlight ? 'text-white bg-brand-600 hover:bg-brand-700' : 'text-gray-900 bg-gray-100 hover:bg-gray-200'}`}
            >
              {tier.notYet ? 'Coming soon' : `Choose ${tier.name}`}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
