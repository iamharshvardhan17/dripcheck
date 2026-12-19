'use client';

import Link from 'next/link';
import {
  Shirt,
  ArrowRight,
  Plus,
  Calendar,
  Sparkles,
  Brain,
  Sun,
  Heart,
  BarChart3,
  Check,
  CheckCircle2,
  ShieldCheck,
  Zap,
} from 'lucide-react';

import { useState } from 'react';
import { SAMPLE_CLOTHES } from '@/lib/sampleClothes';

// One row of clothes in outfit order: top, bottom, shoes, accessory, outerwear, ethnic, repeat
const STRIP_ORDER = ['tops', 'bottoms', 'shoes', 'accessories', 'outerwear', 'ethnic'];
const WARDROBE_STRIP = (() => {
  const groups = STRIP_ORDER.map((cat) => SAMPLE_CLOTHES.filter((c) => c.category === cat));
  const out = [];
  for (let i = 0; groups.some((g) => i < g.length); i += 1) {
    groups.forEach((g) => g[i] && out.push(g[i]));
  }
  return out.map((c) => ({ ...c, thumb: c.imageUrl.replace('w=600', 'w=320') }));
})();

export default function LandingPage() {
  const [billingCycle, setBillingCycle] = useState('monthly'); // 'monthly' | 'yearly'

  const steps = [
    {
      number: '01',
      title: 'Add Your Clothes',
      description: 'Upload photos and tag your clothes by type, color, and occasion in just a few taps.',
      icon: Plus,
      badge: 'Quick Setup',
    },
    {
      number: '02',
      title: 'Pick an Occasion',
      description: 'Going to a party? A meeting? Just a chill day? Tell us what vibe or event you need.',
      icon: Calendar,
      badge: 'Smart Context',
    },
    {
      number: '03',
      title: 'Get Your Outfit',
      description: 'We match the best combo from YOUR wardrobe. No new shopping needed, just styled confidence.',
      icon: Sparkles,
      badge: 'Instant Match',
    },
  ];

  const features = [
    {
      title: 'Smart Matching',
      description: 'Intelligent color harmonies and silhouette rules that pair your tops, bottoms, and shoes flawlessly.',
      icon: Brain,
      tag: 'Color Engine',
    },
    {
      title: 'Season Aware',
      description: 'Automatically filters your closet to match summer heatwaves, winter chills, or monsoon breezes.',
      icon: Sun,
      tag: 'Weather Ready',
    },
    {
      title: 'Favorites & Collections',
      description: 'Save go-to outfit combinations and quick-bookmark your signature lookbooks for effortless mornings.',
      icon: Heart,
      tag: 'Personalized',
    },
    {
      title: 'Track Wear Count',
      description: 'Discover your most-worn items, identify hidden gems you neglect, and calculate your true cost-per-wear.',
      icon: BarChart3,
      tag: 'Closet Analytics',
    },
  ];

  const tiers = [
    {
      id: 'basic',
      name: 'Basic',
      monthlyPrice: 4.99,
      yearlyMonthlyEquivalent: 4.99,
      yearlyTotal: 59.88,
      discount: null,
      description: 'Essential smart closet organization and styling algorithm for personal wardrobes.',
      highlight: false,
      features: [
        'Up to 100 wardrobe items',
        'Smart color harmony & outfit matching',
        'Occasion & season contextual filters',
        'Favorites & custom lookbooks',
        'Cost-per-wear tracking',
      ],
      buttonText: 'Get Started with Basic',
      buttonStyle: 'bg-white text-gray-800 border border-gray-200 hover:bg-gray-50 hover:border-gray-300',
    },
    {
      id: 'pro',
      name: 'Pro',
      badge: 'Most Popular',
      monthlyPrice: 9.99,
      yearlyMonthlyEquivalent: 8.99, // 10% off
      yearlyTotal: 107.89, // 10% off ($9.99 * 12 * 0.90)
      discount: '10% OFF',
      description: 'Full stylist experience with unlimited items and advanced recommendations. AI styling is coming soon.',
      highlight: true,
      features: [
        'Unlimited wardrobe items',
        'Occasion & color matching',
        'AI photo tagging & AI stylist (coming soon)',
        'Weather-based suggestions (coming soon)',
        'Deep closet analytics & wear frequency',
        'High-resolution cloud image backups',
        'Priority feature updates & styling tips',
      ],
      buttonText: 'Start Pro Plan',
      buttonStyle: 'bg-brand-600 text-white hover:bg-brand-700 shadow-md shadow-brand-200 hover:shadow-lg',
    },
    {
      id: 'family',
      name: 'Family',
      badge: 'Share with 5 People',
      monthlyPrice: 29.99,
      yearlyMonthlyEquivalent: 26.99, // 10% off
      yearlyTotal: 323.89, // 10% off ($29.99 * 12 * 0.90)
      discount: '10% OFF',
      description: 'Shared wardrobe access for up to 5 family members or partners with shared closets.',
      highlight: false,
      features: [
        'Shared access for up to 5 family members',
        '5 individual private wardrobe profiles',
        'Shared borrowing & clothing lending tags',
        'Collaborative family outfit planning',
        'All Pro styling features for everyone',
        'Dedicated VIP styling support',
      ],
      buttonText: 'Get Family Plan',
      buttonStyle: 'bg-white text-gray-800 border border-gray-200 hover:bg-gray-50 hover:border-gray-300',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFFAF7] flex flex-col selection:bg-brand-100 selection:text-brand-900 overflow-x-hidden">
      {/* Inline Landing Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center text-brand-700 group-hover:scale-105 transition-transform">
              <Shirt className="w-5 h-5" />
            </div>
            <span className="font-bold text-xl tracking-tight text-brand-700">
              Capsul Space
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 shadow-sm hover:shadow transition-all"
            >
              <span>Get Started</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-16 pb-24 lg:pt-28 lg:pb-32 bg-gradient-to-b from-brand-50 via-white to-[#FFFAF7] overflow-hidden">
        {/* Subtle Decorative Background Shapes */}
        <div
          aria-hidden="true"
          className="absolute -top-20 left-1/2 -translate-x-1/2 w-[700px] h-[400px] bg-brand-200/40 rounded-full blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute top-48 right-10 w-72 h-72 bg-brand-200/30 rounded-full blur-2xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute top-36 left-10 w-64 h-64 bg-pink-100/40 rounded-full blur-2xl pointer-events-none"
        />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Subtle Tagline Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-100/70 border border-brand-200/60 text-brand-800 text-xs sm:text-sm font-medium mb-8">
            <Sparkles className="w-3.5 h-3.5 text-brand-600" />
            <span>Effortless Everyday Dressing</span>
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold text-gray-900 tracking-tight leading-[1.15] mb-6">
            Your Wardrobe, <br className="hidden sm:inline" />
            <span className="text-brand-600 italic font-display">
              Smartly Organized
            </span>
          </h1>

          {/* Subline */}
          <p className="max-w-2xl mx-auto text-lg sm:text-xl text-gray-600 font-normal leading-relaxed mb-10">
            Stop staring at your closet. Add your clothes, pick an occasion, and get the perfect outfit in seconds.
          </p>

          {/* Primary CTA Button */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/dashboard"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full text-base font-semibold text-white bg-brand-600 hover:bg-brand-700 shadow-lg shadow-brand-500/25 hover:shadow-xl hover:shadow-brand-500/35 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <span>Start Organizing Today</span>
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/outfit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full text-base font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 hover:border-gray-300 transition-all shadow-sm"
            >
              <span>Try Outfit Picker</span>
            </Link>
          </div>

          {/* Social proof */}
          <div className="mt-10 flex items-center justify-center gap-3">
            <div className="flex -space-x-3">
              {['women/44', 'women/68', 'women/21', 'women/55', 'men/32'].map((p) => (
                <img
                  key={p}
                  src={`https://randomuser.me/api/portraits/${p}.jpg`}
                  alt=""
                  className="w-10 h-10 rounded-full object-cover border-2 border-white"
                />
              ))}
            </div>
            <p className="text-sm text-gray-600 text-left">
              <span className="font-semibold text-gray-900">Join our growing community</span>
              <br />
              of people dressing smarter
            </p>
          </div>

          {/* Mini Trust Elements */}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-6 text-xs sm:text-sm text-gray-500">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-brand-600" />
              <span>No credit card required</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-brand-600" />
              <span>Works directly in browser</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-brand-600" />
              <span>Instant outfit combinations</span>
            </div>
          </div>
        </div>
      </section>

      {/* Wardrobe strip: clothes flowing across the page in one line */}
      <section aria-label="Example wardrobe" className="py-10 sm:py-14 bg-white border-y border-gray-100">
        <p className="text-center text-xs font-semibold uppercase tracking-widest text-gray-400 mb-6 px-4">
          One closet, endless outfits
        </p>
        <div className="relative overflow-hidden motion-reduce:overflow-x-auto">
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-32 bg-gradient-to-r from-white to-transparent z-10" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-32 bg-gradient-to-l from-white to-transparent z-10" />
          <ul className="flex w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none">
            {[...WARDROBE_STRIP, ...WARDROBE_STRIP].map((item, i) => {
              const isCopy = i >= WARDROBE_STRIP.length; // second copy makes the loop seamless
              return (
                <li key={`${item.id}-${i}`} aria-hidden={isCopy || undefined} className="w-36 sm:w-44 pr-4 flex-shrink-0">
                  <div className="aspect-[4/5] rounded-2xl overflow-hidden bg-gray-100 shadow-soft">
                    <img
                      src={item.thumb}
                      alt={isCopy ? '' : item.name}
                      loading="lazy"
                      draggable="false"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="mt-2 text-xs font-medium text-gray-700 truncate">{item.name}</p>
                  <p className="text-[11px] text-gray-400 capitalize">{item.subcategory}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-20 lg:py-28 bg-white border-y border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs uppercase tracking-widest font-bold text-brand-600 mb-2">
              Simple 3-Step Process
            </h2>
            <p className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
              How Capsul Space Works
            </p>
            <p className="mt-4 text-gray-600 text-base sm:text-lg">
              Say goodbye to morning decision fatigue in three easy steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            {steps.map((step) => {
              const IconComponent = step.icon;
              return (
                <div
                  key={step.number}
                  className="relative group bg-[#FFFAF7] rounded-2xl p-8 border border-gray-100 hover:border-brand-200 hover:shadow-md transition-all duration-200 flex flex-col"
                >
                  <div className="flex items-center justify-between mb-6">
                    <div className="w-12 h-12 rounded-xl bg-brand-100/70 text-brand-700 flex items-center justify-center group-hover:scale-110 group-hover:bg-brand-600 group-hover:text-white transition-all">
                      <IconComponent className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white text-gray-500 border border-gray-100">
                      Step {step.number}
                    </span>
                  </div>

                  <h3 className="text-xl font-bold text-gray-900 mb-3">
                    {step.title}
                  </h3>

                  <p className="text-gray-600 text-sm leading-relaxed flex-grow">
                    {step.description}
                  </p>

                  <div className="mt-6 pt-4 border-t border-gray-100 text-xs font-semibold text-brand-600">
                    {step.badge}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features Grid Section */}
      <section className="py-20 lg:py-28 bg-[#FFFAF7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs uppercase tracking-widest font-bold text-brand-600 mb-2">
              Features
            </h2>
            <p className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
              Everything You Need to Dress Smarter
            </p>
            <p className="mt-4 text-gray-600 text-base sm:text-lg">
              Engineered with modern styling logic to maximize the versatility of your current wardrobe.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => {
              const IconComponent = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="bg-white p-7 rounded-2xl border border-gray-100 hover:border-brand-200 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-6">
                      <IconComponent className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-gray-900 mb-2">
                      {feature.title}
                    </h3>
                    <p className="text-gray-600 text-sm leading-relaxed mb-6">
                      {feature.description}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-brand-700 bg-brand-50 w-fit px-2.5 py-1 rounded-md">
                    {feature.tag}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Community / Testimonials */}
      <section className="py-20 lg:py-28 bg-brand-50/60 border-t border-brand-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl font-display font-bold text-gray-900">
              Loved by people who love getting dressed
            </h2>
            <p className="mt-3 text-gray-600">Real closets, real mornings, a lot less stress.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { img: 'women/44', name: 'Priya S.', role: 'Marketing manager', quote: 'I stopped re-wearing the same three outfits. It finds combinations I never would have tried.' },
              { img: 'women/68', name: 'Ananya R.', role: 'College student', quote: 'Packing for a trip took 10 minutes. I just picked the occasion and it did the rest.' },
              { img: 'men/32', name: 'Rahul M.', role: 'Software engineer', quote: 'Finally know what is actually in my wardrobe. Interview day was zero stress.' },
              { img: 'women/21', name: 'Meera K.', role: 'Designer', quote: 'The wear count showed me what I never touch. I donated half my closet.' },
              { img: 'women/55', name: 'Sneha P.', role: 'New mom', quote: 'Five minutes in the morning is all I have. This gives me those minutes back.' },
              { img: 'women/12', name: 'Kavya T.', role: 'Content creator', quote: 'Wedding season sorted. Ethnic and western pieces all in one place.' },
            ].map((t) => (
              <figure key={t.name} className="bg-white rounded-2xl p-6 border border-brand-100 shadow-soft">
                <blockquote className="text-gray-700 leading-relaxed">“{t.quote}”</blockquote>
                <figcaption className="mt-5 flex items-center gap-3">
                  <img
                    src={`https://randomuser.me/api/portraits/${t.img}.jpg`}
                    alt={t.name}
                    loading="lazy"
                    className="w-11 h-11 rounded-full object-cover ring-2 ring-brand-100"
                  />
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{t.name}</p>
                    <p className="text-xs text-gray-500">{t.role}</p>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 lg:py-28 bg-white border-t border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-xs uppercase tracking-widest font-bold text-brand-600 mb-2">
              Pricing Plans
            </h2>
            <p className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
              Simple, Transparent Pricing
            </p>
            <p className="mt-4 text-gray-600 text-base sm:text-lg">
              Choose the plan that fits your closet size. Save 10% on Pro and Family with yearly billing.
            </p>

            {/* Monthly / Yearly Billing Toggle */}
            <div className="mt-8 inline-flex items-center gap-3 p-1.5 rounded-full bg-gray-100 border border-gray-200 shadow-inner">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                  billingCycle === 'monthly'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`flex items-center gap-1.5 px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                  billingCycle === 'yearly'
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <span>Yearly Billing</span>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  billingCycle === 'yearly'
                    ? 'bg-brand-800 text-white'
                    : 'bg-emerald-100 text-emerald-700'
                }`}>
                  10% OFF
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch max-w-6xl mx-auto">
            {tiers.map((tier) => {
              const isYearly = billingCycle === 'yearly';
              const price = isYearly ? tier.yearlyMonthlyEquivalent : tier.monthlyPrice;
              const hasDiscount = isYearly && tier.discount;

              return (
                <div
                  key={tier.id}
                  className={`relative rounded-3xl p-8 flex flex-col justify-between transition-all duration-200 ${
                    tier.highlight
                      ? 'bg-brand-50/70 border-2 border-brand-500 shadow-xl lg:-translate-y-2'
                      : 'bg-white border border-gray-200 hover:border-gray-300 shadow-sm'
                  }`}
                >
                  {/* Badge */}
                  {tier.badge && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-brand-600 text-white text-xs font-bold uppercase tracking-wider px-3.5 py-1 rounded-full shadow-sm flex items-center gap-1 whitespace-nowrap">
                      <span>{tier.badge}</span>
                    </div>
                  )}

                  <div>
                    <div className="mb-6">
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="text-xl font-bold text-gray-900">
                          {tier.name}
                        </h3>
                        {hasDiscount && (
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full">
                            {tier.discount}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-500 min-h-[40px]">
                        {tier.description}
                      </p>
                    </div>

                    <div className="mb-6">
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-extrabold text-gray-900">
                          ${price.toFixed(2)}
                        </span>
                        <span className="text-sm text-gray-500">
                          /month
                        </span>
                      </div>
                      {isYearly && tier.id !== 'basic' ? (
                        <p className="text-xs text-brand-600 font-semibold mt-1">
                          Billed annually at ${tier.yearlyTotal.toFixed(2)}/yr (Save 10%)
                        </p>
                      ) : isYearly ? (
                        <p className="text-xs text-gray-400 mt-1">
                          Billed monthly at $4.99/mo
                        </p>
                      ) : (
                        <p className="text-xs text-gray-400 mt-1">
                          Billed monthly
                        </p>
                      )}
                    </div>

                    <ul className="space-y-3.5 mb-8">
                      {tier.features.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-3 text-sm text-gray-600">
                          <Check className="w-4 h-4 text-brand-600 mt-0.5 flex-shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/dashboard"
                    className={`w-full py-3.5 px-4 rounded-xl font-semibold text-sm text-center transition-all ${tier.buttonStyle}`}
                  >
                    {tier.buttonText}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer Section */}
      <footer className="mt-auto bg-gray-900 text-gray-400 py-12 border-t border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 pb-8 border-b border-gray-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center text-white">
                <Shirt className="w-5 h-5" />
              </div>
              <span className="font-bold text-xl text-white tracking-tight">
                Capsul Space
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-8 text-sm">
              <Link href="/dashboard" className="hover:text-white transition-colors">
                Dashboard
              </Link>
              <Link href="/wardrobe" className="hover:text-white transition-colors">
                My Wardrobe
              </Link>
              <Link href="/outfit" className="hover:text-white transition-colors">
                Outfit Picker
              </Link>
              <a href="#pricing" className="hover:text-white transition-colors">
                Pricing
              </a>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 gap-4">
            <p>&copy; {new Date().getFullYear()} Capsul Space Inc. All rights reserved.</p>
            <div className="flex items-center gap-6">
              <span>Privacy Policy</span>
              <span>Terms of Service</span>
              <span>Support</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
