import { NextResponse } from 'next/server';
import { overLimit, signedIn } from '@/lib/server/session';
import { mayBuyInStore, storeReady, syncStorePlan } from '@/lib/server/storePlan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (status, error) => NextResponse.json({ error }, { status });

/** After buying in the app, and now and then: checks the person's Google Play / App Store plan. */
export async function POST(req) {
  if (!storeReady()) return fail(503, 'not_open');
  const session = await signedIn(req);
  if (!session) return fail(401, 'sign_in_required');
  if (overLimit(`store-sync:${session.user.id}`, 20)) return fail(429, 'too_many_requests');
  const { check } = (await req.json().catch(() => null)) || {};
  try {
    // { check: true } asks only whether buying in the app is allowed right now
    if (check) return NextResponse.json({ mayBuy: await mayBuyInStore(session.user.id) });
    return NextResponse.json({ result: await syncStorePlan(session.user.id) });
  } catch (err) {
    console.error('[billing/store-sync]', err?.message || err);
    return fail(502, 'try_again');
  }
}
