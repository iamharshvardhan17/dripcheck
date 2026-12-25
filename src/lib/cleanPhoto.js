/*
 * Photos for the wardrobe: makes them small, and takes the background away so clothes lie on a
 * clean tile. Both happen on this device; the photo isn't sent anywhere for it.
 */
import { cutNewPhoto } from './tryon';

const MAX_SIDE = 800;
const MAX_TEXT = 650000; // a photo that has to stay in the database row for a while must fit there

/** Makes a photo small enough to save quickly: at most 800px, as a JPG. */
export async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * k));
    canvas.height = Math.max(1, Math.round(img.height * k));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // see-through parts would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.82);
    return data.length > MAX_TEXT ? canvas.toDataURL('image/jpeg', 0.6) : data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A cut-out as a see-through picture. iPhones can't write WebP, so there it is a smaller PNG. */
function asPicture({ data, width, height }) {
  const full = document.createElement('canvas');
  full.width = width;
  full.height = height;
  full.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  const webp = full.toDataURL('image/webp', 0.86);
  if (webp.startsWith('data:image/webp') && webp.length < MAX_TEXT) return webp;
  for (const side of [640, 480, 360]) {
    const k = Math.min(1, side / Math.max(width, height));
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(width * k));
    small.height = Math.max(1, Math.round(height * k));
    const g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(full, 0, 0, small.width, small.height);
    const png = small.toDataURL('image/png');
    if (png.length < MAX_TEXT) return png;
  }
  return null;
}

/**
 * Takes the background away. `photo` is a Blob or the address of one; `kind` says which piece to
 * keep when somebody is wearing it. Resolves to { url, cut, colors }, or null when it didn't work out.
 */
export async function cleanPhoto(id, photo, kind) {
  const blob = typeof photo === 'string' ? await (await fetch(photo)).blob() : photo;
  const cut = await cutNewPhoto(id, blob, kind);
  if (!cut?.image || cut.share < 0.02) return null;
  const url = asPicture(cut.image);
  return url && { url, cut, colors: cut.colors || [] };
}
