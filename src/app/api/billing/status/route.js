import { NextResponse } from 'next/server';
import { billingReady } from '@/lib/server/dodo';

export const dynamic = 'force-dynamic';

// Lets the screens know whether paying is open. Reveals nothing else.
export function GET() {
  return NextResponse.json({ open: billingReady() });
}
