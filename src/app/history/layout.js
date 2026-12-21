import AuthGate from '@/components/AuthGate';

export const metadata = { title: 'What I Wore', robots: { index: false } };

export default function Layout({ children }) {
  return <AuthGate>{children}</AuthGate>;
}
