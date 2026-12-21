'use client';

import { useEffect, useRef } from 'react';

const open = []; // popups that are open now; only the top one listens to the keyboard
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="file"]), select, textarea, [tabindex="0"]';

/**
 * Makes a popup behave: Escape closes it, Tab stays inside, the page behind doesn't scroll, and
 * focus goes back to where it was. Put the returned ref (and tabIndex={-1}) on the popup's box.
 */
export function useDialog(isOpen, onClose) {
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;
    const me = {};
    open.push(me);
    const opener = document.activeElement;
    document.body.style.overflow = 'hidden';
    box.current?.focus({ preventScroll: true });

    const onKey = (e) => {
      if (open[open.length - 1] !== me) return;
      if (e.key === 'Escape') {
        close.current?.();
        return;
      }
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      const outside = !box.current.contains(at) || at === box.current;
      if (e.shiftKey ? outside || at === first : outside || at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      open.splice(open.indexOf(me), 1);
      if (!open.length) document.body.style.overflow = '';
      opener?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  return box;
}
