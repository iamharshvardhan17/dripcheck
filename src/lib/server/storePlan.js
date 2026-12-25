// Server-only: plans bought in the Android or iPhone app, through Google Play or the App Store.
// RevenueCat keeps track of those purchases; this asks it and writes the answer to the plans table.
// Everything stays off until REVENUECAT_SECRET_KEY is set in Vercel.
import { STILL_PAYING } from './dodo';
import { adminDb } from './session';

const env = (name) => (process.env[name] || '').trim();
export const storeReady = () => Boolean(env('REVENUECAT_SECRET_KEY'));

// The entitlement ids set up in RevenueCat. The better plan wins if someone has both.
const PLAN_OF_ENTITLEMENT = { pro: 'pro', basic: 'basic' };
const RANK = { basic: 1, pro: 2 };
const STORE_NAME = { play_store: 'google', app_store: 'apple', mac_app_store: 'apple' };

/** What RevenueCat says this person has: { plan, until, status, store } or null. */
async function storeSubscription(userId) {
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${env('REVENUECAT_SECRET_KEY')}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw Object.assign(new Error(`RevenueCat ${res.status}`), { status: res.status });
  const { subscriber } = await res.json();
  const now = Date.now();
  let best = null;
  for (const [id, ent] of Object.entries(subscriber?.entitlements || {})) {
    const plan = PLAN_OF_ENTITLEMENT[id];
    const sub = subscriber.subscriptions?.[ent.product_identifier] || {};
    if (!plan || sub.refunded_at) continue;
    if (sub.is_sandbox && env('REVENUECAT_ALLOW_SANDBOX') !== '1' && process.env.VERCEL_ENV) continue; // test purchases, refused on Vercel
    const ends = Date.parse(ent.grace_period_expires_date || ent.expires_date || '') || null;
    if (ent.expires_date && !(ends > now)) continue;
    if (best && RANK[best.plan] >= RANK[plan]) continue;
    best = {
      plan,
      until: ends ? new Date(ends).toISOString() : null,
      status: sub.billing_issues_detected_at ? 'past_due' : sub.unsubscribe_detected_at ? 'cancelled' : 'active',
      store: STORE_NAME[sub.store] || 'store',
      product: ent.product_identifier,
    };
  }
  return best;
}

/**
 * Before buying in the app: false when the person already pays on the website (also when that plan
 * is on hold) or has a plan given by hand, so nobody pays twice.
 */
export async function mayBuyInStore(userId) {
  const { data: current, error } = await adminDb().from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!current || ['google', 'apple', 'store'].includes(current.provider)) return true;
  if (current.provider_subscription_id) return !STILL_PAYING.includes(current.status);
  return current.status !== 'active'; // given by hand
}

/**
 * Brings this person's plan in line with their app purchases. Never touches a plan paid on the
 * website. Returns 'saved', 'none', or 'website_plan' (they also pay on the website).
 */
export async function syncStorePlan(userId) {
  const db = adminDb();
  const [found, { data: current, error }] = await Promise.all([
    storeSubscription(userId),
    db.from('subscriptions').select('*').eq('user_id', userId).maybeSingle(),
  ]);
  if (error) throw error;
  const fromStore = current && ['google', 'apple', 'store'].includes(current.provider);
  const websitePaid = current && !fromStore && current.provider_subscription_id && STILL_PAYING.includes(current.status);

  if (!found) {
    // Their app plan ended: show it as ended, but leave plans from the website or given by hand alone
    if (fromStore && current.status !== 'expired') {
      const { error: e } = await db.from('subscriptions').update({ status: 'expired', updated_at: new Date().toISOString() }).eq('user_id', userId);
      if (e) throw e;
    }
    return 'none';
  }
  if (websitePaid) {
    console.error('[billing] REFUND NEEDED: paid in the app and on the website', userId, found.product);
    return 'website_plan';
  }
  if (current && !fromStore && !current.provider_subscription_id && current.status === 'active') return 'none'; // a plan you gave by hand

  const { data: account, error: accountError } = await db.auth.admin.getUserById(userId);
  if (accountError?.status === 404) return 'none'; // the account was deleted
  if (accountError) throw accountError;
  const { error: e } = await db.from('subscriptions').upsert({
    user_id: userId,
    email: account?.user?.email || current?.email || null,
    plan: found.plan,
    status: found.status,
    paid_until: found.until,
    provider: found.store,
    provider_customer_id: null,
    provider_subscription_id: `${found.store}:${userId}`,
    updated_at: new Date().toISOString(),
  });
  if (e) throw e;
  return 'saved';
}
