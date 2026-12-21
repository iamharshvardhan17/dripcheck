'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser, openAuthModal } from '@/lib/auth';
import Navbar from '@/components/Navbar';

// The sign in / sign up flow lives in a popup now. /login keeps old links working.
export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    const enter = () => getCurrentUser() && router.replace('/dashboard');
    enter();
    const t = setTimeout(() => !getCurrentUser() && openAuthModal('login'), 50);
    window.addEventListener('capsul_auth_changed', enter);
    return () => {
      clearTimeout(t);
      window.removeEventListener('capsul_auth_changed', enter);
    };
  }, [router]);

  return (
    <>
      <Navbar />
      <main className="min-h-[60vh] flex items-center justify-center px-6 text-center">
        <div>
          <h1 className="text-2xl font-display font-bold text-gray-900">Sign in to Capsul Space</h1>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="mt-6 h-12 px-8 rounded-full text-base font-semibold text-white bg-brand-600 hover:bg-brand-700"
          >
            Open sign in
          </button>
        </div>
      </main>
    </>
  );
}
