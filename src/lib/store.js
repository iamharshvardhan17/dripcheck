import { supabase } from './supabase';
import { getCurrentUser, needSession } from './auth';
import { SAMPLE_CLOTHES } from './sampleClothes';
import { clothesLimit } from './plans';
import { isDataUrl, photoFromRow, photoToRow, removePhotos, uploadPhoto, withLinks } from './photos';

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

/*
 * Every change is made on this device first and then sent to the cloud. Until the cloud has it,
 * the item carries a note, so nothing is lost offline and it is sent again on the next sync:
 *   _saved    the cloud has this item (missing = it still has to be added)
 *   _changed  which fields the cloud doesn't have yet
 *   _rev      goes up with every change, so a change made during a save isn't forgotten
 *   _upload   its new photo is in storage already, but we never heard back about the item itself
 *   _full     the plan had no room for it. It stays on this device and is sent when there is room
 * Ids of items deleted here are kept in a small list until the cloud has deleted them too.
 */
const COLUMNS = {
  name: 'name', category: 'category', subcategory: 'subcategory', color: 'color',
  colorName: 'color_name', occasions: 'occasions', seasons: 'seasons',
  imageUrl: 'image_url', favorite: 'favorite', timesWorn: 'times_worn',
};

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
    image_url: photoToRow(item),
    favorite: Boolean(item.favorite),
    times_worn: item.timesWorn || 0,
    date_added: item.dateAdded || new Date().toISOString(),
  };
}

function fromRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    subcategory: row.subcategory,
    color: row.color,
    colorName: row.color_name,
    occasions: row.occasions || [],
    seasons: row.seasons || [],
    ...photoFromRow(row.image_url),
    favorite: Boolean(row.favorite),
    timesWorn: row.times_worn || 0,
    dateAdded: row.date_added,
    _saved: true,
  };
}

/* ---------- on this device ---------- */

// The list in use. Storage can be full or blocked, so the screens never depend on it.
let memory = { key: null, list: [] };

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== memory.key) return;
    memory = { key: null, list: [] }; // changed in another tab
    tellScreens();
  });
  window.addEventListener('online', () => push());
}

/**
 * This account's clothes, as known on this device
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
  const key = storageKey();
  if (memory.key === key) return memory.list;
  let list = [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || '[]');
    if (Array.isArray(parsed)) list = parsed;
  } catch (error) {
    console.error('Failed to read wardrobe from localStorage:', error);
  }
  memory = { key, list };
  return list;
}

/** Every screen that shows clothes listens for this (see useClothes). */
const tellScreens = () => window.dispatchEvent(new CustomEvent('capsul_clothes_changed'));

/** Keeps the list for the next visit too */
export function saveClothes(clothes) {
  if (typeof window === 'undefined') return;
  keepList(clothes);
  tellScreens();
}

function keepList(clothes) {
  const list = clothes || [];
  if (isGuest()) {
    try {
      window.sessionStorage.setItem(GUEST_DEMO_KEY, JSON.stringify(list));
    } catch {
      // Only a practice copy
    }
    return;
  }
  const key = storageKey();
  memory = { key, list };
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Full: photos that are safe in the cloud don't need a copy here
    const light = list.map((i) => (i._saved && !i._changed && isDataUrl(i.imageUrl) ? { ...i, imageUrl: '' } : i));
    try {
      window.localStorage.setItem(key, JSON.stringify(light));
    } catch (error) {
      console.warn('This device has no room to keep a copy:', error?.message || error);
      if (light.some(waiting)) notice('Your phone is out of space. Keep this page open until you are online, or your last changes can be lost.');
    }
  }
}

const notice = (text) => window.dispatchEvent(new CustomEvent('capsul_notice', { detail: text }));

let deletedMemory = { key: null, list: [] }; // for when the device has no room
const deletedKey = () => `${storageKey()}_deleted`;

function getDeleted() {
  if (deletedMemory.key === deletedKey()) return deletedMemory.list;
  try {
    const list = JSON.parse(window.localStorage.getItem(deletedKey()) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function setDeleted(list) {
  deletedMemory = { key: null, list: [] };
  try {
    if (list.length) window.localStorage.setItem(deletedKey(), JSON.stringify(list));
    else window.localStorage.removeItem(deletedKey());
  } catch {
    deletedMemory = { key: deletedKey(), list };
  }
}

/* ---------- to and from the cloud ---------- */

const waiting = (item) => isUuid(item.id) && !item._full && (!item._saved || item._changed?.length > 0);

/** Marks what was sent as done, unless the item changed again in the meantime. */
function settle(id, rev, extra) {
  saveClothes(getClothes().map((i) => {
    if (i.id !== id) return i;
    const same = (i._rev || 0) === rev;
    const next = { ...i, _saved: true };
    // A photo picked while the last one was uploading must not be replaced by it
    if (extra && (same || i.imageUrl === extra.from)) Object.assign(next, extra.fields);
    if (same) {
      delete next._changed;
      delete next._upload;
      delete next.oldPhoto;
    }
    return next;
  }));
}

const patch = (id, fields) => saveClothes(getClothes().map((i) => (i.id === id ? { ...i, ...fields } : i)));

async function sendItem(uid, item) {
  let current = item;
  let extra = null;
  if (isDataUrl(item.imageUrl) && !item.photo) {
    const fields = item._upload || (await uploadPhoto(uid, item));
    if (fields) {
      current = { ...item, ...fields };
      extra = { from: item.imageUrl, fields };
      const now = getClothes().find((c) => c.id === item.id);
      if (now?.imageUrl === item.imageUrl) patch(item.id, { _upload: fields });
    }
  }
  const row = toRow(current, uid);
  let res;
  if (item._saved) {
    const part = Object.fromEntries(item._changed.map((f) => [COLUMNS[f], row[COLUMNS[f]]]));
    res = await supabase.from('clothes').update(part).eq('id', item.id).eq('user_id', uid);
  } else {
    res = await supabase.from('clothes').upsert([row]);
  }
  if (getCurrentUser()?.id !== uid) return;

  if (res.error) {
    // Without an answer the change may well have arrived, so the photo has to stay
    if (extra && res.status >= 400 && res.status < 500) {
      removePhotos([extra.fields.photo]).catch(() => {});
      patch(item.id, { _upload: undefined });
    }
    if (!/PLAN_LIMIT/.test(res.error.message || '')) throw Object.assign(res.error, { status: res.status });
    // The account was already full, e.g. from adding clothes on another phone
    patch(item.id, { _full: true });
    window.dispatchEvent(new CustomEvent('capsul_plan_full'));
    return;
  }
  settle(item.id, item._rev || 0, extra);
  const kept = getClothes().find((c) => c.id === item.id);
  removePhotos([item.oldPhoto, !kept && current.photo]).catch(() => {}); // gone: deleted while it was being saved
  // For people who use "Try it on", cut the new photo out now so it is ready later
  if (kept && isDataUrl(item.imageUrl)) {
    import('./tryon').then((m) => m.photoMoved(item, kept).then(() => m.prepare(kept))).catch(() => {});
  }
}

/** Moves photos saved the old way (inside the row) to storage, one at a time in the background. */
async function movePhotos(uid) {
  const old = (i) => i && i._saved && !i._changed && !i.photo && isDataUrl(i.imageUrl);
  for (const { id } of getClothes().filter(old)) {
    const item = getClothes().find((c) => c.id === id);
    if (!old(item)) continue;
    const fields = await uploadPhoto(uid, item);
    if (!fields || getCurrentUser()?.id !== uid) return;
    // Only while the old photo is still there: it may have been changed in the meantime
    const { data, error } = await supabase
      .from('clothes')
      .update({ image_url: photoToRow(fields) })
      .eq('id', id)
      .eq('user_id', uid)
      .like('image_url', 'data:%')
      .select('id');
    if (error) return; // it may have arrived all the same, so the new file stays
    if (!data.length) {
      await removePhotos([fields.photo]);
      continue;
    }
    saveClothes(getClothes().map((i) => {
      if (i.id !== id) return i;
      return i.imageUrl === item.imageUrl ? { ...i, ...fields } : { ...i, oldPhoto: fields.photo };
    }));
  }
}

async function sendAll() {
  const uid = getCurrentUser()?.id;
  if (!uid || !(getDeleted().length || getClothes().some(waiting))) return;
  await needSession(uid);
  const deleted = getDeleted();
  if (deleted.length) {
    const { error } = await supabase.from('clothes').delete().in('id', deleted.map((d) => d.id)).eq('user_id', uid);
    if (error) throw error;
    await removePhotos(deleted.map((d) => d.photo));
    if (getCurrentUser()?.id !== uid) return;
    setDeleted(getDeleted().filter((d) => !deleted.some((x) => x.id === d.id)));
  }
  let refused = null;
  for (const { id } of getClothes().filter(waiting)) {
    const item = getClothes().find((c) => c.id === id); // may have changed or gone since
    if (getCurrentUser()?.id !== uid) return;
    if (!item || !waiting(item)) continue;
    try {
      await sendItem(uid, item);
    } catch (e) {
      if (!(e?.status >= 400 && e.status < 500)) throw e; // no connection: the rest would fail too
      refused = e; // only this one is refused, so carry on with the others
    }
  }
  if (refused) {
    notice('Some changes could not be saved to your account yet. They are still on this device.');
    throw refused;
  }
}

let pushing = null;
let again = false;

/** Sends everything the cloud doesn't have yet. One at a time; what fails stays for the next try. */
function push() {
  if (typeof window === 'undefined' || isGuest()) return Promise.resolve();
  again = true;
  pushing ||= (async () => {
    while (again) {
      again = false;
      try {
        await sendAll();
      } catch (e) {
        console.warn('Not saved to the cloud yet, will try again:', e?.message || e);
      }
    }
    pushing = null;
  })();
  return pushing;
}

async function loadRows(uid) {
  await needSession(uid);
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('clothes')
      .select('*')
      .eq('user_id', uid)
      .order('date_added', { ascending: false })
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

/** The cloud's copy, plus anything from this device that it doesn't have yet. */
function merge(remote) {
  const mine = new Map(getClothes().map((i) => [i.id, i]));
  const gone = new Set(getDeleted().map((d) => d.id));
  const list = remote.filter((r) => !gone.has(r.id)).map((r) => {
    const l = mine.get(r.id);
    mine.delete(r.id);
    if (!l) return r;
    const out = { ...r };
    if (r.photo && r.photo === l.photo) Object.assign(out, { imageUrl: l.imageUrl, linkUntil: l.linkUntil });
    (l._changed || []).forEach((f) => (out[f] = l[f]));
    if (l._changed?.includes('imageUrl')) Object.assign(out, { photo: l.photo, linkUntil: l.linkUntil, oldPhoto: l.oldPhoto, _upload: l._upload });
    if (l._changed) Object.assign(out, { _changed: l._changed, _rev: l._rev });
    return out;
  });
  // What the cloud had before but not any more was deleted on another device
  const added = [...mine.values()].filter((l) => isUuid(l.id) && !l._saved);
  return [...added, ...list].sort((a, b) => new Date(b.dateAdded || 0) - new Date(a.dateAdded || 0));
}

/** Clothes the plan had no room for are sent again once there is room. */
export function retryFull(plan) {
  const list = getClothes();
  let room = clothesLimit(plan) - list.filter((i) => i._saved).length;
  if (!(room > 0) || !list.some((i) => i._full)) return;
  saveClothes(list.map((i) => (i._full && room-- > 0 ? { ...i, _full: undefined } : i)));
  push();
}

let edits = 0; // goes up with every change made here
let loading = null; // { uid, promise }
let failed = false;
/** True when the last try to load from the cloud didn't work. */
export const lastSyncFailed = () => failed;

/**
 * Sends local changes, then loads this account's clothes from the cloud.
 * Safe to call when signed out or offline: it then returns what this device has.
 */
export function fetchClothesFromCloud() {
  const uid = getCurrentUser()?.id;
  if (!uid) return Promise.resolve(getClothes());
  if (loading?.uid === uid) return loading.promise;

  const promise = (async () => {
    try {
      let remote;
      let seen;
      let tries = 0;
      do {
        // A change made while the list was on its way isn't in it, so ask again
        if ((tries += 1) > 5) return getClothes();
        await push();
        seen = edits;
        remote = (await loadRows(uid)).map(fromRow);
      } while (seen !== edits && getCurrentUser()?.id === uid);
      if (getCurrentUser()?.id !== uid) return getClothes(); // signed out meanwhile
      saveClothes(merge(remote));
      failed = false;

      const linked = await withLinks(getClothes());
      if (getCurrentUser()?.id !== uid) return getClothes();
      const links = new Map(linked.filter((i) => i.photo).map((i) => [i.photo, i]));
      saveClothes(getClothes().map((i) => {
        const l = links.get(i.photo);
        return l ? { ...i, imageUrl: l.imageUrl, linkUntil: l.linkUntil } : i;
      }));

      movePhotos(uid).catch(() => {}); // what is left moves on the next visit
    } catch (err) {
      failed = true;
      console.warn('Could not sync with cloud (offline?):', err?.message || err);
    } finally {
      if (loading?.promise === promise) loading = null;
    }
    return getClothes();
  })();
  loading = { uid, promise };
  return promise;
}

/** Signing out: takes this account's copy off the device, unless something still has to be saved. */
export function forgetLocalClothes() {
  if (isGuest() || getClothes().some((i) => i._full || waiting(i)) || getDeleted().length) return;
  const key = storageKey();
  memory = { key: null, list: [] };
  window.localStorage.removeItem(key);
}

/* ---------- changes ---------- */

/**
 * Add a new clothing item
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
  edits += 1;
  saveClothes([newItem, ...getClothes()]);
  push();
  return getClothes();
}

/**
 * Update an existing clothing item by id
 * @returns {Array} updated clothes array
 */
export function updateCloth(id, updates) {
  edits += 1;
  saveClothes(getClothes().map((item) => {
    if (item.id !== id) return item;
    const changed = Object.keys(COLUMNS).filter((f) => updates[f] !== undefined && JSON.stringify(updates[f]) !== JSON.stringify(item[f]));
    if (!changed.length) return item;
    const next = { ...item };
    changed.forEach((f) => (next[f] = updates[f]));
    if (isGuest()) return next;
    if (changed.includes('imageUrl')) {
      next.oldPhoto = item.photo || item.oldPhoto;
      delete next.photo;
      delete next.linkUntil;
      delete next._upload;
    }
    next._changed = [...new Set([...(item._changed || []), ...changed])];
    next._rev = (item._rev || 0) + 1;
    return next;
  }));
  push();
  return getClothes();
}

/**
 * Delete a clothing item by id
 * @returns {Array} updated clothes array
 */
export function deleteCloth(id) {
  edits += 1;
  const item = getClothes().find((c) => c.id === id);
  if (!isGuest() && isUuid(id)) setDeleted([...getDeleted(), { id, photo: item?.photo || item?._upload?.photo }]);
  saveClothes(getClothes().filter((c) => c.id !== id));
  push();
  import('./tryon').then((m) => m.forgetPiece(id)).catch(() => {}); // its cut-out on this device
  return getClothes();
}

/** Toggle favorite status of a clothing item */
export function toggleFavorite(id) {
  const item = getClothes().find((c) => c.id === id);
  return item ? updateCloth(id, { favorite: !item.favorite }) : getClothes();
}

/** Increment the wear count of a clothing item */
export function incrementWear(id) {
  const item = getClothes().find((c) => c.id === id);
  return item ? updateCloth(id, { timesWorn: (item.timesWorn || 0) + 1 }) : getClothes();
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
