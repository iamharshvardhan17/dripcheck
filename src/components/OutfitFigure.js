'use client';

import { Shirt, Layers, Footprints, Watch, CloudSnow, Sparkles, X } from 'lucide-react';

const ICONS = { tops: Shirt, bottoms: Layers, shoes: Footprints, accessories: Watch, outerwear: CloudSnow, ethnic: Sparkles };

/** Photo of a piece, or its colour with an icon when there is no photo. */
export function Thumb({ item, className = '', alt = '' }) {
  const Icon = ICONS[item.category] || Shirt;
  return item.imageUrl ? (
    <img src={item.imageUrl} alt={alt} loading="lazy" draggable="false" className={`object-cover bg-gray-100 ${className}`} />
  ) : (
    <div className={`flex items-center justify-center ${className}`} style={{ backgroundColor: item.color || '#e5e7eb' }}>
      <Icon className="w-1/2 h-1/2 text-white/90 drop-shadow" />
    </div>
  );
}

/** Turns an engine/AI outfit object ({ top, bottom, ... }) into a flat list of items. */
export function outfitItems(outfit) {
  if (!outfit) return [];
  return [outfit.outerwear, outfit.ethnic, outfit.top, outfit.bottom, outfit.shoes, ...(outfit.accessories || [])].filter(Boolean);
}

/** Sorts pieces the way they sit on a body: upper, lower, feet, then extras carried alongside. */
export function groupOutfit(items) {
  const g = { outerwear: [], ethnic: [], tops: [], bottoms: [], shoes: [], accessories: [] };
  items.filter(Boolean).forEach((item) => (g[item.category] || g.accessories).push(item));
  return g;
}

/** Head-to-toe order as a flat list (for anything that needs a simple ordered list). */
export function bodyOrder(items) {
  const g = groupOutfit(items);
  return [...g.outerwear, ...g.ethnic, ...g.tops, ...g.bottoms, ...g.shoes, ...g.accessories];
}

const SIZES = {
  sm: { upper: 'w-11 h-11', lower: 'w-10 h-[3.25rem]', shoes: 'w-12 h-7', ethnic: 'w-11 h-[6.25rem]', extra: 'w-7 h-7', gap: 'gap-1', radius: 'rounded-md' },
  md: { upper: 'w-14 h-14', lower: 'w-[3.25rem] h-16', shoes: 'w-[3.75rem] h-[2.125rem]', ethnic: 'w-14 h-[7.75rem]', extra: 'w-10 h-10', gap: 'gap-1', radius: 'rounded-lg' },
};

function Tile({ item, cls, radius, onRemove, placeholder }) {
  if (!item) {
    if (!placeholder) return null;
    return (
      <div
        className={`${cls} ${radius} flex-shrink-0 border-2 border-dashed border-gray-200 flex items-center justify-center text-[9px] font-semibold uppercase tracking-wide text-gray-300`}
      >
        {placeholder}
      </div>
    );
  }
  return (
    <div className={`relative flex-shrink-0 ${cls}`} title={item.name}>
      <Thumb item={item} alt={item.name} className={`w-full h-full ${radius} border border-gray-100`} />
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(item)}
          aria-label={`Remove ${item.name}`}
          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gray-900 text-white flex items-center justify-center shadow ring-2 ring-white"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

/**
 * A small figure: top (and jacket) on top, bottom in the middle, shoes at the feet,
 * bags and accessories in a column at the side.
 * showEmpty draws dashed slots for missing pieces, so the body shape is there from the start.
 */
export default function OutfitFigure({ items, size = 'sm', onRemove, showEmpty = false, className = '' }) {
  const s = SIZES[size] || SIZES.sm;
  const g = groupOutfit(items);
  const ethnic = g.ethnic[0];
  const tile = (item, cls, placeholder) => (
    <Tile key={item?.id || placeholder} item={item} cls={cls} radius={s.radius} onRemove={onRemove} placeholder={showEmpty ? placeholder : null} />
  );

  return (
    <div className={`flex items-start ${size === 'sm' ? 'gap-1.5' : 'gap-2.5'} ${className}`}>
      <div className={`flex flex-col items-center ${s.gap}`}>
        {ethnic ? (
          <div className={`flex items-start ${s.gap}`}>
            {g.outerwear.map((o) => tile(o, s.upper))}
            {tile(ethnic, s.ethnic)}
          </div>
        ) : (
          <>
            <div className={`flex ${s.gap}`}>
              {g.outerwear.map((o) => tile(o, s.upper))}
              {g.tops.length ? g.tops.map((t) => tile(t, s.upper)) : tile(null, s.upper, 'Top')}
            </div>
            {g.bottoms.length ? g.bottoms.map((b) => tile(b, s.lower)) : tile(null, s.lower, 'Bottom')}
          </>
        )}
        {g.shoes.length ? g.shoes.map((sh) => tile(sh, s.shoes)) : tile(null, s.shoes, 'Shoes')}
      </div>
      {(g.accessories.length > 0 || showEmpty) && (
        <div className={`flex flex-col ${s.gap}`}>
          {g.accessories.length ? g.accessories.map((a) => tile(a, s.extra)) : tile(null, s.extra, 'Bag')}
        </div>
      )}
    </div>
  );
}

/**
 * Bigger head-to-toe view with names: one row per body area, tiles in a centred column
 * so the pieces still read as a person from top to bottom.
 */
export function OutfitRows({ items }) {
  const g = groupOutfit(items);
  const upper = g.ethnic.length ? [...g.outerwear, ...g.ethnic] : [...g.outerwear, ...g.tops];
  const rows = [
    {
      key: 'upper',
      label: g.ethnic.length ? 'Outfit' : g.outerwear.length && g.tops.length ? 'Top & layer' : g.outerwear.length ? 'Layer' : 'Top',
      items: upper,
      cls: (item) => (item.category === 'ethnic' ? 'w-[4.5rem] h-36' : 'w-[4.5rem] h-[4.5rem]'),
    },
    { key: 'lower', label: 'Bottom', items: g.ethnic.length ? [] : g.bottoms, cls: () => 'w-16 h-[5.25rem]' },
    { key: 'feet', label: 'Shoes', items: g.shoes, cls: () => 'w-[5.25rem] h-12' },
    { key: 'extras', label: 'Extras', items: g.accessories, cls: () => 'w-11 h-11' },
  ].filter((row) => row.items.length > 0);

  return (
    <ul className="space-y-1.5">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center gap-3">
          <div className="w-[9.5rem] flex-shrink-0 flex justify-center gap-1.5">
            {row.items.map((item) => (
              <div key={item.id} className={`${row.cls(item)} flex-shrink-0`} title={item.name}>
                <Thumb item={item} alt="" className="w-full h-full rounded-xl border border-gray-100" />
              </div>
            ))}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">{row.label}</p>
            {row.items.map((item) => (
              <p key={item.id} className="text-xs font-semibold text-gray-900 truncate" title={item.name}>
                {item.name}
              </p>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
