import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import PlansModal from '@/components/PlansModal';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const display = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['600', '700', '800'],
  display: 'swap',
});

export const metadata = {
  title: 'Capsul Space — Your Smart Wardrobe Sanctuary',
  description: 'Curate your wardrobe, discover personalized outfit combinations, and master capsule dressing.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#dc4a35',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body className="font-sans antialiased min-h-screen text-gray-900 bg-[#FFFAF7]">
        {children}
        <PlansModal />
      </body>
    </html>
  );
}
