'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { PLANS, billingNote, money, monthlyPrice, planById } from '@/lib/plans';
import { PeoplePicker, PlanFeatures } from './PlanParts';

const INTRO = {
  add: { title: 'Choose a plan for your clothes', text: 'Basic keeps your clothes and lets you make outfits yourself. Pro also finds outfits for you.' },
  find: { title: 'Find My Outfit is part of Pro', text: 'With Basic you make outfits yourself. With Pro, the app finds them from your own clothes.' },
  browse: { title: 'Choose your plan', text: 'Pick what fits you. You can see everything each plan includes below.' },
};

/** Popup with the three plans. Opened from anywhere with openPlans() or plansFirst(). */
export default function PlansModal() {
  const [request, setRequest] = useState(null);
  const [planId, setPlanId] = useState('pro');
  const [cycle, setCycle] = useState('monthly');
  const [people, setPeople] = useState(5);
  const [chosen, setChosen] = useState(false);
  const closeRef = useRef(null);
  const open = Boolean(request);

  useEffect(() => {
    const onOpen = ({ detail }) => {
      setPlanId(detail.plan);
      setCycle(detail.cycle);
      setPeople(detail.people);
      setChosen(detail.reason === 'chosen');
      setRequest(detail);
    };
    window.addEventListener('capsul_open_plans', onOpen);
    return () => window.removeEventListener('capsul_open_plans', onOpen);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && setRequest(null);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      opener?.focus?.({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (open) closeRef.current?.focus({ preventScroll: true });
  }, [open, chosen]);

  if (!open) return null;

  const plan = planById(planId);
  const intro = INTRO[request.reason] || INTRO.browse;
  const price = `${money(monthlyPrice(plan, cycle))}/month`;
  const close = () => setRequest(null);
  const carryOn = () => {
    const { onContinue } = request;
    close();
    onContinue?.();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-gray-900/50 animate-fade-in" onClick={close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="plans-title"
        className="relative w-full sm:max-w-md max-h-[94vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-xl p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-fade-in"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="plans-title" className="pt-1 text-lg font-bold text-gray-900">
            {chosen ? `You picked ${plan.name}` : intro.title}
          </h2>
          <button ref={closeRef} type="button" onClick={close} aria-label="Close" className="p-2 -mr-2 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {chosen ? (
          <div>
            <div className="mt-3 rounded-2xl bg-brand-50 border border-brand-100 p-4">
              <p className="text-base font-bold text-gray-900">
                {price}
                {plan.id === 'family' && <span className="font-semibold text-gray-600"> for {people} people</span>}
              </p>
              <p className="text-xs text-gray-500 mb-3">{billingNote(plan, cycle)}</p>
              <PlanFeatures plan={plan} className="space-y-2" />
            </div>
            <p className="mt-4 flex items-start gap-2 text-sm text-gray-700">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600" aria-hidden="true" />
              Paying isn&rsquo;t open yet, so you haven&rsquo;t been charged. Until it opens, you can use the app for free.
            </p>
            <button type="button" onClick={carryOn} className="mt-4 w-full h-12 rounded-full bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700">
              Continue for free
            </button>
            <button type="button" onClick={() => { setRequest({ ...request, reason: 'browse' }); setChosen(false); }} className="mt-2 w-full h-11 rounded-full text-sm font-semibold text-gray-600 hover:bg-gray-50">
              See other plans
            </button>
          </div>
        ) : (
          <div>
            <p className="mt-1 text-sm text-gray-600">{intro.text}</p>

            <div role="radiogroup" aria-label="Billing" className="mt-4 inline-flex p-1 rounded-full bg-gray-100">
              {[
                { v: 'monthly', label: 'Monthly' },
                { v: 'yearly', label: 'Yearly, save 10%' },
              ].map(({ v, label }) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={cycle === v}
                  onClick={() => setCycle(v)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${cycle === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div role="radiogroup" aria-label="Plan" className="mt-3 space-y-2">
              {PLANS.map((p) => {
                const on = p.id === planId;
                return (
                  <div key={p.id} className={`rounded-2xl border-2 ${on ? 'border-brand-500 bg-brand-50/60' : 'border-gray-100'}`}>
                    <button type="button" role="radio" aria-checked={on} onClick={() => setPlanId(p.id)} className="w-full flex items-center gap-3 p-3 text-left">
                      <span className={`w-5 h-5 rounded-full border-2 flex-shrink-0 ${on ? 'border-brand-600 bg-brand-600 shadow-[inset_0_0_0_3px_#fff]' : 'border-gray-300'}`} aria-hidden="true" />
                      <span className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-bold text-gray-900">{p.name}</span>
                        {p.badge && <span className="px-2 py-0.5 rounded-full bg-brand-100 text-brand-800 text-[11px] font-semibold">{p.badge}</span>}
                      </span>
                      <span className="text-right whitespace-nowrap">
                        <span className="text-sm font-bold text-gray-900">{money(monthlyPrice(p, cycle))}</span>
                        <span className="text-xs text-gray-500">/month</span>
                      </span>
                    </button>
                    {on && (
                      <div className="px-3 pb-3 sm:pl-11">
                        <PlanFeatures plan={p} className="space-y-2" />
                        {p.id === 'family' && <div className="mt-3"><PeoplePicker plan={p} cycle={cycle} people={people} onChange={setPeople} /></div>}
                        <p className="mt-2 text-xs text-gray-500">{billingNote(p, cycle)}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button type="button" onClick={() => setChosen(true)} className="mt-4 w-full h-12 rounded-full bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700">
              Choose {plan.name} for {price}
            </button>
            {request.onContinue && (
              <button type="button" onClick={carryOn} className="mt-2 w-full h-11 rounded-full text-sm font-semibold text-gray-600 hover:bg-gray-50">
                Continue for free for now
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
