'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getCurrentUser } from './auth';
import { postAsUser } from './api';
import { isNativeApp } from './nativeApp';
import { buyInStore, manageInStore, storeOpen, storeServerReady, syncStorePlan } from './storeBilling';

// Which plan the signed-in user has. The database decides; this is only what the screens show.
const CHANGED = 'capsul_plan_changed';
const PLAN_IDS = ['free', 'basic', 'pro', 'family'];
const keyFor = (uid) => `capsul_plan_${uid}`;

let pending = null; // { uid, promise }

// A plan bought in the app renews in the store; near its end date, ask the server to look again
async function refreshStorePlan() {
  const { data } = await supabase.from('subscriptions').select('provider, status, paid_until, updated_at').maybeSingle();
  if (!['google', 'apple', 'store'].includes(data?.provider)) return;
  // Near its end date, or not checked for a day (a refund, or a plan restarted in the store)
  const nearEnd = !data.paid_until || Date.parse(data.paid_until) < Date.now() + 2 * 86400000;
  if (!nearEnd && Date.parse(data.updated_at) > Date.now() - 86400000) return;
  await syncStorePlan();
}

async function loadPlan(uid) {
  await refreshStorePlan().catch(() => {});
  const { data, error } = await supabase.rpc('my_plan');
  if (!error && PLAN_IDS.includes(data)) {
    window.localStorage.setItem(keyFor(uid), data);
    return data;
  }
  // Offline: show the last plan we saw
  const last = window.localStorage.getItem(keyFor(uid));
  return PLAN_IDS.includes(last) ? last : 'free';
}

/** Resolves to 'free' | 'basic' | 'pro' | 'family'. */
export function getMyPlan({ fresh = false } = {}) {
  const uid = getCurrentUser()?.id;
  if (!uid) return Promise.resolve('free');
  if (fresh || pending?.uid !== uid) {
    pending = { uid, promise: loadPlan(uid).catch(() => 'free') };
    if (fresh) pending.promise.then(() => window.dispatchEvent(new CustomEvent(CHANGED)));
  }
  return pending.promise;
}

/** The plan for use in a screen; null until it is known. */
export function useMyPlan() {
  const [plan, setPlan] = useState(null);
  useEffect(() => {
    let live = true;
    const load = () => getMyPlan().then((p) => live && setPlan(p));
    load();
    window.addEventListener('capsul_auth_changed', load);
    window.addEventListener(CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener('capsul_auth_changed', load);
      window.removeEventListener(CHANGED, load);
    };
  }, []);
  return plan;
}

let openPromise = null;

// In the app, plans are bought through Google Play and the App Store
const askOpen = () =>
  isNativeApp() ? (storeOpen() ? storeServerReady() : Promise.resolve(false)).then((open) => ({ open })) : fetch('/api/billing/status').then((r) => {
    if (!r.ok) throw new Error(`status ${r.status}`);
    return r.json();
  });

/** Resolves to true once the payment keys are set up on the server. Asked once, unless there was no answer. */
export function billingOpen() {
  openPromise ||= askOpen()
    .catch(() => new Promise((resolve) => setTimeout(resolve, 1500)).then(askOpen))
    .then((d) => Boolean(d.open))
    .catch(() => {
      openPromise = null;
      return false;
    });
  return openPromise;
}

/** Address of the payment page (or of the "manage my plan" page if they already pay). */
export const startCheckout = (plan, cycle) => (isNativeApp() ? buyInStore(plan, cycle) : postAsUser('/api/billing/checkout', { plan, cycle }));

/** 'website' when the plan is paid on the website (or given by hand), 'store' when bought in the app, else null. */
export async function planSource() {
  if (!getCurrentUser()?.id) return null;
  const { data } = await supabase.from('subscriptions').select('provider, status').maybeSingle();
  if (!data || data.status === 'expired') return null;
  return ['google', 'apple', 'store'].includes(data.provider) ? 'store' : 'website';
}

/** True when the last renewal couldn't be charged, so the plan is on pause until that is fixed. */
export async function paymentProblem() {
  if (!getCurrentUser()?.id) return false;
  const { data } = await supabase.from('subscriptions').select('status').maybeSingle();
  return ['on_hold', 'past_due', 'paused'].includes(data?.status);
}

/** Asks our server to look up a payment that was just made. */
export const syncPayment = (subscription) => postAsUser('/api/billing/sync', { subscription });

/** Address of the page where a customer changes, cancels or updates their card. */
export const openBillingPortal = () => (isNativeApp() ? manageInStore() : postAsUser('/api/billing/portal'));

/** Deletes the signed-in person's account for good. True when it is gone. */
export const deleteAccount = async () => {
  const res = await postAsUser('/api/account/delete', { confirm: 'DELETE' });
  return res.ok ? { deleted: true, storePlan: Boolean(res.data?.storePlan) } : { deleted: false };
};
