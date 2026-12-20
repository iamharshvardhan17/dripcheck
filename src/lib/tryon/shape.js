/*
 * Decides whether a cut-out can be worn as photographed. Folded piles, close-ups, people
 * sitting down or garments running out of the photo can't: then only their fabric is used.
 */
import { readPants, readTop } from './fit';
import { median, rowRuns, symmetry } from './pixels';

export function wearable(cut, src, category, sub) {
  if (cut.fit) return true; // checked by hand (samples) or adjusted by the user
  const { width: w, height: h, data } = src;
  const off = cut.cutOff || { top: 0, bottom: 0, left: 0, right: 0 };
  const sides = Math.max(off.left, off.right);
  const tall = h / w;

  if (category === 'bottoms' && sub !== 'skirt') {
    if (sides > 0.2) return false;
    const p = readPants(src);
    if (sub === 'shorts') return tall > 0.55 && tall < 1.6;
    const cropped = off.bottom > 0.25 && p.gapAt != null;
    if (tall < (cropped ? 1.2 : 1.5) || tall > 3.6) return false;
    if (off.bottom > 0.25 && (p.gapAt == null || p.gapAt > h * 0.6)) return false;
    const wide = (a, b) => {
      const v = [];
      for (let y = Math.floor(h * a); y < h * b; y++) if (p.L[y] != null) v.push([p.R[y] - p.L[y], (p.R[y] + p.L[y]) / 2]);
      return v.length ? [median(v.map((x) => x[0])), median(v.map((x) => x[1]))] : [0, 0];
    };
    const waist = wide(0.03, 0.12);
    const hips = wide(0.14, 0.28);
    const legs = wide(0.8, 0.94);
    if (waist[0] < h * (cut.worn ? 0.18 : 0.25) || waist[0] > hips[0] * 1.4 || waist[0] < hips[0] * 0.5) return false;
    if (legs[0] < hips[0] * 0.3 || legs[0] > hips[0] * 2) return false;
    // Folded lengthwise with one leg sticking out: wide in the middle, narrow again at the hem
    const mid = Math.max(...[0.35, 0.45, 0.55, 0.65].map((a) => wide(a, a + 0.08)[0]));
    if (!cropped && mid > hips[0] * 1.2 && mid > legs[0] * 1.25) return false;
    if (Math.abs(legs[1] - waist[1]) > hips[0] * 0.5) return false;
    let messy = 0;
    for (let y = 0; y < h; y++) if (rowRuns(src, y, w * 0.04).length > 2) messy += 1;
    if (messy > h * 0.12) return false;
    if (p.gapAt != null) {
      const left = [];
      const right = [];
      for (let y = Math.floor(Math.max(p.gapAt, h * 0.45)); y < h * 0.9; y++) if (p.A[y] != null) { left.push(p.A[y] - p.L[y]); right.push(p.R[y] - p.Z[y]); }
      const a = median(left);
      const b = median(right);
      if (left.length > h * 0.1 && Math.min(a, b) < Math.max(a, b) * 0.5) return false;
    }
    return true;
  }
  if (category === 'bottoms') return sides < 0.25 && tall > 0.5 && tall < 3.2 && symmetry(src) > 0.7;

  const kurta = sub === 'kurta' || sub === 'sherwani';
  if (category === 'ethnic' && !kurta && (cut.worn || sub === 'saree')) return tall > 1.35 && tall < 4 && sides < 0.2 && off.top < 0.3 && symmetry(src) > 0.6;
  if (category === 'tops' || category === 'outerwear' || category === 'ethnic') {
    if (off.top > 0.35 || sides > 0.3) return false;
    const { torso } = readTop(src);
    if (h < torso * (kurta ? 1.05 : 0.85) || h > torso * 4) return false;
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 110) n += 1;
    if (sub !== 'tank top' && n / (w * h) > 0.87 && tall < 1.5 && torso > w * 0.86) return false; // a folded square
    if (kurta && cut.worn && h < w * 0.95) return false;
    return symmetry(src) > 0.74;
  }
  return true;
}
