import { NextResponse } from 'next/server';
import { STILL_PAYING, billingReady, cancelNow, dodo, payingNow } from '@/lib/server/dodo';
import { adminDb, overLimit, signedIn } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const fail = (status, error) => NextResponse.json({ error }, { status });

/** Deletes the caller's account for good: stops the plan, then the photos, then everything else. */
export async function POST(req) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return fail(503, 'not_available');
  const session = await signedIn(req);
  if (!session) return fail(401, 'sign_in_required');
  const uid = session.user.id;
  if (overLimit(`delete:${uid}`, 5)) return fail(429, 'too_many_requests');
  const { confirm } = (await req.json().catch(() => null)) || {};
  if (confirm !== 'DELETE') return fail(400, 'not_confirmed');

  try {
    const db = adminDb();
    const { data: sub, error } = await db.from('subscriptions').select('status, provider, provider_subscription_id').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    // Never leave someone paying for an account that is gone
    const storePlan = ['google', 'apple', 'store'].includes(sub?.provider) && STILL_PAYING.includes(sub?.status);
    if (!storePlan && sub?.provider_subscription_id && STILL_PAYING.includes(sub.status)) {
      const id = sub.provider_subscription_id;
      await cancelNow(id).catch(async (e) => {
        if (e?.status === 404) return;
        const now = await dodo(`/subscriptions/${encodeURIComponent(id)}`);
        if (STILL_PAYING.includes(now.status)) throw e; // otherwise it had ended already
      });
    }

    if (billingReady()) for (const other of await payingNow(uid)) await cancelNow(other.subscription_id);

    const photos = db.storage.from('photos');
    for (;;) {
      const { data: files, error: listError } = await photos.list(uid, { limit: 1000 });
      if (listError) throw listError;
      if (!files.length) break;
      const { error: removeError } = await photos.remove(files.map((f) => `${uid}/${f.name}`));
      if (removeError) throw removeError;
    }

    const { error: userError } = await db.auth.admin.deleteUser(uid); // clothes, history and plan go with it
    if (userError) throw userError;
    return NextResponse.json({ deleted: true, storePlan }); // the store bills that plan, so the person cancels it there
  } catch (err) {
    console.error('[account/delete]', err?.message || err);
    return fail(502, 'try_again');
  }
}
