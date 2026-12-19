'use client';

import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { getCurrentUser, openAuthModal } from '@/lib/auth';

// Parts of the page a visitor can always use (navigation and the sign-in popup)
const ALWAYS_ALLOWED = 'header, nav[aria-label="Main"], [role="dialog"], [data-guest-ok]';
// Anything that "does" something on the page
const ACTIONS = 'button, input, select, textarea, label, [role="button"], [contenteditable="true"]';

/**
 * Visitors can browse the page freely. The moment they try to use it
 * (tap a button, type, pick an option) the sign up popup opens instead.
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

  useEffect(() => {
    if (user) return;

    const block = (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el || el.closest(ALWAYS_ALLOWED)) return;
      if (!el.closest(ACTIONS)) return; // plain text / links stay usable
      if (getCurrentUser()) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'click' || e.type === 'keydown') openAuthModal('signup');
    };
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === ' ') block(e);
    };

    // Capture phase so we run before the page's own handlers
    document.addEventListener('pointerdown', block, true);
    document.addEventListener('click', block, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', block, true);
      document.removeEventListener('click', block, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [user]);

  return (
    <>
      {children}

      {/* Gentle, non-blocking hint for visitors */}
      {mounted && !user && (
        <div
          data-guest-ok
          className="fixed inset-x-0 z-30 px-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 flex justify-center pointer-events-none"
        >
          <div className="pointer-events-auto flex items-center gap-3 pl-4 pr-1.5 py-1.5 rounded-full bg-gray-900 text-white shadow-lift max-w-md w-full sm:w-auto">
            <Sparkles className="w-4 h-4 text-brand-300 flex-shrink-0" />
            <span className="text-sm flex-1">You&apos;re looking around. Sign up to start using it.</span>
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
