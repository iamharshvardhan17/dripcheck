/*
 * Names the main colour of a cut-out garment. Every colour people can pick has a few real-life
 * shades (denim, rust, off-white...), and the closest shade decides the name.
 */
import { clusters, toLab } from './cut';

const SHADES = {
  White: ['#FFFFFF', '#F3F3F5', '#E6E6EB', '#EDEBF2'],
  Black: ['#000000', '#17171A', '#262628', '#2B2826'],
  Navy: ['#1E3A5F', '#1B2A41', '#232F42', '#18243A'],
  Blue: ['#3B82F6', '#2F5DA8', '#46617F', '#5B7FA6', '#1F6FB5', '#3A5272'],
  'Sky Blue': ['#87CEEB', '#A9C4D8', '#9BB6CC', '#BBD3E4'],
  Red: ['#EF4444', '#C62828', '#D9483B', '#E0301E'],
  Maroon: ['#800000', '#5E1224', '#6B1E34', '#5A1A3C'],
  Pink: ['#EC4899', '#F4A6B7', '#D98A93', '#E8B4BC', '#D59A8E'],
  Green: ['#22C55E', '#2E7D4F', '#1F5A3A', '#7FB58A'],
  Olive: ['#808000', '#6B6B3A', '#55573A', '#8A8A5C'],
  Yellow: ['#EAB308', '#F2D24B', '#F7E27A'],
  Orange: ['#F97316', '#D9772B', '#C2643F', '#B9573A'],
  Purple: ['#A855F7', '#6B3FA0', '#4B2A5A', '#8E6BB8', '#3E1F47'],
  Brown: ['#92400E', '#6B4226', '#4A2F1D', '#A0663A', '#B5713A'],
  Beige: ['#F5F5DC', '#D9C7A8', '#C9B493', '#BFA27A'],
  Grey: ['#6B7280', '#9CA3AF', '#4B5563', '#B9BABD', '#83868C'],
  Cream: ['#FFFDD0', '#F0E6D0', '#E5D8BF'],
  Teal: ['#14B8A6', '#0F7C82', '#1F6F78', '#2A8C93'],
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
let known = null;
function shades() {
  if (!known) {
    const list = Object.entries(SHADES).flatMap(([name, all]) => all.map((hex) => ({ name, rgb: rgb(hex) })));
    const lab = toLab(Uint8Array.from(list.flatMap((s) => s.rgb)), list.length);
    known = list.map((s, i) => ({ name: s.name, lab: [lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]] }));
  }
  return known;
}

/** The names of the main colours, biggest first. Takes a see-through RGBA picture. */
export function mainColors({ data, width, height }) {
  const px = [];
  const step = Math.max(1, Math.floor((width * height) / 24000));
  for (let i = 0; i < width * height; i += step) if (data[i * 4 + 3] > 200) px.push(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const n = px.length / 3;
  if (n < 40) return [];
  const lab = toLab(Uint8Array.from(px), n);
  const share = {};
  for (const { c, share: part } of clusters(lab, Array.from({ length: n }, (_, i) => i), 5)) {
    let best = null;
    let min = Infinity;
    for (const s of shades()) {
      const d = (s.lab[0] - c[0]) ** 2 + (s.lab[1] - c[1]) ** 2 + (s.lab[2] - c[2]) ** 2;
      if (d < min) {
        min = d;
        best = s.name;
      }
    }
    share[best] = (share[best] || 0) + part;
  }
  if (share.White >= share.Grey * 0.4) { // white cloth is grey wherever it is in the shade
    share.White += share.Grey;
    delete share.Grey;
  }
  return Object.entries(share).sort((a, b) => b[1] - a[1]).map(([name]) => name);
}
