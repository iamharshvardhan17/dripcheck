// Small helpers for a set of clothes worn together.

/** Turns an outfit from the matcher or the AI ({ top, bottom, ... }) into a plain list of clothes. */
export function outfitItems(outfit) {
  if (!outfit) return [];
  return [outfit.outerwear, outfit.ethnic, outfit.top, outfit.bottom, outfit.shoes, ...(outfit.accessories || [])].filter(Boolean);
}

/** Sorts clothes by where they sit on the body. */
export function groupOutfit(items) {
  const g = { outerwear: [], ethnic: [], tops: [], bottoms: [], shoes: [], accessories: [] };
  items.filter(Boolean).forEach((item) => (g[item.category] || g.accessories).push(item));
  return g;
}

/** Head to toe, then what is carried. */
export function bodyOrder(items) {
  const g = groupOutfit(items);
  return [...g.outerwear, ...g.ethnic, ...g.tops, ...g.bottoms, ...g.shoes, ...g.accessories];
}

/** The piece that best stands for a whole outfit where there is only room for one. */
export function mainPiece(items) {
  const g = groupOutfit(items);
  return g.ethnic[0] || g.tops[0] || g.outerwear[0] || g.bottoms[0] || items[0] || null;
}

/** "Jacket, tee, jeans and 2 more" */
export function outfitNames(items, max = 3) {
  const names = bodyOrder(items).map((i) => i.name);
  if (names.length <= max) return names.join(', ');
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}
