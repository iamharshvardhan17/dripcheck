// Server-only: keeps the plans table the same as what Dodo says.
import { STILL_PAYING, cancelNow, dodo, planForProduct } from './dodo';
import { adminDb } from './session';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Writes a Dodo subscription to the plans table. `graceEnds` only comes with webhook messages. */
export async function savePlan(sub, graceEnds) {
  const userId = sub.metadata?.user_id;
  const plan = planForProduct(sub.product_id);
  if (['pending', 'failed'].includes(sub.status)) return; // never paid, so nothing changes
  if (!UUID.test(userId || '')) {
    console.error('[billing] no user for', sub.subscription_id);
    return;
  }
  // Somebody paid for a product this site doesn't know: fail, so Dodo keeps sending it until it's fixed
  if (!plan) throw new Error(`unknown product ${sub.product_id} for ${sub.subscription_id}`);

  const db = adminDb();
  const { data: account, error: accountError } = await db.auth.admin.getUserById(userId);
  if (accountError?.status === 404) {
    if (STILL_PAYING.includes(sub.status)) await cancelNow(sub.subscription_id); // the account was deleted
    return;
  }
  if (accountError) throw accountError;

  const { data: current, error: readError } = await db.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
  if (readError) throw readError;

  // An old or failed subscription ending must not switch off the one they are using now
  const another = current && current.provider_subscription_id !== sub.subscription_id;
  // Already paying in the app: stop this one, so nobody pays twice
  if (another && ['google', 'apple', 'store'].includes(current.provider) && STILL_PAYING.includes(current.status) && STILL_PAYING.includes(sub.status)) {
    await cancelNow(sub.subscription_id);
    console.error('[billing] REFUND NEEDED: paid on the website while paying in the app', sub.subscription_id);
    return;
  }
  if (another && STILL_PAYING.includes(current.status)) {
    if (!STILL_PAYING.includes(sub.status)) return;
    // Paid twice, e.g. from two tabs: keep the newer one and stop the other, so nobody is charged double
    const other = current.provider_subscription_id
      ? await dodo(`/subscriptions/${encodeURIComponent(current.provider_subscription_id)}`).catch((e) => {
          if (e?.status === 404) return null; // from test mode
          throw e;
        })
      : null;
    if (other && STILL_PAYING.includes(other.status)) {
      const older = new Date(other.created_at) > new Date(sub.created_at) ? sub : other;
      await cancelNow(older.subscription_id);
      console.error('[billing] REFUND NEEDED: double subscription stopped', older.subscription_id);
      if (older === sub) return;
    }
  }

  const { error } = await db.from('subscriptions').upsert({
    user_id: userId,
    email: account.user.email,
    plan,
    status: sub.status,
    paid_until: (sub.status === 'past_due' && graceEnds) || sub.next_billing_date,
    provider_customer_id: sub.customer?.customer_id,
    provider: 'website',
    provider_subscription_id: sub.subscription_id,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
