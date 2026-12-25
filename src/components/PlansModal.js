'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { isNativeApp } from '@/lib/nativeApp';
import { restoreFromStore, storeName, storePrice, storePrices, syncStorePlan } from '@/lib/storeBilling';
import { planSource, billingOpen, getMyPlan, openBillingPortal, paymentProblem, startCheckout, syncPayment, useMyPlan } from '@/lib/billing';
import { CLOTHES_LIMIT, PLANS, PLAN_NAMES, billingNote, clothesLimit, money, monthlyPrice, planById } from '@/lib/plans';
import { PeoplePicker, PlanFeatures } from './PlanParts';
import Sheet from './Sheet';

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

const MAIN_BUTTON = 'mt-4 w-full h-[3.25rem] rounded-full bg-brand-600 text-base font-semibold text-white hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60';

/** Popup with the three plans. Opened from anywhere with openPlans() or plansFirst(). */
export default function PlansModal() {
  const [request, setRequest] = useState(null);
  const [planId, setPlanId] = useState('pro');
  const [cycle, setCycle] = useState('monthly');
  const [people, setPeople] = useState(5);
  const [chosen, setChosen] = useState(false);
  const [canPay, setCanPay] = useState(null); // null until we know
  const [problem, setProblem] = useState(false);
  const [source, setSource] = useState(null); // where their plan is paid
  const [prices, setPrices] = useState({}); // in the app: what the store charges, in their own currency // the last renewal couldn't be charged
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState(null); // after paying: 'checking' | 'done' | 'slow' | 'failed'
  const router = useRouter();
  const mine = useMyPlan() || 'free';
  const open = Boolean(request);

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
      planSource().then(setSource).catch(() => {});
      storePrices().then(setPrices);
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
      if (isNativeApp()) await syncStorePlan();
      if ((await getMyPlan({ fresh: true })) === planId) setPayment('done');
    }, 20000);
    return () => clearInterval(timer);
  }, [payment, planId]);

  const plan = planById(planId);
  const intro = introFor(request?.reason, mine);
  const paying = mine !== 'free';
  // The store charges a yearly plan once a year, so its price is for the whole year
  const inStore = storePrice(prices, plan.id, cycle);
  const yearly = cycle === 'yearly' && plan.id !== 'basic';
  const price = inStore ? `${inStore} a ${yearly ? 'year' : 'month'}` : `${money(monthlyPrice(plan, cycle))} a month`;
  const close = () => setRequest(null);
  const carryOn = () => {
    const { onContinue } = request || {};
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
    // In the app: the store's own payment sheet has closed
    if (res.ok && res.data?.bought) {
      setBusy(false);
      setPayment('checking');
      for (let i = 0; i < 6; i += 1) {
        if (i > 0) await syncStorePlan(); // the first check after paying may not have arrived
        if ((await getMyPlan({ fresh: true })) === planId) {
          setPayment('done');
          return;
        }
        await wait(2500);
      }
      setPayment('slow');
      return;
    }
    if (res.ok) {
      setBusy(false); // cancelled, or the store's page opened
      return;
    }
    setBusy(false);
    setError(
      res.status === 401
        ? 'Please sign in again, then try once more.'
          : res.data?.error === 'paid_twice'
          ? 'You already had a plan, so this payment wasn’t needed. Ask for a refund in the store, or write to us.'
          : res.data?.error === 'other_store'
          ? 'Your plan was bought on another phone. Change it on that phone, in its store.'
          : res.data?.error === 'website_plan'
          ? 'You already have a plan, so it can’t be bought again here.'
          : res.status === 409
          ? 'You pay for your plan through Google Play or the App Store. Change or cancel it in the app on your phone.'
          : res.status === 404
          ? 'This plan was given to you, so there is nothing to pay or cancel.'
          : 'The payment page didn’t open. You haven’t been charged. Please try again in a minute.'
    );
  };

  const title = payment ? PAYMENT[payment].title(plan.name) : chosen ? (mine === plan.id ? `Your plan: ${plan.name}` : `You picked ${plan.name}`) : intro.title;
  const back = chosen && !payment ? () => { setRequest({ ...request, reason: 'browse' }); setChosen(false); } : undefined;

  return (
    <Sheet open={open} onClose={close} onBack={back} title={title}>
        {problem && !payment && canPay && !(isNativeApp() && source === 'website') && (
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
              className={MAIN_BUTTON}
            >
              {payment === 'failed' ? 'Try again' : 'OK'}
            </button>
          </div>
        ) : chosen ? (
          <div>
            <div className="mt-3 rounded-3xl bg-tile p-5">
              {mine !== plan.id && (
                <>
                  <p className="text-base font-bold text-gray-900">
                    {price}
                    {plan.id === 'family' && <span className="font-semibold text-gray-600"> for {people} people</span>}
                  </p>
                  <p className="text-sm text-gray-600 mb-3">{inStore ? `Renews every ${yearly ? 'year' : 'month'} until you cancel` : billingNote(plan, cycle)}</p>
                </>
              )}
              <PlanFeatures plan={plan} className="space-y-2" />
            </div>
            {mine === plan.id ? (
              <>
                <p className="mt-4 text-sm text-gray-700">
                  This is the plan you have now.{canPay && plan.id === 'pro' && ' You can switch between monthly and yearly, or cancel, on the next page.'}
                </p>
                {canPay && !(isNativeApp() && source === 'website') && (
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
            ) : isNativeApp() && paying && source === 'website' ? (
              <p className="mt-4 text-sm text-gray-700">
                You already have a plan, so nothing more can be bought here.
              </p>
            ) : canPay && !plan.notYet ? (
              <>
                <p className="mt-4 text-sm text-gray-700">
                  {paying
                    ? `You have ${PLAN_NAMES[mine]} now. On the next page you can switch and see the exact price before you agree.`
                    : isNativeApp()
                      ? `You pay with ${storeName()}. The plan renews by itself until you cancel it in ${storeName()}.`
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
            {isNativeApp() && canPay && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError((await restoreFromStore()) ? '' : 'Nothing to restore was found.');
                  const now = await getMyPlan({ fresh: true });
                  setBusy(false);
                  if (now !== 'free') setPayment('done');
                }}
                className="mt-2 w-full h-11 rounded-full text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-60"
              >
                Restore purchases
              </button>
            )}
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
                  className={`h-10 px-4 rounded-full text-sm font-semibold ${cycle === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div role="radiogroup" aria-label="Plan" className="mt-3 space-y-2">
              {PLANS.map((p) => {
                const on = p.id === planId;
                return (
                  <div key={p.id} className={`rounded-2xl border-2 ${on ? 'border-gray-900' : 'border-gray-200'}`}>
                    <button type="button" role="radio" aria-checked={on} onClick={() => setPlanId(p.id)} className="w-full flex items-center gap-3 p-3 text-left">
                      <span className={`w-5 h-5 rounded-full border-2 flex-shrink-0 ${on ? 'border-gray-900 bg-gray-900 shadow-[inset_0_0_0_3px_#fff]' : 'border-gray-300'}`} aria-hidden="true" />
                      <span className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-base font-bold text-gray-900">{p.name}</span>
                        {p.id === mine && <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold">Your plan</span>}
                        {p.notYet ? <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold">Coming soon</span> : p.badge && <span className="px-2 py-0.5 rounded-full bg-brand-100 text-brand-800 text-xs font-semibold">{p.badge}</span>}
                      </span>
                      <span className="text-right whitespace-nowrap">
                        <span className="text-base font-bold text-gray-900">{money(monthlyPrice(p, cycle))}</span>
                        <span className="text-sm text-gray-600"> a month</span>
                      </span>
                    </button>
                    {on && (
                      <div className="px-3 pb-3 sm:pl-11">
                        <PlanFeatures plan={p} className="space-y-2" />
                        {p.id === 'family' && <div className="mt-3"><PeoplePicker plan={p} cycle={cycle} people={people} onChange={setPeople} /></div>}
                        <p className="mt-2 text-sm text-gray-600">{billingNote(p, cycle)}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button type="button" onClick={() => setChosen(true)} className={MAIN_BUTTON}>
              {mine === plan.id ? 'See my plan' : `Choose ${plan.name} for ${price}`}
            </button>
            {request?.onContinue && (
              <button type="button" onClick={carryOn} className="mt-2 w-full h-11 rounded-full text-sm font-semibold text-gray-600 hover:bg-gray-50">
                Continue for now
              </button>
            )}
          </div>
        )}
    </Sheet>
  );
}
