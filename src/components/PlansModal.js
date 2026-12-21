'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { billingOpen, getMyPlan, openBillingPortal, paymentProblem, startCheckout, syncPayment, useMyPlan } from '@/lib/billing';
import { CLOTHES_LIMIT, PLANS, PLAN_NAMES, billingNote, clothesLimit, money, monthlyPrice, planById } from '@/lib/plans';
import { useDialog } from '@/lib/useDialog';
import { PeoplePicker, PlanFeatures } from './PlanParts';

const WANTED = 'capsul_wanted_plan'; // what they picked before signing in
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function introFor(reason, mine) {
  if (reason === 'limit') {
    return {
      title: `Your ${PLAN_NAMES[mine]} plan holds ${clothesLimit(mine)} clothes`,
      text: `${mine === 'free' ? `Basic holds ${CLOTHES_LIMIT.basic}, and Pro has no limit.` : 'Pro has no limit.'} Everything you saved stays. You can also remove something to make space.`,
    };
  }
  if (reason === 'find') {
    return { title: 'Find My Outfit is part of Pro', text: 'On other plans you make outfits yourself. With Pro, the app finds them from your own clothes.' };
  }
  return { title: 'Choose your plan', text: `The Free plan holds ${CLOTHES_LIMIT.free} clothes. Pick a plan when you need more.` };
}

const PAYMENT = {
  checking: { title: () => 'Checking your payment', text: 'This usually takes a few seconds.' },
  done: { title: (name) => `You’re on ${name}`, text: 'Your payment went through. Thank you!' },
  slow: { title: () => 'Still waiting for your payment', text: 'It can take a few minutes. Your plan changes on its own when it arrives, so please don’t pay again.' },
  failed: { title: () => 'The payment didn’t go through', text: 'Your plan hasn’t changed. You can try again or use another card.' },
};

const MAIN_BUTTON = 'mt-4 w-full h-12 rounded-full bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60';

/** Popup with the three plans. Opened from anywhere with openPlans() or plansFirst(). */
export default function PlansModal() {
  const [request, setRequest] = useState(null);
  const [planId, setPlanId] = useState('pro');
  const [cycle, setCycle] = useState('monthly');
  const [people, setPeople] = useState(5);
  const [chosen, setChosen] = useState(false);
  const [canPay, setCanPay] = useState(null); // null until we know
  const [problem, setProblem] = useState(false); // the last renewal couldn't be charged
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState(null); // after paying: 'checking' | 'done' | 'slow' | 'failed'
  const closeRef = useRef(null);
  const router = useRouter();
  const mine = useMyPlan() || 'free';
  const open = Boolean(request);
  const box = useDialog(open, () => setRequest(null));

  useEffect(() => {
    const onOpen = ({ detail }) => {
      setPlanId(detail.plan);
      setCycle(detail.cycle);
      setPeople(detail.people);
      setChosen(detail.reason === 'chosen');
      setPayment(null);
      setError('');
      setBusy(false);
      setRequest(detail);
      billingOpen().then(setCanPay);
      paymentProblem().then(setProblem).catch(() => {});
    };
    // Signed in after picking a plan: carry on where they were
    const onAuth = () => {
      const wanted = window.sessionStorage.getItem(WANTED);
      if (!wanted || !getCurrentUser()?.id) return;
      window.sessionStorage.removeItem(WANTED);
      onOpen({ detail: { people: 5, ...JSON.parse(wanted), reason: 'chosen' } });
    };
    // Coming back with the browser's Back button can show the old page: free the button again
    const onShow = () => setBusy(false);
    // Something didn't fit any more, e.g. after adding clothes on another phone
    const onFull = () => onOpen({ detail: { reason: 'limit', plan: 'pro', cycle: 'monthly', people: 5 } });
    window.addEventListener('capsul_open_plans', onOpen);
    window.addEventListener('capsul_plan_full', onFull);
    window.addEventListener('capsul_auth_changed', onAuth);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('capsul_open_plans', onOpen);
      window.removeEventListener('capsul_plan_full', onFull);
      window.removeEventListener('capsul_auth_changed', onAuth);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  // Back from the payment page: /wardrobe?paid=pro&status=active
  useEffect(() => {
    const url = new URL(window.location.href);
    const paid = url.searchParams.get('paid');
    if (!paid) return;
    const failed = url.searchParams.get('status') === 'failed';
    const subscription = url.searchParams.get('subscription_id');
    window.history.replaceState(null, '', url.pathname);
    setPlanId(planById(paid).id);
    if (url.searchParams.get('cycle') === 'yearly') setCycle('yearly');
    setPayment(failed ? 'failed' : 'checking');
    setRequest({ reason: 'paid' });
    if (failed) return;
    (async () => {
      // The payment service tells our server separately, usually within a few seconds
      for (let i = 0; i < 12; i += 1) {
        if ((await getMyPlan({ fresh: true })) === paid) {
          setPayment('done');
          return;
        }
        if (subscription && i % 3 === 0) await syncPayment(subscription);
        await wait(2500);
      }
      setPayment('slow');
    })();
  }, []);

  // A slow payment: keep looking, also after the popup was closed
  useEffect(() => {
    if (payment !== 'slow') return undefined;
    const timer = setInterval(async () => {
      if ((await getMyPlan({ fresh: true })) === planId) setPayment('done');
    }, 20000);
    return () => clearInterval(timer);
  }, [payment, planId]);

  useEffect(() => {
    if (open) closeRef.current?.focus({ preventScroll: true });
  }, [open, chosen, payment]);

  if (!open) return null;

  const plan = planById(planId);
  const intro = introFor(request.reason, mine);
  const paying = mine !== 'free';
  const price = `${money(monthlyPrice(plan, cycle))}/month`;
  const close = () => setRequest(null);
  const carryOn = () => {
    const { onContinue } = request;
    close();
    onContinue?.();
  };

  const go = async (getAddress) => {
    if (!getCurrentUser()?.id) {
      window.sessionStorage.setItem(WANTED, JSON.stringify({ plan: planId, cycle }));
      close();
      router.push('/login');
      return;
    }
    setBusy(true);
    setError('');
    const res = await getAddress();
    if (res.ok && res.data?.url) {
      window.location.assign(res.data.url);
      return;
    }
    setBusy(false);
    setError(
      res.status === 401
        ? 'Please sign in again, then try once more.'
        : res.status === 404
          ? 'This plan was given to you, so there is nothing to pay or cancel.'
          : 'The payment page didn’t open. You haven’t been charged. Please try again in a minute.'
    );
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-gray-900/50 animate-fade-in" onClick={close} aria-hidden="true" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="plans-title"
        className="relative w-full sm:max-w-md outline-none max-h-[94dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-xl p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-fade-in"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="plans-title" className="pt-1 text-lg font-bold text-gray-900">
            {payment ? PAYMENT[payment].title(plan.name) : chosen ? (mine === plan.id ? `Your plan: ${plan.name}` : `You picked ${plan.name}`) : intro.title}
          </h2>
          <button ref={closeRef} type="button" onClick={close} aria-label="Close" className="p-3 -mr-2 -mt-1 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {problem && !payment && (
          <div className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
            <p>Your last payment didn&rsquo;t go through. Update your card to keep your plan.</p>
            <button type="button" disabled={busy} onClick={() => go(openBillingPortal)} className="mt-3 h-11 px-5 rounded-full bg-amber-900 text-white text-sm font-semibold disabled:opacity-60">
              {busy ? 'Opening...' : 'Fix payment'}
            </button>
          </div>
        )}

        {payment ? (
          <div>
            <p role="status" className="mt-2 flex items-start gap-2 text-sm text-gray-700">
              {payment === 'checking' && <Loader2 className="w-5 h-5 flex-shrink-0 text-brand-600 animate-spin" aria-hidden="true" />}
              {payment === 'done' && <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600" aria-hidden="true" />}
              {(payment === 'failed' || payment === 'slow') && <AlertCircle className="w-5 h-5 flex-shrink-0 text-amber-700" aria-hidden="true" />}
              {PAYMENT[payment].text}
            </p>
            {payment === 'done' && <PlanFeatures plan={plan} className="mt-4 space-y-2" />}
            <button
              type="button"
              onClick={payment === 'failed' ? () => { setPayment(null); setChosen(true); billingOpen().then(setCanPay); } : close}
              className="mt-5 w-full h-12 rounded-full bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {payment === 'failed' ? 'Try again' : 'OK'}
            </button>
          </div>
        ) : chosen ? (
          <div>
            <div className="mt-3 rounded-2xl bg-brand-50 border border-brand-100 p-4">
              {mine !== plan.id && (
                <>
                  <p className="text-base font-bold text-gray-900">
                    {price}
                    {plan.id === 'family' && <span className="font-semibold text-gray-600"> for {people} people</span>}
                  </p>
                  <p className="text-xs text-gray-500 mb-3">{billingNote(plan, cycle)}</p>
                </>
              )}
              <PlanFeatures plan={plan} className="space-y-2" />
            </div>
            {mine === plan.id ? (
              <>
                <p className="mt-4 text-sm text-gray-700">
                  This is the plan you have now.{canPay && plan.id === 'pro' && ' You can switch between monthly and yearly, or cancel, on the next page.'}
                </p>
                {canPay && (
                  <button type="button" disabled={busy} onClick={() => go(openBillingPortal)} className={MAIN_BUTTON}>
                    {busy ? 'Opening...' : 'Manage or cancel'}
                  </button>
                )}
              </>
            ) : canPay === null ? (
              <p role="status" className="mt-4 h-12 flex items-center justify-center gap-2 text-sm text-gray-700">
                <Loader2 className="w-5 h-5 text-brand-600 animate-spin" aria-hidden="true" />
                One moment
              </p>
            ) : canPay && !plan.notYet ? (
              <>
                <p className="mt-4 text-sm text-gray-700">
                  {paying
                    ? `You have ${PLAN_NAMES[mine]} now. On the next page you can switch and see the exact price before you agree.`
                    : 'You pay on a secure page run by Dodo Payments. Tax may be added for your country. You can cancel any time.'}
                </p>
                <button type="button" disabled={busy} onClick={() => go(() => startCheckout(plan.id, cycle))} className={MAIN_BUTTON}>
                  {busy ? 'Opening...' : paying ? `Switch to ${plan.name}` : 'Go to payment'}
                </button>
              </>
            ) : (
              <>
                <p className="mt-4 flex items-start gap-2 text-sm text-gray-700">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>
                    {canPay ? `${plan.name} is coming soon` : 'Paying is coming soon'}, so you haven&rsquo;t been charged.
                    {!paying && ` Until then you can keep up to ${CLOTHES_LIMIT.free} clothes for free.`}
                  </span>
                </p>
                <button type="button" onClick={carryOn} className={MAIN_BUTTON}>
                  {paying ? 'OK' : 'Continue with Free'}
                </button>
              </>
            )}
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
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
                        {p.id === mine && <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-semibold">Your plan</span>}
                        {p.notYet ? <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-semibold">Coming soon</span> : p.badge && <span className="px-2 py-0.5 rounded-full bg-brand-100 text-brand-800 text-[11px] font-semibold">{p.badge}</span>}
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
              {mine === plan.id ? 'See my plan' : `Choose ${plan.name} for ${price}`}
            </button>
            {request.onContinue && (
              <button type="button" onClick={carryOn} className="mt-2 w-full h-11 rounded-full text-sm font-semibold text-gray-600 hover:bg-gray-50">
                Continue for now
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
