// Server-only: Dodo Payments. Everything stays off until all the keys below are set in Vercel.
import { createHmac, timingSafeEqual } from 'crypto';

// These would charge again, so such a person changes their plan instead of starting a second one
export const STILL_PAYING = ['active', 'past_due', 'on_hold', 'paused'];

const env = (name) => (process.env[name] || '').trim();

// Family isn't sold yet: inviting people to a plan has to be built first
const products = () => ({
  [env('DODO_PRODUCT_BASIC')]: { plan: 'basic', cycle: 'monthly' },
  [env('DODO_PRODUCT_PRO')]: { plan: 'pro', cycle: 'monthly' },
  [env('DODO_PRODUCT_PRO_YEARLY')]: { plan: 'pro', cycle: 'yearly' },
});

export function billingReady() {
  return [
    'DODO_PAYMENTS_API_KEY',
    'DODO_PAYMENTS_WEBHOOK_KEY',
    'DODO_PRODUCT_BASIC',
    'DODO_PRODUCT_PRO',
    'DODO_PRODUCT_PRO_YEARLY',
    'SUPABASE_SERVICE_ROLE_KEY',
  ].every((name) => env(name));
}

/**
 * True when people may pay. With test keys anyone could get a plan with a made-up card, so on
 * Vercel paying stays closed until live keys are in (set DODO_ALLOW_TEST=1 to try it there).
 */
export function paymentsOpen() {
  const live = env('DODO_PAYMENTS_API_KEY').startsWith('dodo_live_');
  return billingReady() && (live || !process.env.VERCEL_ENV || env('DODO_ALLOW_TEST') === '1');
}

/** The product to sell for a plan. Basic has no yearly price, so it is always monthly. */
export function productFor(plan, cycle) {
  const want = plan === 'basic' ? 'monthly' : cycle;
  return Object.entries(products()).find(([, p]) => p.plan === plan && p.cycle === want)?.[0] || null;
}

export const planForProduct = (id) => products()[id]?.plan || null;

/** Calls Dodo. The key itself says whether this is test mode or live mode. */
export async function dodo(path, body, method = body ? 'POST' : 'GET') {
  const key = env('DODO_PAYMENTS_API_KEY');
  const base = key.startsWith('dodo_live_') ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com';
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw Object.assign(new Error(`Dodo ${res.status} on ${path.split('?')[0]}`), { status: res.status });
  return res.json();
}

/** The "manage my plan" page for a customer: change plan, update card, invoices, cancel. */
export async function portalUrl(customerId, returnUrl) {
  const query = new URLSearchParams({ return_url: returnUrl });
  const { link } = await dodo(`/customers/${encodeURIComponent(customerId)}/customer-portal/session?${query}`, {});
  return link;
}

/** Every subscription of this person that would charge again. The id is in the metadata set at checkout. */
export async function payingNow(userId) {
  const { items } = await dodo(`/subscriptions?${new URLSearchParams({ q: userId, page_size: 100 })}`);
  return items.filter((s) => s.metadata?.user_id === userId && STILL_PAYING.includes(s.status));
}

/** Stops a subscription now, so nothing more is charged. */
export const cancelNow = (id) => dodo(`/subscriptions/${encodeURIComponent(id)}`, { status: 'cancelled' }, 'PATCH');

/** True when the message really came from Dodo (Standard Webhooks signature, at most 5 minutes old). */
export function validSignature(headers, rawBody) {
  const id = headers.get('webhook-id');
  const time = headers.get('webhook-timestamp');
  const sent = headers.get('webhook-signature');
  if (!id || !time || !sent) return false;
  if (!(Math.abs(Date.now() / 1000 - Number(time)) <= 300)) return false;

  const secret = Buffer.from(env('DODO_PAYMENTS_WEBHOOK_KEY').replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', secret).update(`${id}.${time}.${rawBody}`).digest();
  return sent.split(' ').some((part) => {
    const [version, value] = part.split(',');
    const given = Buffer.from(value || '', 'base64');
    return version === 'v1' && given.length === expected.length && timingSafeEqual(given, expected);
  });
}
