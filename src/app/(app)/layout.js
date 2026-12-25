import Navbar from '@/components/Navbar';

/** The frame around every screen of the app. It stays in place while the screens change. */
export default function AppLayout({ children }) {
  return (
    <div className="min-h-dvh flex flex-col">
      <Navbar />
      {children}
    </div>
  );
}
