'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { getClothes, fetchClothesFromCloud } from '@/lib/store';
import { logWear, syncWearLog, withLastWorn, isDayKey, dayKey, useWearLog } from '@/lib/wearLog';
import { suggestOutfits } from '@/lib/wardrobeEngine';
import { OCCASIONS, SEASONS } from '@/lib/constants';
import { aiSuggestOutfits, aiEnabled } from '@/lib/aiClient';
import { getCurrentUser, openAuthModal } from '@/lib/auth';
import { billingOpen, useMyPlan } from '@/lib/billing';
import { hasFinder, money, openPlans, planById, plansFirst } from '@/lib/plans';
import OutfitBuilder from '@/components/OutfitBuilder';
import { OutfitRows, outfitItems } from '@/components/OutfitFigure';
import TryOnModal from '@/components/TryOn';
import {
  Sparkles,
  Check,
  Plus,
  ArrowRight,
  Layers,
  CheckCircle2,
  AlertCircle,
  Coffee,
  Briefcase,
  PartyPopper,
  Heart,
  Dumbbell,
  Gem,
  Target,
  PersonStanding,
} from 'lucide-react';

const OCCASION_ICONS = {
  casual: Coffee,
  formal: Briefcase,
  party: PartyPopper,
  date: Heart,
  gym: Dumbbell,
  wedding: Gem,
  interview: Target,
};

export default function OutfitPage() {
  const [clothes, setClothes] = useState([]);
  const [selectedOccasion, setSelectedOccasion] = useState('');
  const [selectedSeason, setSelectedSeason] = useState('all');
  const [isGenerating, setIsGenerating] = useState(false);
  const [outfits, setOutfits] = useState([]);
  const [tryItems, setTryItems] = useState(null);
  const closeTry = useCallback(() => setTryItems(null), []);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [wornOutfits, setWornOutfits] = useState({});
  const [aiOn, setAiOn] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [note, setNote] = useState('');
  const [source, setSource] = useState('rules'); // 'ai' | 'rules'
  const [tip, setTip] = useState('');
  const [mode, setMode] = useState('ideas'); // 'ideas' | 'build'
  const [buildStartId, setBuildStartId] = useState(null);
  const [wearDate, setWearDate] = useState(null); // a past day to log for, from the history page

  // /outfit?build=<itemId> or /outfit?mode=build opens the make-your-own builder;
  // &date=YYYY-MM-DD logs the outfit for that day instead of today
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const startId = params.get('build');
    if (startId || params.get('mode') === 'build') {
      setMode('build');
      if (startId) setBuildStartId(startId);
      const date = params.get('date');
      if (isDayKey(date) && date < dayKey()) setWearDate(date);
    }
  }, []);

  const switchMode = (next) => {
    setMode(next);
    setWearDate(null);
    const url = next === 'build' ? '/outfit?mode=build' : '/outfit';
    window.history.replaceState(null, '', url);
  };

  const handleWearItems = (ids) => {
    const { clothes: updated } = logWear(ids, wearDate || dayKey());
    setClothes(updated);
  };

  useEffect(() => {
    aiEnabled().then(setAiOn);
    const syncUser = () => setSignedIn(Boolean(getCurrentUser()?.id));
    syncUser();
    window.addEventListener('capsul_auth_changed', syncUser);
    return () => window.removeEventListener('capsul_auth_changed', syncUser);
  }, []);

  const canFind = hasFinder(useMyPlan());
  const aiActive = aiOn && signedIn && canFind;
  const wearDays = useWearLog();
  const clothesWithWear = useMemo(() => withLastWorn(clothes, wearDays), [clothes, wearDays]);

  // Determine default season based on month
  useEffect(() => {
    const loadedClothes = getClothes();
    setClothes(loadedClothes);
    fetchClothesFromCloud().then((synced) => {
      setClothes(synced);
      syncWearLog();
    });

    const month = new Date().getMonth(); // 0 = Jan, 11 = Dec
    if (month >= 3 && month <= 5) {
      setSelectedSeason('summer'); // Apr - Jun
    } else if (month >= 6 && month <= 8) {
      setSelectedSeason('monsoon'); // Jul - Sep
    } else {
      setSelectedSeason('winter'); // Oct - Feb
    }
  }, []);

  // seasonArg lets "Try All Seasons" run before the season state has updated
  const handleGenerate = async (seasonArg) => {
    if (!selectedOccasion) return;
    const season = typeof seasonArg === 'string' ? seasonArg : selectedSeason;

    setIsGenerating(true);
    setHasGenerated(true);
    setTip('');

    setClothes(getClothes());
    // Tell both stylists what was worn lately, so they don't repeat yesterday's look
    const currentClothes = withLastWorn(getClothes());

    let result = null;
    if (aiActive && currentClothes.length > 0) {
      const res = await aiSuggestOutfits(currentClothes, { occasion: selectedOccasion, season, note });
      if (res.ok) result = { outfits: res.outfits, source: 'ai', tip: res.tip };
    }
    if (!result) {
      // Quick rule-based matcher: visitors, AI switched off, or AI failed
      await new Promise((resolve) => setTimeout(resolve, 400));
      result = { outfits: suggestOutfits(currentClothes, selectedOccasion, season), source: 'rules', tip: '' };
    }

    setOutfits(result.outfits);
    setSource(result.source);
    setTip(result.tip);
    setIsGenerating(false);

    // Smooth scroll to results
    setTimeout(() => {
      document.getElementById('results-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  // Visitors try it on the sample closet; with your own clothes it belongs to Pro.
  // Until paying opens nobody could unlock it, so people see the plans once and carry on.
  const handleFind = async () => {
    if (!signedIn || canFind) handleGenerate();
    else if (await billingOpen()) openPlans({ reason: 'find' });
    else plansFirst('find', () => handleGenerate());
  };

  const handleWearOutfit = (outfitId, outfit) => {
    const { clothes: updated } = logWear(outfitItems(outfit).map((item) => item.id));
    setClothes(updated);

    // Mark outfit as worn
    setWornOutfits((prev) => ({
      ...prev,
      [outfitId]: true,
    }));
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        {/* 1. Header */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-100 mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiOn ? 'AI Stylist' : 'Smart Stylist'}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-gray-900">
            What should I wear?
          </h1>
          <p className="mt-2 text-sm sm:text-base text-gray-500">
            {mode === 'build'
              ? 'Put a look together yourself: pick a top, bottom, shoes, bag and more.'
              : 'Pick an occasion and we\'ll find the perfect outfit from your wardrobe.'}
          </p>

          {/* Get ideas vs make my own */}
          <div role="tablist" aria-label="How to make an outfit" className="mt-6 inline-flex p-1 rounded-full bg-gray-100 border border-gray-200">
            {[
              { value: 'ideas', label: 'Get ideas' },
              { value: 'build', label: 'Make my own' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={mode === option.value}
                onClick={() => switchMode(option.value)}
                className={`px-5 py-2 rounded-full text-sm font-semibold transition-all ${
                  mode === option.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {mode === 'build' && (
          <OutfitBuilder
            clothes={clothesWithWear}
            initialItemId={buildStartId}
            onWear={handleWearItems}
            wearDate={wearDate}
          />
        )}

        {mode === 'ideas' && (
        <>
        {/* 2 & 3. Selectors Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-gray-100 mb-10">
          {/* Occasion Selector */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-3.5">
              <label className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                1. Select Occasion <span className="text-brand-600">*</span>
              </label>
              {selectedOccasion && (
                <span className="text-xs font-medium text-brand-600">
                  Selected:{' '}
                  {OCCASIONS.find((o) => o.value === selectedOccasion)?.label}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
              {OCCASIONS.map((occ) => {
                const isSelected = selectedOccasion === occ.value;
                return (
                  <button
                    key={occ.value}
                    type="button"
                    onClick={() => setSelectedOccasion(occ.value)}
                    className={`flex flex-col items-center justify-center p-3.5 rounded-2xl border text-center transition-all ${
                      isSelected
                        ? 'border-brand-600 bg-brand-50/70 text-brand-800 shadow-sm ring-2 ring-brand-500/20'
                        : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    {(() => {
                      const Icon = OCCASION_ICONS[occ.value] || Sparkles;
                      return <Icon className="w-6 h-6 mb-1.5" strokeWidth={1.8} />;
                    })()}
                    <span className="text-xs font-semibold leading-snug">
                      {occ.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Season Selector */}
          <div className="mb-8">
            <label className="block text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">
              2. Select Season
            </label>
            <div className="flex flex-wrap gap-2.5">
              {SEASONS.map((season) => {
                const isSelected = selectedSeason === season.value;
                return (
                  <button
                    key={season.value}
                    type="button"
                    onClick={() => setSelectedSeason(season.value)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all border ${
                      isSelected
                        ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                    }`}
                  >
                    <span>{season.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional details for the AI stylist */}
          {aiActive && (
            <div className="mb-8">
              <label
                htmlFor="stylist-note"
                className="block text-sm font-bold text-gray-900 uppercase tracking-wider mb-3"
              >
                3. Anything else?{' '}
                <span className="normal-case tracking-normal font-normal text-gray-400">Optional</span>
              </label>
              <input
                id="stylist-note"
                type="text"
                value={note}
                maxLength={200}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Rooftop party, cold evening, want to look relaxed"
                className="w-full h-12 px-4 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          )}

          {/* Generate Button */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-gray-100">
            <p className="text-xs text-gray-400 text-center sm:text-left">
              {clothes.length === 0 ? (
                <span className="text-amber-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Your wardrobe is empty. Add clothes in the Wardrobe tab first!
                </span>
              ) : (
                `Matching against ${clothes.length} items in your closet`
              )}
            </p>

            <button
              type="button"
              onClick={handleFind}
              disabled={!selectedOccasion || isGenerating}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full text-sm font-bold text-white transition-all shadow-sm ${
                !selectedOccasion || isGenerating
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-brand-600 hover:bg-brand-700 hover:shadow-md active:scale-95'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{isGenerating ? 'Styling Your Look...' : 'Find My Outfit'}</span>
            </button>
          </div>
        </div>

        {/* 6. Loading state (Fun Shimmer Animation) */}
        {isGenerating && (
          <div className="py-16 text-center space-y-4">
            <div className="inline-flex p-4 rounded-3xl bg-brand-50 text-brand-600 animate-bounce">
              <Sparkles className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 animate-pulse">
              {aiActive ? 'Your AI stylist is putting looks together...' : 'Curating your best look...'}
            </h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              {aiActive
                ? 'Checking the occasion, the weather and what goes with what. This can take a few seconds.'
                : 'Analyzing color harmony, seasonality, and occasion rules from your wardrobe.'}
            </p>

            {/* Shimmer skeleton cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8 max-w-4xl mx-auto">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm animate-pulse space-y-4"
                >
                  <div className="flex justify-between items-center">
                    <div className="h-4 bg-gray-200 rounded-full w-24" />
                    <div className="h-6 bg-brand-100 rounded-full w-20" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="h-32 bg-gray-100 rounded-xl" />
                    <div className="h-32 bg-gray-100 rounded-xl" />
                    <div className="h-32 bg-gray-100 rounded-xl" />
                  </div>
                  <div className="h-10 bg-gray-100 rounded-xl" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. Results Section */}
        {!isGenerating && hasGenerated && (
          <section id="results-section" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                  Suggested Outfits
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Tailored for{' '}
                  <span className="font-semibold text-gray-700 capitalize">
                    {selectedOccasion}
                  </span>{' '}
                  •{' '}
                  <span className="font-semibold text-gray-700 capitalize">
                    {selectedSeason}
                  </span>
                </p>
              </div>

              {outfits.length > 0 && (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-100">
                  {source === 'ai' ? 'Picked by AI' : `${outfits.length} options found`}
                </span>
              )}
            </div>

            {tip && (
              <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-white border border-gray-100 shadow-sm">
                <Sparkles className="w-4 h-4 mt-0.5 flex-shrink-0 text-brand-600" />
                <p className="text-sm text-gray-700">{tip}</p>
              </div>
            )}

            {aiOn && !signedIn && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-brand-50 border border-brand-100">
                <p className="text-sm text-gray-700">
                  These are quick matches from the sample closet. Sign up and the AI stylist will pick from your own clothes.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup')}
                  className="flex-shrink-0 px-4 py-2 rounded-full text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700"
                >
                  Sign up free
                </button>
              </div>
            )}

            {source === 'rules' && !aiActive && outfits.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-brand-50 border border-brand-100">
                <p className="text-sm text-gray-700">
                  These are quick matches made without AI.{' '}
                  {aiOn ? 'The AI stylist is part of Pro' : 'An AI stylist is coming soon to Pro'}, {money(planById('pro').monthly)} a month.
                </p>
                <button
                  type="button"
                  onClick={() => openPlans()}
                  className="flex-shrink-0 px-4 py-2.5 rounded-full text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700"
                >
                  See plans
                </button>
              </div>
            )}

            {/* Empty State */}
            {outfits.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 border border-gray-100 shadow-sm text-center max-w-xl mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4">
                  <Layers className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-1">
                  No matching outfits found
                </h3>
                <p className="text-xs sm:text-sm text-gray-500 mb-6">
                  Try a different occasion, select &apos;All Seasons&apos;, or add more tops and bottoms to your wardrobe!
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSeason('all');
                      handleGenerate('all');
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 transition-colors"
                  >
                    Try All Seasons
                  </button>
                  <Link
                    href="/wardrobe"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add More Clothes</span>
                  </Link>
                </div>
              </div>
            ) : (
              /* Outfits Grid */
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {outfits.map((outfit, index) => {
                  const isWorn = wornOutfits[outfit.id];

                  return (
                    <div
                      key={outfit.id}
                      className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                    >
                      <div>
                        {/* Top Meta: Option Index & Score Badge */}
                        <div className="flex items-center justify-between mb-4">
                          <span className="text-xs font-bold text-gray-400 tracking-wider uppercase">
                            Look #{index + 1}
                          </span>
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-brand-50 text-brand-700 border border-brand-100">
                            <Sparkles className="w-3 h-3 text-brand-500" />
                            {outfit.score}% match
                          </span>
                        </div>

                        {/* The look, head to toe */}
                        <div className="mb-4">
                          <OutfitRows items={outfitItems(outfit)} />
                        </div>

                        {/* Reason / Stylist Note */}
                        <div className="bg-gray-50/80 rounded-xl p-3 border border-gray-100 mb-5">
                          <p className="text-xs text-gray-600 leading-relaxed">
                            <span className="font-semibold text-gray-800">Stylist note:</span> {outfit.reason}
                          </p>
                        </div>
                      </div>

                      {/* See it on a mannequin */}
                      <button
                        type="button"
                        onClick={() => setTryItems(outfitItems(outfit))}
                        className="w-full mb-2 py-3 rounded-xl text-xs font-bold text-gray-800 border border-gray-200 hover:bg-gray-50 transition-all flex items-center justify-center gap-2"
                      >
                        <PersonStanding className="w-4 h-4" />
                        <span>Try it on</span>
                      </button>

                      {/* Wear This Action */}
                      <button
                        type="button"
                        onClick={() => handleWearOutfit(outfit.id, outfit)}
                        disabled={isWorn}
                        className={`w-full py-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                          isWorn
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                            : 'bg-brand-600 hover:bg-brand-700 text-white shadow-xs active:scale-[0.99]'
                        }`}
                      >
                        {isWorn ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Worn Today! (Logged)</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4" />
                            <span>Wear This Outfit</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
        </>
        )}
      </main>
      <TryOnModal items={tryItems} onClose={closeTry} />
    </div>
  );
}
