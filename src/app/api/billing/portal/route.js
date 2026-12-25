import { NextResponse } from 'next/server';
import { billingReady, portalUrl } from '@/lib/server/dodo';
import { overLimit, signedIn } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (status, error) => NextResponse.json({ error }, { status });

export async function POST(req) {
  if (!billingReady()) return fail(503, 'not_open');
  const session = await signedIn(req);
  if (!session) return fail(401, 'sign_in_required');
  if (overLimit(`portal:${session.user.id}`, 10)) return fail(429, 'too_many_requests');

  const { data, error } = await session.db
    .from('subscriptions')
    .select('provider, provider_customer_id')
    .eq('user_id', session.user.id)
    .maybeSingle();
  if (error) return fail(503, 'try_again');
  if (['google', 'apple', 'store'].includes(data?.provider)) return fail(409, 'store_plan');
  if (!data?.provider_customer_id) return fail(404, 'nothing_to_manage');

  try {
    return NextResponse.json({ url: await portalUrl(data.provider_customer_id, `${new URL(req.url).origin}/wardrobe`) });
  } catch (err) {
    console.error('[billing/portal]', err?.message || err);
    return fail(502, 'try_again');
  }
}
