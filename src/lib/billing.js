'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getCurrentUser } from './auth';
import { postAsUser } from './api';

// Which plan the signed-in user has. The database decides; this is only what the screens show.
const CHANGED = 'capsul_plan_changed';
const PLAN_IDS = ['free', 'basic', 'pro', 'family'];
const keyFor = (uid) => `capsul_plan_${uid}`;

let pending = null; // { uid, promise }

async function loadPlan(uid) {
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

/** Resolves to true once the payment keys are set up on the server. Checked once per page load. */
export function billingOpen() {
  if (!openPromise) {
    openPromise = fetch('/api/billing/status')
      .then((r) => (r.ok ? r.json() : { open: false }))
      .then((d) => Boolean(d.open))
      .catch(() => false);
  }
  return openPromise;
}

/** Address of the payment page (or of the "manage my plan" page if they already pay). */
export const startCheckout = (plan, cycle) => postAsUser('/api/billing/checkout', { plan, cycle });

/** Address of the page where a customer changes, cancels or updates their card. */
export const openBillingPortal = () => postAsUser('/api/billing/portal');
