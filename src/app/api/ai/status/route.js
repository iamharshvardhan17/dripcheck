import { NextResponse } from 'next/server';
import { aiConfigured } from '@/lib/server/claude';

export const dynamic = 'force-dynamic';

// Lets the UI show AI hints only when the server has a key. Reveals nothing else.
export function GET() {
  return NextResponse.json({ enabled: aiConfigured() });
}
