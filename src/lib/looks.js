'use client';

import { v4 as uuidv4 } from 'uuid';
import { getCurrentUser } from './auth';

// Outfits people put together themselves. Signed-in users keep them on this device;
// visitors keep them for this browser tab only, like their practice wardrobe.
const MAX_LOOKS = 50;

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
  storage()?.setItem(key(), JSON.stringify(looks.slice(0, MAX_LOOKS)));
  return looks.slice(0, MAX_LOOKS);
}

export function saveLook(itemIds) {
  const look = { id: uuidv4(), itemIds, createdAt: new Date().toISOString() };
  return write([look, ...getLooks()]);
}

export function deleteLook(id) {
  return write(getLooks().filter((look) => look.id !== id));
}
