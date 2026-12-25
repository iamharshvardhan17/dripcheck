'use client';

import { useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/next';
import { isNativeApp } from '@/lib/nativeApp';

// Only the page itself is counted. What comes after ? or # can hold sign-in or payment details.
const pageOnly = (event) => ({ ...event, url: event.url.split(/[?#]/)[0] });

/** Counts visits with Vercel Web Analytics: totals only, without cookies. */
export default function VisitCounter() {
  const [web, setWeb] = useState(false);
  useEffect(() => setWeb(!isNativeApp()), []); // the counter lives on the website only
  return web ? <Analytics beforeSend={pageOnly} /> : null;
}
