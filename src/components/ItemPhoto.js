import { Footprints, Layers, Shirt, ShoppingBag, Sparkle, Wind } from 'lucide-react';
import { isCutout } from '@/lib/photos';

const ICONS = { tops: Shirt, bottoms: Layers, shoes: Footprints, accessories: ShoppingBag, outerwear: Wind, ethnic: Sparkle };

/**
 * A piece of clothing on a soft tile: a cut-out lies on it, an ordinary photo fills it, and
 * without a photo its colour is shown.
 */
export default function ItemPhoto({ item, className = '', alt = '', eager = false }) {
  const cut = isCutout(item);
  if (item.imageUrl) {
    return (
      <span className={`block overflow-hidden bg-tile ${className}`}>
        <img
          src={item.imageUrl}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable="false"
          className={`w-full h-full ${cut ? 'object-contain p-[9%]' : 'object-cover'}`}
        />
      </span>
    );
  }
  const Icon = ICONS[item.category] || Shirt;
  return (
    <span className={`flex items-center justify-center overflow-hidden bg-tile ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
      <span className="w-[52%] aspect-square rounded-full border border-black/10 flex items-center justify-center" style={{ backgroundColor: item.color || '#d6d3d1' }}>
        <Icon className="w-1/2 h-1/2 text-white mix-blend-difference opacity-70" strokeWidth={1.5} />
      </span>
    </span>
  );
}
