import { supabase } from './supabase';

/*
 * Clothes photos live in a private storage folder per person: <user id>/<file>.jpg
 * (.webp or .png when the background was removed).
 * A clothes row keeps only "photo:<path>". To show a photo we ask for a private link that
 * works for a week and keep it, so the browser can reuse the picture it already has.
 */
const BUCKET = 'photos';
const TAG = 'photo:';
const LINK_DAYS = 7;
const DAY = 86400000;

/** True for photos whose background was removed. Ordinary photos are always kept as JPG. */
export const isCutout = (item) => /^data:image\/(webp|png)|\.(webp|png)(\?|$)/.test(item?.photo || item?.imageUrl || '');

export const isDataUrl = (url) => typeof url === 'string' && url.startsWith('data:');
export const photoFromRow = (value) => (value?.startsWith(TAG) ? { photo: value.slice(TAG.length), imageUrl: '' } : { imageUrl: value || '' });
export const photoToRow = (item) => (item.photo ? TAG + item.photo : item.imageUrl || '');

let ready = true; // false when the storage folder hasn't been set up in Supabase

/**
 * Moves a photo that is still held as text into storage. Returns the fields to put on the item,
 * or null when storage isn't set up (the photo then stays in the row, as before).
 */
export async function uploadPhoto(userId, item) {
  if (!ready) return null;
  const blob = await (await fetch(item.imageUrl)).blob();
  const type = { 'image/webp': 'webp', 'image/png': 'png' }[blob.type] || 'jpg';
  const photo = `${userId}/${item.id}-${Date.now().toString(36)}.${type}`;
  const { error } = await supabase.storage.from(BUCKET).upload(photo, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
  if (error) {
    if (/bucket not found/i.test(error.message)) {
      ready = false;
      return null;
    }
    throw error;
  }
  const [linked] = await withLinks([{ photo }]);
  // No link yet (weak signal): keep showing the copy we have, the next sync gets the link
  return { photo, imageUrl: linked.imageUrl || item.imageUrl, linkUntil: linked.linkUntil || 0 };
}

/** Gives every stored photo a working link, asking only for the ones that are missing or running out. */
export async function withLinks(items) {
  const old = items.filter((i) => i.photo && !(i.imageUrl && i.linkUntil > Date.now() + DAY));
  if (!old.length) return items;
  const links = new Map();
  for (let i = 0; i < old.length; i += 200) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(old.slice(i, i + 200).map((o) => o.photo), LINK_DAYS * 86400);
    (data || []).forEach((d) => d.signedUrl && links.set(d.path, d.signedUrl));
  }
  const linkUntil = Date.now() + LINK_DAYS * DAY;
  return items.map((i) => (links.has(i.photo) ? { ...i, imageUrl: links.get(i.photo), linkUntil } : i));
}

/** Deletes photos nobody needs any more. */
export async function removePhotos(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(list);
  if (error) throw error;
}

/** The picture itself, for "Try it on". */
export async function photoBlob(item) {
  if (item.photo) {
    const { data } = await supabase.storage.from(BUCKET).download(item.photo);
    if (data) return data;
  }
  const res = await fetch(item.imageUrl);
  if (!res.ok) throw new Error('The photo could not be loaded');
  return res.blob();
}
