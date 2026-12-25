import localFont from 'next/font/local';
import './globals.css';
import LegalLinks from '@/components/LegalLinks';
import AddFlow from '@/components/AddFlow';
import AppStart from '@/components/AppStart';
import Notice from '@/components/Notice';
import PlansModal from '@/components/PlansModal';
import VisitCounter from '@/components/VisitCounter';
import { SITE } from '@/lib/site';

// The fonts are part of the project, so a build never has to wait for another server
const inter = localFont({ src: '../fonts/inter.woff2', variable: '--font-inter', weight: '100 900', display: 'swap' });
const display = localFont({ src: '../fonts/plus-jakarta-sans.woff2', variable: '--font-display', weight: '200 800', display: 'swap' });

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Capsul Space: your wardrobe and outfit planner', template: '%s | Capsul Space' },
  description: 'Put your clothes on your phone, make outfits and try them on a mannequin. Start free with 10 clothes.',
  alternates: { canonical: './' },
  openGraph: { type: 'website', siteName: 'Capsul Space', url: './' },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, title: 'Capsul Space', statusBarStyle: 'default' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body className="font-sans antialiased min-h-screen text-gray-900 bg-white">
        {children}
        <LegalLinks />
        <AddFlow />
        <PlansModal />
        <Notice />
        <VisitCounter />
        <AppStart />
      </body>
    </html>
  );
}
