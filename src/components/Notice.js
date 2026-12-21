'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

/** A short message at the top of the screen, for example when something could not be saved. */
export default function Notice() {
  const [text, setText] = useState('');

  useEffect(() => {
    const show = (e) => setText(e.detail);
    window.addEventListener('capsul_notice', show);
    return () => window.removeEventListener('capsul_notice', show);
  }, []);

  return (
    <div role="status" className="fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-[90] flex justify-center px-4 pointer-events-none">
      {text && (
        <div className="pointer-events-auto flex items-start gap-2 max-w-md rounded-2xl bg-gray-900 text-white shadow-lift pl-4 pr-1.5 py-1.5">
          <p className="py-2 text-sm">{text}</p>
          <button type="button" onClick={() => setText('')} aria-label="Close message" className="w-10 h-10 flex-shrink-0 rounded-full flex items-center justify-center text-gray-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
