/**
 * A small example wardrobe shown to visitors who are not signed in,
 * so they can see what the app does before creating an account.
 * Ids are not UUIDs, so these items are never uploaded to the cloud.
 * The pictures are cut out of photos from Unsplash (free to use under the Unsplash License).
 */
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

const item = (n, name, category, subcategory, colorName, color, occasions, seasons, extra = {}) => ({
  id: `sample-${n}`,
  name,
  category,
  subcategory: subcategory.toLowerCase(), // matches the form's option values
  color,
  colorName,
  occasions,
  seasons,
  imageUrl: `/tryon/clothes/${String(n).padStart(2, '0')}.webp`,
  favorite: false,
  timesWorn: 0,
  dateAdded: daysAgo(n),
  isSample: true,
  ...extra,
});

export const SAMPLE_CLOTHES = [
  // Tops
  item(1, 'Denim Button Shirt', 'tops', 'Shirt', 'Blue', '#3B82F6', ['casual', 'date'], ['all'], { favorite: true, timesWorn: 12 }),
  item(2, 'Cream Crochet Top', 'tops', 'Sweater', 'Cream', '#FFFDD0', ['casual', 'date', 'party'], ['summer'], { favorite: true, timesWorn: 7 }),
  item(3, 'Classic White Tee', 'tops', 'T-Shirt', 'White', '#FFFFFF', ['casual', 'gym'], ['all'], { timesWorn: 19 }),
  item(4, 'Sky Blue Tee', 'tops', 'T-Shirt', 'Sky Blue', '#87CEEB', ['casual'], ['summer'], { timesWorn: 8 }),
  item(5, 'White Sweatshirt', 'tops', 'Sweater', 'White', '#FFFFFF', ['casual'], ['winter', 'monsoon'], { timesWorn: 5 }),

  // Bottoms
  item(6, 'Dark Blue Jeans', 'bottoms', 'Jeans', 'Navy', '#1E3A5F', ['casual', 'date', 'party'], ['all'], { favorite: true, timesWorn: 21 }),
  item(7, 'Blush Pink Joggers', 'bottoms', 'Trousers', 'Pink', '#EC4899', ['casual', 'gym'], ['all'], { timesWorn: 9 }),
  item(8, 'Black Flared Skirt', 'bottoms', 'Skirt', 'Black', '#000000', ['party', 'date', 'formal', 'interview'], ['all'], { timesWorn: 6 }),

  // Shoes
  item(9, 'White Sneakers', 'shoes', 'Sneakers', 'White', '#FFFFFF', ['casual', 'gym', 'date'], ['all'], { favorite: true, timesWorn: 24 }),
  item(10, 'Printed Stiletto Heels', 'shoes', 'Heels', 'Blue', '#3B82F6', ['party', 'date', 'formal'], ['all'], { timesWorn: 3 }),
  item(11, 'Tan Strap Sandals', 'shoes', 'Sandals', 'Brown', '#92400E', ['casual'], ['summer', 'monsoon'], { timesWorn: 11 }),

  // Accessories
  item(12, 'Red Top-Handle Bag', 'accessories', 'Bag', 'Red', '#EF4444', ['party', 'date', 'formal'], ['all'], { timesWorn: 4 }),
  item(13, 'Teal Satchel', 'accessories', 'Bag', 'Teal', '#14B8A6', ['casual', 'formal', 'interview'], ['all'], { timesWorn: 10 }),
  item(14, 'Crystal Drop Earrings', 'accessories', 'Jewelry', 'Grey', '#6B7280', ['party', 'wedding', 'date'], ['all'], { timesWorn: 2 }),

  // Outerwear
  item(15, 'Denim Jacket', 'outerwear', 'Jacket', 'Blue', '#1E3A5F', ['casual', 'date'], ['winter', 'monsoon'], { timesWorn: 8 }),
  item(16, 'Rust Bomber Jacket', 'outerwear', 'Jacket', 'Orange', '#F97316', ['casual', 'party'], ['winter'], { timesWorn: 3 }),
  item(17, 'Navy Blazer', 'outerwear', 'Blazer', 'Navy', '#1E3A5F', ['formal', 'interview'], ['winter', 'all'], { timesWorn: 2 }),

  // Ethnic / Traditional
  item(18, 'Purple Silk Saree', 'ethnic', 'Saree', 'Purple', '#A855F7', ['wedding', 'party'], ['all'], { favorite: true, timesWorn: 2 }),
  item(19, 'Gold Anarkali Suit', 'ethnic', 'Salwar Suit', 'Beige', '#F5F5DC', ['wedding', 'party', 'formal'], ['all'], { timesWorn: 1 }),
  item(20, 'Maroon Kurta', 'ethnic', 'Kurta', 'Maroon', '#800000', ['casual', 'wedding', 'formal'], ['summer', 'monsoon'], { timesWorn: 6 }),
];
