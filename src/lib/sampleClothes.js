/**
 * A small example wardrobe shown to visitors who are not signed in,
 * so they can see what the app does before creating an account.
 * Ids are not UUIDs, so these items are never uploaded to the cloud.
 */
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

const item = (id, name, category, subcategory, colorName, color, occasions, seasons, extra = {}) => ({
  id: `sample-${id}`,
  name,
  category,
  subcategory,
  color,
  colorName,
  occasions,
  seasons,
  imageUrl: '',
  favorite: false,
  timesWorn: 0,
  dateAdded: daysAgo(id),
  isSample: true,
  ...extra,
});

export const SAMPLE_CLOTHES = [
  item(1, 'White Linen Shirt', 'tops', 'Shirt', 'White', '#FFFFFF', ['casual', 'formal', 'date'], ['summer', 'all'], { favorite: true, timesWorn: 14 }),
  item(2, 'Pink Floral Blouse', 'tops', 'Blouse', 'Pink', '#EC4899', ['casual', 'date', 'party'], ['summer'], { favorite: true, timesWorn: 9 }),
  item(3, 'Black Crop Top', 'tops', 'Tank Top', 'Black', '#000000', ['party', 'casual'], ['summer', 'all'], { timesWorn: 6 }),
  item(4, 'Cream Knit Sweater', 'tops', 'Sweater', 'Cream', '#FFFDD0', ['casual', 'date'], ['winter'], { timesWorn: 4 }),
  item(5, 'Blue Mom Jeans', 'bottoms', 'Jeans', 'Blue', '#3B82F6', ['casual', 'date'], ['all'], { favorite: true, timesWorn: 18 }),
  item(6, 'Beige Wide Trousers', 'bottoms', 'Trousers', 'Beige', '#F5F5DC', ['formal', 'interview', 'casual'], ['all'], { timesWorn: 7 }),
  item(7, 'Black Midi Skirt', 'bottoms', 'Skirt', 'Black', '#000000', ['party', 'date', 'formal'], ['all'], { timesWorn: 5 }),
  item(8, 'White Sneakers', 'shoes', 'Sneakers', 'White', '#FFFFFF', ['casual', 'gym'], ['all'], { favorite: true, timesWorn: 22 }),
  item(9, 'Nude Block Heels', 'shoes', 'Heels', 'Beige', '#F5F5DC', ['party', 'date', 'formal', 'interview'], ['all'], { timesWorn: 3 }),
  item(10, 'Brown Leather Tote', 'accessories', 'Bag', 'Brown', '#92400E', ['casual', 'formal', 'interview'], ['all'], { timesWorn: 12 }),
  item(11, 'Gold Hoop Earrings', 'accessories', 'Jewelry', 'Yellow', '#EAB308', ['party', 'date', 'casual'], ['all'], { timesWorn: 10 }),
  item(12, 'Navy Blazer', 'outerwear', 'Blazer', 'Navy', '#1E3A5F', ['formal', 'interview'], ['winter', 'monsoon'], { timesWorn: 2 }),
  item(13, 'Maroon Silk Saree', 'ethnic', 'Saree', 'Maroon', '#800000', ['wedding', 'party'], ['all'], { timesWorn: 1 }),
  item(14, 'Teal Cotton Kurta', 'ethnic', 'Kurta', 'Teal', '#14B8A6', ['casual', 'wedding', 'formal'], ['summer', 'monsoon'], { timesWorn: 5 }),
];
