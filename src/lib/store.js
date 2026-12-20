import { supabase } from './supabase';
import { getCurrentUser } from './auth';
import { SAMPLE_CLOTHES } from './sampleClothes';

const KEY_PREFIX = 'wardrobe_clothes';
// Visitors get a practice copy of the samples that lasts for this browser tab only
const GUEST_DEMO_KEY = 'wardrobe_guest_demo';

function isGuest() {
  return !getCurrentUser()?.id;
}

/** Each account gets its own local copy so users on one device never see each other's data */
function storageKey() {
  const u = getCurrentUser();
  return u?.id ? `${KEY_PREFIX}_${u.id}` : KEY_PREFIX; // guest key = legacy key
}

function isUuid(id) {
  return typeof id === 'string' && id.length === 36;
}

function toRow(item, userId) {
  return {
    id: item.id,
    user_id: userId,
    name: item.name,
    category: item.category,
    subcategory: item.subcategory,
    color: item.color,
    color_name: item.colorName,
    occasions: item.occasions || [],
    seasons: item.seasons || [],
    image_url: item.imageUrl || '',
    favorite: Boolean(item.favorite),
    times_worn: item.timesWorn || 0,
    date_added: item.dateAdded || new Date().toISOString(),
  };
}

function fromRow(item) {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    subcategory: item.subcategory,
    color: item.color,
    colorName: item.color_name,
    occasions: item.occasions || [],
    seasons: item.seasons || [],
    imageUrl: item.image_url || '',
    favorite: Boolean(item.favorite),
    timesWorn: item.times_worn || 0,
    dateAdded: item.date_added,
  };
}

/** Cloud writes only happen for signed-in users; failures keep the local copy */
function cloud(run) {
  const user = getCurrentUser();
  if (typeof window === 'undefined' || !user?.id) return;
  Promise.resolve(run(user.id))
    .then((res) => {
      if (res?.error) console.warn('Cloud sync issue:', res.error.message);
    })
    .catch((e) => console.warn('Cloud sync failed (will retry on next sync):', e?.message || e));
}

/**
 * Read this account's clothes from local storage
 * @returns {Array}
 */
export function getClothes() {
  if (typeof window === 'undefined') return [];
  if (isGuest()) {
    try {
      const demo = window.sessionStorage.getItem(GUEST_DEMO_KEY);
      const parsed = demo ? JSON.parse(demo) : null;
      return Array.isArray(parsed) ? parsed : SAMPLE_CLOTHES;
    } catch {
      return SAMPLE_CLOTHES;
    }
  }
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error('Failed to read wardrobe from localStorage:', error);
    return [];
  }
}

/**
 * Save clothes array to local storage
 * @param {Array} clothes
 */
export function saveClothes(clothes) {
  if (typeof window === 'undefined') return;
  try {
    if (isGuest()) {
      window.sessionStorage.setItem(GUEST_DEMO_KEY, JSON.stringify(clothes || []));
      return;
    }
    window.localStorage.setItem(storageKey(), JSON.stringify(clothes || []));
  } catch (error) {
    console.error('Failed to save wardrobe to localStorage:', error);
  }
}

/**
 * Pull this user's items from the cloud and merge with local ones.
 * Items that only exist locally (e.g. added as guest or offline) are uploaded.
 * Returns the merged list. Safe to call when signed out or offline.
 */
export async function fetchClothesFromCloud() {
  const user = getCurrentUser();
  const local = getClothes();
  if (!user?.id) return local;

  try {
    const { data, error } = await supabase
      .from('clothes')
      .select('*')
      .eq('user_id', user.id)
      .order('date_added', { ascending: false });

    if (error) {
      console.warn('Cloud fetch issue (using local copy):', error.message);
      return local;
    }

    const remote = (data || []).map(fromRow);
    const remoteIds = new Set(remote.map((r) => r.id));

    // Upload anything that only exists on this device
    const localOnly = local.filter((l) => isUuid(l.id) && !remoteIds.has(l.id));
    if (localOnly.length > 0) {
      const { error: upErr } = await supabase
        .from('clothes')
        .upsert(localOnly.map((l) => toRow(l, user.id)));
      if (upErr) console.warn('Could not upload local items:', upErr.message);
    }

    const merged = [...localOnly, ...remote].sort(
      (a, b) => new Date(b.dateAdded || 0) - new Date(a.dateAdded || 0)
    );
    // Signed out while this was loading: don't leave this account's clothes in the visitor copy
    if (getCurrentUser()?.id !== user.id) return getClothes();
    saveClothes(merged);
    return merged;
  } catch (err) {
    console.warn('Could not sync with cloud (offline?):', err?.message || err);
    return local;
  }
}

/**
 * Add a new clothing item (saved locally, synced to the cloud when signed in)
 * @returns {Array} updated clothes array
 */
export function addCloth(cloth) {
  if (isGuest()) return getClothes(); // adding your own items needs an account
  const newItem = {
    ...cloth,
    favorite: Boolean(cloth.favorite),
    timesWorn: Number.isFinite(cloth.timesWorn) ? cloth.timesWorn : 0,
    dateAdded: cloth.dateAdded || new Date().toISOString(),
  };
  const updated = [newItem, ...getClothes()];
  saveClothes(updated);
  cloud(async (uid) => {
    const res = await supabase.from('clothes').upsert([toRow(newItem, uid)]);
    if (/PLAN_LIMIT/.test(res.error?.message || '')) {
      // The account was already full, e.g. from adding clothes on another phone
      saveClothes(getClothes().filter((c) => c.id !== newItem.id));
      window.dispatchEvent(new CustomEvent('capsul_plan_full'));
    }
    return res;
  });
  return updated;
}

/**
 * Update an existing clothing item by id
 * @returns {Array} updated clothes array
 */
export function updateCloth(id, updates) {
  const updated = getClothes().map((item) => (item.id === id ? { ...item, ...updates } : item));
  saveClothes(updated);

  const map = {
    name: 'name', category: 'category', subcategory: 'subcategory', color: 'color',
    colorName: 'color_name', occasions: 'occasions', seasons: 'seasons',
    imageUrl: 'image_url', favorite: 'favorite', timesWorn: 'times_worn',
  };
  const dbUpdates = {};
  Object.keys(map).forEach((k) => {
    if (updates[k] !== undefined) dbUpdates[map[k]] = updates[k];
  });
  if (Object.keys(dbUpdates).length > 0) {
    cloud((uid) => supabase.from('clothes').update(dbUpdates).eq('id', id).eq('user_id', uid));
  }
  return updated;
}

/**
 * Delete a clothing item by id
 * @returns {Array} updated clothes array
 */
export function deleteCloth(id) {
  const updated = getClothes().filter((item) => item.id !== id);
  saveClothes(updated);
  cloud((uid) => supabase.from('clothes').delete().eq('id', id).eq('user_id', uid));
  import('./tryon').then((m) => m.forgetPiece(id)).catch(() => {}); // its cut-out on this device
  return updated;
}

/**
 * Toggle favorite status of a clothing item
 * @returns {Array} updated clothes array
 */
export function toggleFavorite(id) {
  let newStatus = false;
  const updated = getClothes().map((item) => {
    if (item.id === id) {
      newStatus = !item.favorite;
      return { ...item, favorite: newStatus };
    }
    return item;
  });
  saveClothes(updated);
  cloud((uid) => supabase.from('clothes').update({ favorite: newStatus }).eq('id', id).eq('user_id', uid));
  return updated;
}

/**
 * Increment the wear count of a clothing item
 * @returns {Array} updated clothes array
 */
export function incrementWear(id) {
  let newCount = 1;
  const updated = getClothes().map((item) => {
    if (item.id === id) {
      newCount = (item.timesWorn || 0) + 1;
      return { ...item, timesWorn: newCount };
    }
    return item;
  });
  saveClothes(updated);
  cloud((uid) => supabase.from('clothes').update({ times_worn: newCount }).eq('id', id).eq('user_id', uid));
  return updated;
}

/**
 * Calculate wardrobe statistics
 * @returns {{ total: number, byCategory: Record<string, number>, favorites: number, recentlyAdded: Array }}
 */
export function getStats() {
  const clothes = getClothes();

  const byCategory = {
    tops: 0,
    bottoms: 0,
    shoes: 0,
    accessories: 0,
    outerwear: 0,
    ethnic: 0,
  };

  let favorites = 0;

  clothes.forEach((item) => {
    if (item.category && byCategory[item.category] !== undefined) {
      byCategory[item.category] += 1;
    } else if (item.category) {
      byCategory[item.category] = (byCategory[item.category] || 0) + 1;
    }

    if (item.favorite) {
      favorites += 1;
    }
  });

  // Sort by dateAdded descending to get recent items
  const sortedByRecent = [...clothes].sort((a, b) => {
    const dateA = new Date(a.dateAdded || 0).getTime();
    const dateB = new Date(b.dateAdded || 0).getTime();
    return dateB - dateA;
  });

  return {
    total: clothes.length,
    byCategory,
    favorites,
    recentlyAdded: sortedByRecent.slice(0, 5),
  };
}
