'use client';

import { supabase } from './supabase';
import { serverUrl } from './nativeApp';

/** Posts JSON to one of our own routes with the user's sign-in token. Returns { ok, status, data }. */
export async function postAsUser(path, payload = {}) {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { ok: false, status: 401, data: null };

    const res = await fetch(serverUrl(path), {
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
