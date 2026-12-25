'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

/**
 * Messages for the whole app: short ones at the bottom that go away by themselves (see toast.js),
 * and important ones at the top that stay until they are closed.
 */
export default function Notice() {
  const [text, setText] = useState('');
  const [short, setShort] = useState(null); // { text, action, id }

  useEffect(() => {
    const onNotice = (e) => setText(e.detail);
    const onToast = (e) => setShort({ ...e.detail, id: Date.now() });
    window.addEventListener('capsul_notice', onNotice);
    window.addEventListener('capsul_toast', onToast);
    return () => {
      window.removeEventListener('capsul_notice', onNotice);
      window.removeEventListener('capsul_toast', onToast);
    };
  }, []);

  useEffect(() => {
    if (!short) return undefined;
    const t = setTimeout(() => setShort(null), short.action ? 5000 : 2600);
    return () => clearTimeout(t);
  }, [short]);

  return (
    <>
      <div role="alert" className="fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-[90] flex justify-center px-4 pointer-events-none">
        {text && (
          <div className="pointer-events-auto flex items-start gap-1 max-w-md rounded-2xl bg-gray-900 text-white shadow-lift pl-4 pr-1 py-1 animate-slide-up">
            <p className="py-2.5 text-sm">{text}</p>
            <button type="button" onClick={() => setText('')} aria-label="Close message" className="w-11 h-11 flex-shrink-0 rounded-full flex items-center justify-center text-gray-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
      <div role="status" className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:bottom-8 z-[90] flex justify-center px-4 pointer-events-none">
        {short && (
          <div key={short.id} className="pointer-events-auto flex items-center gap-1 min-h-[2.75rem] rounded-full bg-gray-900 text-white text-sm font-medium shadow-lift px-5 animate-slide-up">
            <span className="py-2.5">{short.text}</span>
            {short.action && (
              <button
                type="button"
                onClick={() => {
                  setShort(null);
                  short.action.run();
                }}
                className="-mr-3 h-11 px-3 font-semibold text-brand-300"
              >
                {short.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
