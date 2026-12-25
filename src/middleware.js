import { NextResponse } from 'next/server';

// The Android and iPhone app runs its pages from the phone itself, at these addresses,
// and calls our server from there. Only these may call it from another address.
const APP_ORIGINS = ['https://localhost', 'capacitor://localhost'];

export function middleware(req) {
  const origin = req.headers.get('origin');
  if (!APP_ORIGINS.includes(origin)) return NextResponse.next();
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (req.method === 'OPTIONS') return new NextResponse(null, { status: 204, headers });
  const res = NextResponse.next();
  Object.entries(headers).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

// The payment webhook is called by Dodo's servers, never by the app
export const config = { matcher: ['/api/billing/(checkout|portal|status|sync|store-sync)', '/api/account/:path*', '/api/ai/:path*'] };
