import { NextResponse } from 'next/server';
import { guardAIRequest } from '@/lib/server/aiGuard';
import { askClaudeJSON, aiErrorResponse } from '@/lib/server/claude';
import { TAG_SCHEMA, TAG_SYSTEM, tagRequestContent, cleanTags } from '@/lib/server/stylist';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req) {
  const guard = await guardAIRequest(req, { route: 'tag-photo', maxBytes: 1_500_000, limit: 30 });
  if (guard.response) return guard.response;

  const content = tagRequestContent(guard.body?.image);
  if (!content) return NextResponse.json({ error: 'bad_image' }, { status: 400 });

  try {
    const raw = await askClaudeJSON({ system: TAG_SYSTEM, effort: 'low', schema: TAG_SCHEMA, content });
    return NextResponse.json(cleanTags(raw));
  } catch (err) {
    const { status, error } = aiErrorResponse(err);
    if (status >= 500) console.error('[ai/tag-photo]', err?.message || err);
    return NextResponse.json({ error }, { status });
  }
}
