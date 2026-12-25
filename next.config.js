/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

// What pages may load, so a bad script has nowhere to send anything. The dev server needs more, so
// this is for real builds only. 'wasm-unsafe-eval' and data: are for "Try it on".
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://edhyaeulpflazycfgpdq.supabase.co';
if (process.env.NODE_ENV === 'production') {
  securityHeaders.push({
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: ${supabase}`,
      `connect-src 'self' data: blob: ${supabase} ${supabase.replace(/^http/, 'ws')}`,
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  });
}

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Mannequin pictures and the cut-out models are large and rarely change
      { source: '/tryon/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=2592000' }] },
    ];
  },
};

// The phone app (npm run build:app): plain files that the app carries inside it
const appConfig = { env: { CAPSUL_APP: '1' }, output: 'export', trailingSlash: true, images: { unoptimized: true }, poweredByHeader: false };

module.exports = process.env.CAPSUL_APP === '1' ? appConfig : nextConfig;
