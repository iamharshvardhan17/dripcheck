import { isCutout } from '@/lib/photos';
import { groupOutfit } from '@/lib/outfits';
import ItemPhoto from './ItemPhoto';

/*
 * An outfit laid out the way it is worn: top above bottom above shoes, the layer beside the top,
 * and what is carried at the side. Places are [left, top, width, height] in % of the board.
 */
const PLACES = {
  // Top and bottom. "side" is used when something lies beside them.
  middle: { upper: [20, 3, 60, 43], lower: [28, 41, 44, 45], shoes: [31, 85, 38, 13] },
  side: { upper: [5, 3, 55, 43], lower: [11, 41, 43, 56], shoes: [57, 78, 38, 19] },
  layered: { upper: [3, 6, 49, 41], layer: [47, 3, 51, 47], lower: [9, 43, 42, 55], shoes: [56, 79, 38, 18] },
  // One piece, like a dress or a saree
  oneMiddle: { whole: [18, 2, 64, 82], shoes: [31, 85, 38, 13] },
  one: { whole: [3, 2, 55, 96], shoes: [57, 78, 38, 19] },
  oneLayered: { whole: [2, 2, 52, 96], layer: [50, 3, 48, 46], shoes: [57, 79, 38, 18] },
};
const CARRIED = [[60, 50, 32, 26], [61, 8, 30, 20], [64, 30, 24, 17]];
const CARRIED_LAYERED = [[59, 51, 32, 25], [48, 47, 15, 13], [86, 47, 12, 12]];

function Piece({ item, place: [x, y, w, h], z }) {
  const cut = isCutout(item);
  const style = { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, zIndex: z };
  if (cut) {
    return (
      <img
        src={item.imageUrl}
        alt=""
        decoding="async"
        draggable="false"
        style={style}
        className="absolute object-contain drop-shadow-[0_6px_10px_rgba(28,25,23,0.14)]"
      />
    );
  }
  return (
    <span className="absolute p-[1.5%]" style={style}>
      <ItemPhoto item={item} className="w-full h-full rounded-[10%/8%] ring-2 ring-white shadow-soft" />
    </span>
  );
}

export default function OutfitCollage({ items, className = '', label }) {
  const g = groupOutfit(items);
  const whole = g.ethnic[0];
  const layer = g.outerwear[0];
  const beside = g.accessories.length > 0;
  const p = whole
    ? layer ? PLACES.oneLayered : beside ? PLACES.one : PLACES.oneMiddle
    : layer ? PLACES.layered : beside ? PLACES.side : PLACES.middle;
  const carried = layer ? CARRIED_LAYERED : CARRIED;

  return (
    <div role="img" aria-label={label || items.map((i) => i.name).join(', ')} className={`relative overflow-hidden bg-tile ${className}`}>
      {whole && <Piece item={whole} place={p.whole} z={3} />}
      {!whole && g.bottoms[0] && <Piece item={g.bottoms[0]} place={p.lower} z={1} />}
      {!whole && g.tops[0] && <Piece item={g.tops[0]} place={p.upper} z={3} />}
      {layer && <Piece item={layer} place={p.layer} z={2} />}
      {g.shoes[0] && <Piece item={g.shoes[0]} place={p.shoes} z={4} />}
      {g.accessories.slice(0, 3).map((item, i) => (
        <Piece key={item.id} item={item} place={carried[i]} z={5} />
      ))}
    </div>
  );
}
