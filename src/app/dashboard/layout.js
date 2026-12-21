import AuthGate from '@/components/AuthGate';

export const metadata = { title: 'Home', robots: { index: false } };

export default function Layout({ children }) {
  return <AuthGate>{children}</AuthGate>;
}
