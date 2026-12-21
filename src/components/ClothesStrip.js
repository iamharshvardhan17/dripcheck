'use client';

import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const SPEED = 28; // px per second while flowing on its own
const RESUME_AFTER = 1800; // ms after the last touch, drag or arrow tap
const COPIES = 3; // the middle copy is "home"; the outer copies let it loop both ways

/**
 * One row of clothes that flows on its own and can be swiped (touch), dragged (mouse),
 * scrolled (trackpad) or stepped with the arrows, in both directions, without ever ending.
 */
export default function ClothesStrip({ items }) {
  const scrollerRef = useRef(null);
  const s = useRef({
    pos: 0, // where we want scrollLeft to be (float, so slow speeds still move)
    expected: -1, // the last scrollLeft we set; anything else came from the user
    width: 0, // width of one copy of the list
    pausedUntil: 0,
    hovering: false,
    touching: false,
    drag: null,
    glide: null,
    reduced: false,
  });

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return undefined;
    const st = s.current;
    st.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Keep the position inside the middle copy; jumping by one copy width looks identical.
    const wrap = () => {
      const w = st.width;
      if (w <= 0) return;
      let shift = 0;
      if (st.pos < w) shift = w;
      else if (st.pos >= 2 * w) shift = -w;
      if (shift) {
        st.pos += shift;
        if (st.glide) {
          st.glide.from += shift;
          st.glide.to += shift;
        }
      }
    };
    const apply = () => {
      wrap();
      el.scrollLeft = st.pos;
      st.expected = el.scrollLeft;
    };

    const measure = () => {
      const first = el.firstElementChild;
      const w = first ? first.getBoundingClientRect().width : 0;
      if (w > 0 && Math.abs(w - st.width) > 1) {
        const offset = st.width > 0 ? (st.pos - st.width) % st.width : 0;
        st.width = w;
        st.pos = w + Math.max(0, offset);
        apply();
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);

    let raf = 0;
    let last = 0;
    const tick = (t) => {
      const dt = last ? Math.min(64, t - last) : 0;
      last = t;
      if (st.width > 0) {
        if (st.glide) {
          const p = Math.min(1, (t - st.glide.t0) / st.glide.duration);
          const eased = 1 - (1 - p) ** 3;
          st.pos = st.glide.from + (st.glide.to - st.glide.from) * eased;
          if (p >= 1) st.glide = null;
          apply();
        } else if (!st.reduced && !st.drag && !st.hovering && !st.touching && t > st.pausedUntil) {
          st.pos += (SPEED * dt) / 1000;
          apply();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const hold = () => {
      st.pausedUntil = performance.now() + RESUME_AFTER;
    };

    // Native scrolling (finger swipe, trackpad, momentum) shows up here.
    const onScroll = () => {
      if (Math.abs(el.scrollLeft - st.expected) <= 2) return; // our own movement
      st.glide = null;
      st.pos = el.scrollLeft;
      hold();
      const before = st.pos;
      wrap();
      if (st.pos !== before) {
        el.scrollLeft = st.pos;
      }
      st.expected = el.scrollLeft;
    };

    const onTouchStart = () => {
      st.touching = true;
      st.glide = null;
      hold();
    };
    const onTouchEnd = () => {
      st.touching = false;
      hold();
    };

    // Mouse: drag to move. Touch uses native scrolling instead, which feels better on phones.
    const onPointerDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      st.glide = null;
      st.drag = { x: e.clientX, start: st.pos, moved: false };
      el.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e) => {
      if (!st.drag) return;
      const dx = e.clientX - st.drag.x;
      if (Math.abs(dx) > 3) st.drag.moved = true;
      st.pos = st.drag.start - dx;
      // keep dragging smooth across the loop point
      const before = st.pos;
      wrap();
      st.drag.start += st.pos - before;
      el.scrollLeft = st.pos;
      st.expected = el.scrollLeft;
      hold();
    };
    const onPointerUp = (e) => {
      if (!st.drag) return;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      st.drag = null;
      hold();
    };
    const onEnter = (e) => {
      if (e.pointerType === 'mouse') st.hovering = true;
    };
    const onLeave = () => {
      st.hovering = false;
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [items]);

  const step = (direction) => {
    const st = s.current;
    const el = scrollerRef.current;
    if (!el || st.width <= 0) return;
    const distance = Math.max(160, el.clientWidth * 0.7);
    st.glide = { from: st.pos, to: st.pos + direction * distance, t0: performance.now(), duration: 450 };
    st.pausedUntil = performance.now() + 450 + RESUME_AFTER;
  };

  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        className="flex overflow-x-auto no-scrollbar overscroll-x-contain cursor-grab active:cursor-grabbing select-none [touch-action:pan-x_pan-y]"
      >
        {Array.from({ length: COPIES }, (_, copy) => (
          <ul key={copy} aria-hidden={copy !== 1 || undefined} className="flex flex-shrink-0">
            {items.map((item) => (
              <li key={`${item.id}-${copy}`} className="w-36 sm:w-44 pr-4 flex-shrink-0">
                <div className="aspect-[4/5] rounded-2xl overflow-hidden bg-gray-100 shadow-soft">
                  <img
                    src={item.thumb}
                    alt={copy === 1 ? item.name : ''}
                    loading="lazy"
                    draggable="false"
                    className="w-full h-full object-cover pointer-events-none"
                  />
                </div>
                <p className="mt-2 text-xs font-medium text-gray-700 truncate">{item.name}</p>
                <p className="text-[11px] text-gray-500 capitalize">{item.subcategory}</p>
              </li>
            ))}
          </ul>
        ))}
      </div>

      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-28 bg-gradient-to-r from-white to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-28 bg-gradient-to-l from-white to-transparent" />

      <button
        type="button"
        onClick={() => step(-1)}
        aria-label="Show previous clothes"
        className="absolute left-2 sm:left-4 top-[38%] -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 shadow-lift border border-gray-100 text-gray-700 hover:text-brand-600 flex items-center justify-center active:scale-95"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={() => step(1)}
        aria-label="Show more clothes"
        className="absolute right-2 sm:right-4 top-[38%] -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 shadow-lift border border-gray-100 text-gray-700 hover:text-brand-600 flex items-center justify-center active:scale-95"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}
