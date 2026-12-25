'use client';

import { useEffect, useState } from 'react';
import { getCurrentUser } from './auth';
import { billingOpen, useMyPlan } from './billing';
import { hasFinder } from './plans';

/** The season outside right now (India: summer, monsoon, winter). */
export function seasonNow(month = new Date().getMonth()) {
  if (month >= 2 && month <= 5) return 'summer'; // March to June
  if (month >= 6 && month <= 8) return 'monsoon'; // July to September
  return 'winter';
}

/**
 * Whether we may find outfits for this person: 'open', 'locked' (part of Pro) or null while we
 * don't know. Visitors try it on the sample clothes, and it is free until plans can be bought.
 */
export function useFinder() {
  const plan = useMyPlan();
  const [billing, setBilling] = useState(null);
  const [signedIn, setSignedIn] = useState(null);

  useEffect(() => {
    const look = () => setSignedIn(Boolean(getCurrentUser()?.id));
    look();
    billingOpen().then(setBilling);
    window.addEventListener('capsul_auth_changed', look);
    return () => window.removeEventListener('capsul_auth_changed', look);
  }, []);

  if (signedIn === null) return null;
  if (!signedIn || hasFinder(plan)) return 'open';
  if (plan === null || billing === null) return null;
  return billing ? 'locked' : 'open';
}
