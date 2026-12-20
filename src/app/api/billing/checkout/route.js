import { NextResponse } from 'next/server';
import { billingReady, dodo, portalUrl, productFor } from '@/lib/server/dodo';
import { overLimit, signedIn } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (status, error) => NextResponse.json({ error }, { status });

// Someone who already pays changes their plan instead of starting a second one
const STILL_PAYING = ['active', 'past_due', 'on_hold', 'paused'];

export async function POST(req) {
  if (!billingReady()) return fail(503, 'not_open');
  const session = await signedIn(req);
  if (!session) return fail(401, 'sign_in_required');
  const { user, db } = session;
  if (overLimit(`checkout:${user.id}`, 10)) return fail(429, 'too_many_requests');

  const { plan, cycle } = (await req.json().catch(() => null)) || {};
  const product = productFor(plan, cycle === 'yearly' ? 'yearly' : 'monthly');
  if (!product) return fail(400, 'plan_not_available');

  const { data: current, error } = await db
    .from('subscriptions')
    .select('status, provider_customer_id, provider_subscription_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    console.error('[billing/checkout]', error.message);
    return fail(503, 'try_again');
  }

  const { origin } = new URL(req.url);
  try {
    if (current?.provider_subscription_id && STILL_PAYING.includes(current.status)) {
      return NextResponse.json({ url: await portalUrl(current.provider_customer_id, `${origin}/wardrobe`) });
    }
    const checkout = await dodo('/checkouts', {
      product_cart: [{ product_id: product, quantity: 1 }],
      customer: current?.provider_customer_id
        ? { customer_id: current.provider_customer_id }
        : { email: user.email, name: user.user_metadata?.full_name || user.user_metadata?.name || undefined },
      metadata: { user_id: user.id }, // how the webhook knows whose plan this is
      return_url: `${origin}/wardrobe?paid=${plan}`,
    });
    return NextResponse.json({ url: checkout.checkout_url });
  } catch (err) {
    console.error('[billing/checkout]', err?.message || err);
    return fail(502, 'try_again');
  }
}
