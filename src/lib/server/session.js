// Server-only: who is calling, and what they are allowed to read.
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://edhyaeulpflazycfgpdq.supabase.co';
const publicKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_3cTKC6sjiBz8VwjmO_i58g_4gPwOcCM';
const auth = { persistSession: false, autoRefreshToken: false };

const supabase = createClient(url, publicKey, { auth });

/** { user, db } for a valid sign-in token, or null. `db` can only see that user's own rows. */
export async function signedIn(req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  const db = createClient(url, publicKey, { auth, global: { headers: { Authorization: `Bearer ${token}` } } });
  return { user: data.user, db };
}

/** Full database access: only for saving plans and deleting an account. */
export function adminDb() {
  return createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth });
}

// Best effort: each server instance keeps its own counts, so this slows abuse
// rather than enforcing an exact quota.
const hits = new Map();
const WINDOW_MS = 10 * 60 * 1000;

export function overLimit(key, limit) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}
