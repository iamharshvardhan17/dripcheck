import { NextResponse } from 'next/server';
import { paymentsOpen, dodo } from '@/lib/server/dodo';
import { savePlan } from '@/lib/server/savePlan';
import { overLimit, signedIn } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (status, error) => NextResponse.json({ error }, { status });

/** Coming back from the payment page: ask Dodo directly, in case its own message is late or lost. */
export async function POST(req) {
  if (!paymentsOpen()) return fail(503, 'not_open');
  const session = await signedIn(req);
  if (!session) return fail(401, 'sign_in_required');
  if (overLimit(`sync:${session.user.id}`, 20)) return fail(429, 'too_many_requests');

  const { subscription } = (await req.json().catch(() => null)) || {};
  if (!/^sub_\w{5,60}$/.test(subscription || '')) return fail(400, 'bad_request');
  try {
    const sub = await dodo(`/subscriptions/${subscription}`);
    if (sub.metadata?.user_id !== session.user.id) return fail(403, 'not_yours');
    await savePlan(sub);
    return NextResponse.json({ status: sub.status });
  } catch (err) {
    if (err?.status === 404) return fail(404, 'not_found');
    console.error('[billing/sync]', err?.message || err);
    return fail(502, 'try_again');
  }
}
