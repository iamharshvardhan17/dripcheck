import AuthGate from '@/components/AuthGate';

export default function Layout({ children }) {
  return <AuthGate>{children}</AuthGate>;
}
