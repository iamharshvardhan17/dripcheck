'use client';

import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getCurrentUser, openAuthModal } from '@/lib/auth';

/**
 * Locks a page for signed-out visitors: they can see it blurred,
 * but cannot use it until they sign in or sign up (popup opens automatically).
 */
export default function AuthGate({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    let alive = true;
    setUser(getCurrentUser());

    // Wait for Supabase to finish restoring / completing a Google sign-in
    const finish = () => {
      if (!alive) return;
      setUser(getCurrentUser());
      setReady(true);
    };
    supabase.auth.getSession().then(() => setTimeout(finish, 150)).catch(finish);

    const onAuth = (e) => setUser(e?.detail ?? getCurrentUser());
    window.addEventListener('capsul_auth_changed', onAuth);
    return () => {
      alive = false;
      window.removeEventListener('capsul_auth_changed', onAuth);
    };
  }, []);

  const locked = ready && !user;

  // Pop the sign in window as soon as a visitor lands on a locked page
  useEffect(() => {
    if (locked) {
      const t = setTimeout(() => openAuthModal('login'), 300);
      return () => clearTimeout(t);
    }
  }, [locked]);

  return (
    <>
      {children}

      {(!ready || locked) && (
        <div
          className="fixed inset-x-0 bottom-0 top-16 z-30 flex items-center justify-center px-6 bg-white/60 backdrop-blur-md"
          aria-live="polite"
        >
          {locked && (
            <div className="w-full max-w-sm text-center bg-white rounded-3xl shadow-lift border border-gray-100 p-7">
              <div className="mx-auto w-12 h-12 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-display font-bold text-gray-900">Sign in to continue</h2>
              <p className="text-sm text-gray-600 mt-2">
                Create a free account or sign in to build your wardrobe and get outfit ideas.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="mt-6 w-full h-12 rounded-xl text-base font-semibold text-white bg-brand-600 hover:bg-brand-700"
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="mt-2 w-full h-12 rounded-xl text-base font-semibold text-gray-700 hover:bg-gray-50"
              >
                I already have an account
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
