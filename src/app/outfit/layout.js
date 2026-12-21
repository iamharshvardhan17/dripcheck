import AuthGate from '@/components/AuthGate';

export const metadata = { title: 'Outfit Picker', robots: { index: false } };

export default function Layout({ children }) {
  return <AuthGate>{children}</AuthGate>;
}
