import AuthGate from '@/components/AuthGate';

export const metadata = { title: 'My Wardrobe', robots: { index: false } };

export default function Layout({ children }) {
  return <AuthGate>{children}</AuthGate>;
}
