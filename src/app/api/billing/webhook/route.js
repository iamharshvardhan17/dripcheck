import { NextResponse } from 'next/server';
import { billingReady, dodo, planForProduct, validSignature } from '@/lib/server/dodo';
import { adminDb } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Dodo calls this whenever a subscription starts, renews, changes or ends. */
export async function POST(req) {
  if (!billingReady()) return NextResponse.json({ error: 'not_open' }, { status: 503 });

  const raw = await req.text();
  if (!validSignature(req.headers, raw)) return NextResponse.json({ error: 'bad_signature' }, { status: 401 });

  try {
    const event = JSON.parse(raw);
    const id = event?.data?.subscription_id;
    if (String(event?.type).startsWith('subscription.') && id) {
      // Messages can arrive late or out of order, so ask Dodo how things stand right now
      await savePlan(await dodo(`/subscriptions/${encodeURIComponent(id)}`));
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    if (err?.status === 404) return NextResponse.json({ received: true }); // an example event from their dashboard
    console.error('[billing/webhook]', err?.message || err);
    return NextResponse.json({ error: 'try_again' }, { status: 500 }); // Dodo sends it again later
  }
}

async function savePlan(sub) {
  const userId = sub.metadata?.user_id;
  const plan = planForProduct(sub.product_id);
  if (sub.status === 'pending') return; // not paid yet
  if (!UUID.test(userId || '') || !plan) {
    console.error('[billing/webhook] no user or plan for', sub.subscription_id, sub.product_id);
    return;
  }

  const db = adminDb();
  const { data: account, error: accountError } = await db.auth.admin.getUserById(userId);
  if (accountError?.status === 404) {
    console.error('[billing/webhook] account was deleted, still subscribed:', sub.subscription_id);
    return;
  }
  if (accountError) throw accountError;

  const { data: current, error: readError } = await db.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
  if (readError) throw readError;

  // An old or failed subscription ending must not switch off the one they are using now
  const paying = ['active', 'past_due'];
  const another = current && current.provider_subscription_id !== sub.subscription_id;
  if (another && paying.includes(current.status) && !paying.includes(sub.status)) return;

  const { error } = await db.from('subscriptions').upsert({
    user_id: userId,
    email: account.user.email,
    plan,
    status: sub.status,
    paid_until: (sub.status === 'past_due' && sub.past_due_ends_at) || sub.next_billing_date,
    provider_customer_id: sub.customer?.customer_id,
    provider_subscription_id: sub.subscription_id,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
