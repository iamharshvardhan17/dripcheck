import { NextResponse } from 'next/server';
import { STILL_PAYING, dodo, payingNow, paymentsOpen, portalUrl, productFor } from '@/lib/server/dodo';
import { overLimit, signedIn } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (status, error) => NextResponse.json({ error }, { status });

// A customer from test mode doesn't exist in live mode: carry on as if they were new
const missing = (err) => {
  if ([400, 404, 422].includes(err?.status)) return null;
  throw err;
};

export async function POST(req) {
  if (!paymentsOpen()) return fail(503, 'not_open');
  const session = await signedIn(req);
  if (!session) return fail(401, 'sign_in_required');
  const { user, db } = session;
  if (overLimit(`checkout:${user.id}`, 10)) return fail(429, 'too_many_requests');

  const { plan, cycle } = (await req.json().catch(() => null)) || {};
  const product = productFor(plan, cycle === 'yearly' ? 'yearly' : 'monthly');
  if (!product) return fail(400, 'plan_not_available');

  const { data: current, error } = await db
    .from('subscriptions')
    .select('status, provider, provider_customer_id, provider_subscription_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    console.error('[billing/checkout]', error.message);
    return fail(503, 'try_again');
  }

  // Bought in the app: Google Play or the App Store bills it, so it is changed there
  if (['google', 'apple', 'store'].includes(current?.provider) && STILL_PAYING.includes(current.status)) return fail(409, 'store_plan');

  const { origin } = new URL(req.url);
  try {
    const home = `${origin}/wardrobe`;
    if (current?.provider_subscription_id && STILL_PAYING.includes(current.status)) {
      const url = await portalUrl(current.provider_customer_id, home).catch(missing);
      if (url) return NextResponse.json({ url });
    }
    // Paid a moment ago, and the plan isn't saved here yet
    const [paid] = await payingNow(user.id);
    if (paid) return NextResponse.json({ url: await portalUrl(paid.customer.customer_id, home) });

    const start = (customer) =>
      dodo('/checkouts', {
        product_cart: [{ product_id: product, quantity: 1 }],
        customer,
        metadata: { user_id: user.id }, // how the webhook knows whose plan this is
        return_url: `${home}?paid=${plan}&cycle=${cycle === 'yearly' ? 'yearly' : 'monthly'}`,
      });
    const byEmail = { email: user.email, name: user.user_metadata?.full_name || user.user_metadata?.name || undefined };
    const known = current?.provider_customer_id;
    const checkout = (known && (await start({ customer_id: known }).catch(missing))) || (await start(byEmail));
    return NextResponse.json({ url: checkout.checkout_url });
  } catch (err) {
    console.error('[billing/checkout]', err?.message || err);
    return fail(502, 'try_again');
  }
}
