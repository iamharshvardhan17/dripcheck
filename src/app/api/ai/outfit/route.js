import { NextResponse } from 'next/server';
import { guardAIRequest } from '@/lib/server/aiGuard';
import { askClaudeJSON, aiErrorResponse } from '@/lib/server/claude';
import { OUTFIT_SCHEMA, OUTFIT_SYSTEM, buildOutfitRequest, readOutfitResult } from '@/lib/server/stylist';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req) {
  const guard = await guardAIRequest(req, { route: 'outfit', maxBytes: 200_000, limit: 15 });
  if (guard.response) return guard.response;

  const request = buildOutfitRequest(guard.body || {});
  if (!request) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  if (request.count === 0) return NextResponse.json({ outfits: [], tip: '' });

  try {
    const raw = await askClaudeJSON({
      system: OUTFIT_SYSTEM,
      effort: 'medium',
      schema: OUTFIT_SCHEMA,
      content: request.text,
    });
    return NextResponse.json(readOutfitResult(raw, request.idMap));
  } catch (err) {
    const { status, error } = aiErrorResponse(err);
    if (status >= 500) console.error('[ai/outfit]', err?.message || err);
    return NextResponse.json({ error }, { status });
  }
}
