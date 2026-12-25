'use client';

import { useEffect, useState } from 'react';
import { getCurrentUser, openAuthModal } from '@/lib/auth';

/** Tells visitors that the clothes they see are examples, and how to start with their own. */
export default function SampleNote({ className = '' }) {
  const [visitor, setVisitor] = useState(false);
  useEffect(() => {
    const look = () => setVisitor(!getCurrentUser()?.id);
    look();
    window.addEventListener('capsul_auth_changed', look);
    return () => window.removeEventListener('capsul_auth_changed', look);
  }, []);
  if (!visitor) return null;
  return (
    <div className={`flex items-center gap-3 rounded-2xl bg-brand-50 pl-4 pr-2 py-2 ${className}`}>
      <p className="flex-1 text-sm text-gray-800">These are sample clothes, so you can look around.</p>
      <button type="button" onClick={() => openAuthModal('signup')} className="h-11 px-4 flex-shrink-0 rounded-full text-sm font-semibold text-brand-700 bg-white">
        Add yours
      </button>
    </div>
  );
}
