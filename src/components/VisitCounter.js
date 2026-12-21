'use client';

import { Analytics } from '@vercel/analytics/next';

// Only the page itself is counted. What comes after ? or # can hold sign-in or payment details.
const pageOnly = (event) => ({ ...event, url: event.url.split(/[?#]/)[0] });

/** Counts visits with Vercel Web Analytics: totals only, without cookies. */
export default function VisitCounter() {
  return <Analytics beforeSend={pageOnly} />;
}
