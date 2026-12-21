export default function manifest() {
  return {
    id: '/',
    name: 'Capsul Space',
    short_name: 'Capsul Space',
    description: 'Your clothes, outfits and what you wore.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#FFFAF7',
    theme_color: '#c9412f',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
