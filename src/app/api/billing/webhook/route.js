import { NextResponse } from 'next/server';
import { billingReady, dodo, validSignature } from '@/lib/server/dodo';
import { savePlan } from '@/lib/server/savePlan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
      await savePlan(await dodo(`/subscriptions/${encodeURIComponent(id)}`), event.data.past_due_ends_at);
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    if (err?.status === 404) return NextResponse.json({ received: true }); // an example event from their dashboard
    console.error('[billing/webhook]', err?.message || err);
    return NextResponse.json({ error: 'try_again' }, { status: 500 }); // Dodo sends it again later
  }
}
