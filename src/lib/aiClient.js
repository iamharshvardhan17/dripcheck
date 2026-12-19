'use client';

import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabase';

/** Posts to an /api/ai route with the user's sign-in token. Returns { ok, status, data }. */
async function postAI(path, payload) {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { ok: false, status: 401, data: null };

    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data: body };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

let enabledPromise = null;

/** Resolves to true when the server has AI switched on. Checked once per page load. */
export function aiEnabled() {
  if (!enabledPromise) {
    enabledPromise = fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => Boolean(d.enabled))
      .catch(() => false);
  }
  return enabledPromise;
}

/** Reads a clothing photo (JPEG/PNG/WebP data URL) and returns suggested form values. */
export function aiTagPhoto(imageDataUrl) {
  return postAI('/api/ai/tag-photo', { image: imageDataUrl });
}

/**
 * Asks the AI stylist for outfits. On success returns { ok: true, outfits, tip }, where each
 * outfit has the same shape as the rule-based engine's, so the page renders both the same way.
 */
export async function aiSuggestOutfits(clothes, { occasion, season, note }) {
  const slim = clothes.map(({ id, name, category, subcategory, colorName, occasions, seasons, timesWorn, favorite, lastWornDays }) => ({
    id, name, category, subcategory, colorName, occasions, seasons, timesWorn, favorite, lastWornDays,
  }));
  const res = await postAI('/api/ai/outfit', { clothes: slim, occasion, season, note });
  if (!res.ok || !Array.isArray(res.data?.outfits)) return { ok: false, status: res.status };

  const byId = new Map(clothes.map((c) => [String(c.id), c]));
  const outfits = res.data.outfits
    .map((o) => toOutfit(o.itemIds.map((id) => byId.get(id)).filter(Boolean), o))
    .filter(Boolean);

  return { ok: true, outfits, tip: res.data.tip || '' };
}

function toOutfit(items, { reason, score }) {
  const pick = (cat) => items.find((i) => i.category === cat) || null;
  const ethnic = pick('ethnic');
  const top = ethnic ? null : pick('tops');
  const bottom = ethnic ? null : pick('bottoms');
  if (!ethnic && !(top && bottom)) return null; // not a complete outfit

  return {
    id: uuidv4(),
    ethnic,
    top,
    bottom,
    shoes: pick('shoes'),
    outerwear: pick('outerwear'),
    accessories: items.filter((i) => i.category === 'accessories').slice(0, 2),
    score,
    reason,
    source: 'ai',
  };
}
