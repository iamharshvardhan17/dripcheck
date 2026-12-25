'use client';

import { useEffect, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { getCurrentUser } from './auth';

// Outfits people put together themselves. Signed-in users keep them on this device;
// visitors keep them for this browser tab only, like their practice wardrobe.
const CHANGED = 'capsul_looks_changed';
export const MAX_LOOKS = 50;

function storage() {
  if (typeof window === 'undefined') return null;
  return getCurrentUser()?.id ? window.localStorage : window.sessionStorage;
}

function key() {
  const id = getCurrentUser()?.id;
  return id ? `capsul_looks_${id}` : 'capsul_looks_guest';
}

export function getLooks() {
  try {
    const looks = JSON.parse(storage()?.getItem(key()) || '[]');
    return Array.isArray(looks) ? looks : [];
  } catch {
    return [];
  }
}

function write(looks) {
  try {
    storage()?.setItem(key(), JSON.stringify(looks));
  } catch {
    return getLooks(); // no room on this device: show what is really saved
  }
  window.dispatchEvent(new CustomEvent(CHANGED));
  return looks;
}

export function saveLook(itemIds) {
  const look = { id: uuidv4(), itemIds, createdAt: new Date().toISOString() };
  return write([look, ...getLooks()]);
}

export function deleteLook(id) {
  return write(getLooks().filter((look) => look.id !== id));
}

/** Tells whether two sets of clothes are the same look, whatever the order. */
export const lookKey = (ids) => ids.map(String).sort().join('|');

/** React hook: this person's saved looks, always up to date. */
export function useLooks() {
  const [looks, setLooks] = useState([]);
  useEffect(() => {
    const read = () => setLooks(getLooks());
    read();
    window.addEventListener(CHANGED, read);
    window.addEventListener('capsul_auth_changed', read);
    return () => {
      window.removeEventListener(CHANGED, read);
      window.removeEventListener('capsul_auth_changed', read);
    };
  }, []);
  return looks;
}
