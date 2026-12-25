'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { useDialog } from '@/lib/useDialog';

/**
 * A panel that slides up from the bottom on phones and sits in the middle on computers.
 * Phones: swipe the top down to close it. `footer` stays in view while the content scrolls.
 */
export default function Sheet({ open, onClose, onBack, title, children, footer, wide = false }) {
  const [shown, setShown] = useState(false); // still sliding out after `open` went false
  const last = useRef(null);
  const box = useDialog(open, onClose);
  const drag = useRef(null);

  if (open) last.current = { title, children, footer, onBack };
  useEffect(() => {
    if (open) {
      setShown(true);
      return undefined;
    }
    const t = setTimeout(() => setShown(false), 200);
    return () => clearTimeout(t);
  }, [open]);

  if (!open && !shown) return null;
  const view = last.current;

  const move = (dy) => {
    if (box.current) box.current.style.transform = dy > 0 ? `translateY(${dy}px)` : '';
  };
  const onDown = (e) => {
    if (e.target.closest('button') || window.matchMedia('(min-width: 640px)').matches) return;
    drag.current = { y: e.clientY, t: e.timeStamp };
    box.current.style.animation = 'none';
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (drag.current) move(e.clientY - drag.current.y);
  };
  const onUp = (e) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    const speed = dy / Math.max(1, e.timeStamp - drag.current.t);
    drag.current = null;
    const el = box.current;
    if (dy > 120 || (dy > 24 && speed > 0.6)) {
      el.style.setProperty('--from', `${Math.max(0, dy)}px`);
      el.style.animation = '';
      el.style.transform = '';
      onClose();
      return;
    }
    el.style.transition = 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1)';
    move(0);
    setTimeout(() => { el.style.transition = ''; }, 210);
  };

  return createPortal(
    <div className={`fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6 ${open ? '' : 'pointer-events-none'}`}>
      <div className={`absolute inset-0 bg-gray-950/45 ${open ? 'animate-fade-in' : 'animate-fade-out'}`} onClick={onClose} aria-hidden="true" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={view.title}
        className={`relative w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[calc(100dvh-env(safe-area-inset-top,0px)-0.75rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col bg-white outline-none rounded-t-[1.75rem] sm:rounded-[1.75rem] overflow-hidden shadow-lift ${
          open ? 'animate-sheet-in sm:animate-pop' : 'animate-sheet-out sm:animate-pop-out'
        }`}
      >
        <div className="flex-shrink-0 touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span className="sm:hidden block mx-auto mt-2.5 h-1 w-9 rounded-full bg-gray-300" aria-hidden="true" />
          <div className="flex items-center gap-1 pl-5 pr-2.5 pt-1.5 sm:pt-3 pb-1.5">
            {view.onBack && (
              <button type="button" onClick={view.onBack} aria-label="Back" className="-ml-3 w-11 h-11 rounded-full flex items-center justify-center text-gray-700 active:bg-gray-100">
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <h2 className="flex-1 min-w-0 truncate font-display text-lg font-bold tracking-tight text-gray-900">{view.title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-900 active:bg-gray-100">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-1 ${view.footer ? 'pb-4' : 'pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]'}`}>{view.children}</div>
        {view.footer && (
          <div className="flex-shrink-0 border-t border-gray-100 bg-white px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">{view.footer}</div>
        )}
      </div>
    </div>,
    document.body
  );
}
