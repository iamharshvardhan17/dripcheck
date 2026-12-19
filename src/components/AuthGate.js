'use client';

import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { getCurrentUser, openAuthModal } from '@/lib/auth';

/**
 * Visitors can use the app on a sample wardrobe without an account.
 * Only adding their own clothes or photos asks them to sign up (see requireAuth).
 * This shows a small, non-blocking hint while they look around.
 */
export default function AuthGate({ children }) {
  const [user, setUser] = useState(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setUser(getCurrentUser());
    const onAuth = (e) => setUser(e?.detail ?? getCurrentUser());
    window.addEventListener('capsul_auth_changed', onAuth);
    return () => window.removeEventListener('capsul_auth_changed', onAuth);
  }, []);

  return (
    <>
      {children}

      {mounted && !user && (
        <div className="fixed inset-x-0 z-30 pl-4 pr-20 sm:px-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 pl-4 pr-1.5 py-1.5 rounded-full bg-gray-900 text-white shadow-lift max-w-md w-full sm:w-auto">
            <Sparkles className="w-4 h-4 text-brand-300 flex-shrink-0" />
            <span className="text-sm flex-1">Sample wardrobe. Sign up to add yours.</span>
            <button
              type="button"
              onClick={() => openAuthModal('signup')}
              className="h-9 px-4 rounded-full text-sm font-semibold bg-brand-600 hover:bg-brand-500 flex-shrink-0"
            >
              Sign Up
            </button>
          </div>
        </div>
      )}
    </>
  );
}
