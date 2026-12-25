import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { storeReady, syncStorePlan } from '@/lib/server/storePlan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function allowed(req) {
  const want = Buffer.from(`Bearer ${(process.env.REVENUECAT_WEBHOOK_AUTH || '').trim()}`);
  const got = Buffer.from(req.headers.get('authorization') || '');
  return want.length > 7 && got.length === want.length && timingSafeEqual(got, want);
}

/** Optional: RevenueCat tells us right away when an app plan starts, renews or ends. */
export async function POST(req) {
  if (!storeReady() || !process.env.REVENUECAT_WEBHOOK_AUTH) return NextResponse.json({ error: 'not_open' }, { status: 503 });
  if (!allowed(req)) return NextResponse.json({ error: 'bad_auth' }, { status: 401 });
  try {
    const { event } = await req.json();
    // The app signs people in to RevenueCat with their account id, so one of these is it
    // A purchase moved to another account (restore purchases) changes both accounts
    const ids = [event?.app_user_id, event?.original_app_user_id, ...(event?.aliases || []), ...(event?.transferred_from || []), ...(event?.transferred_to || [])].filter((id) => UUID.test(id || ''));
    for (const id of new Set(ids)) await syncStorePlan(id);
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('[billing/store-webhook]', err?.message || err);
    return NextResponse.json({ error: 'try_again' }, { status: 500 });
  }
}
