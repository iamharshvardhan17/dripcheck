// Server-only checks that run before any AI call: signed-in user, body size, rate limit.
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { aiConfigured } from './claude';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://edhyaeulpflazycfgpdq.supabase.co';
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_3cTKC6sjiBz8VwjmO_i58g_4gPwOcCM';

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Best effort: each server instance keeps its own counts, so this slows abuse
// rather than enforcing an exact quota.
const hits = new Map();
const WINDOW_MS = 10 * 60 * 1000;

function overLimit(key, limit) {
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

const fail = (status, error) => NextResponse.json({ error }, { status });

/**
 * Returns { user, body } when the request may use AI, or { response } to send back as-is.
 */
export async function guardAIRequest(req, { route, maxBytes, limit }) {
  if (!aiConfigured()) return { response: fail(503, 'ai_unavailable') };

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return { response: fail(401, 'sign_in_required') };

  const length = Number(req.headers.get('content-length') || 0);
  if (length > maxBytes) return { response: fail(413, 'too_large') };

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return { response: fail(401, 'sign_in_required') };

  if (overLimit(`${route}:${data.user.id}`, limit)) return { response: fail(429, 'too_many_requests') };

  let raw;
  try {
    raw = await req.text();
  } catch {
    return { response: fail(400, 'bad_request') };
  }
  if (raw.length > maxBytes) return { response: fail(413, 'too_large') };

  try {
    return { user: data.user, body: JSON.parse(raw) };
  } catch {
    return { response: fail(400, 'bad_request') };
  }
}
