import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import LegalLinks from '@/components/LegalLinks';
import Notice from '@/components/Notice';
import PlansModal from '@/components/PlansModal';
import VisitCounter from '@/components/VisitCounter';
import { SITE } from '@/lib/site';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const display = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['600', '700', '800'],
  display: 'swap',
});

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
  themeColor: '#c9412f',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body className="font-sans antialiased min-h-screen text-gray-900 bg-[#FFFAF7]">
        {children}
        <LegalLinks />
        <PlansModal />
        <Notice />
        <VisitCounter />
      </body>
    </html>
  );
}
