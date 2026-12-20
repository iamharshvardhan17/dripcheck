// Server-only checks that run before any AI call: signed-in user, paid plan, body size, rate limit.
import { NextResponse } from 'next/server';
import { hasFinder } from '../plans';
import { aiConfigured } from './claude';
import { overLimit, signedIn } from './session';

const fail = (status, error) => NextResponse.json({ error }, { status });

/**
 * Returns { user, body } when the request may use AI, or { response } to send back as-is.
 */
export async function guardAIRequest(req, { route, maxBytes, limit }) {
  if (!aiConfigured()) return { response: fail(503, 'ai_unavailable') };

  const length = Number(req.headers.get('content-length') || 0);
  if (length > maxBytes) return { response: fail(413, 'too_large') };

  const session = await signedIn(req);
  if (!session) return { response: fail(401, 'sign_in_required') };

  // AI costs money on every call, so only Pro and Family get past here
  const { data: plan, error } = await session.db.rpc('my_plan');
  if (error || !hasFinder(plan)) return { response: fail(402, 'plan_required') };

  if (overLimit(`${route}:${session.user.id}`, limit)) return { response: fail(429, 'too_many_requests') };

  let raw;
  try {
    raw = await req.text();
  } catch {
    return { response: fail(400, 'bad_request') };
  }
  if (raw.length > maxBytes) return { response: fail(413, 'too_large') };

  try {
    return { user: session.user, body: JSON.parse(raw) };
  } catch {
    return { response: fail(400, 'bad_request') };
  }
}
