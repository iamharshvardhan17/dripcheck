/**
 * A small example wardrobe shown to visitors who are not signed in,
 * so they can see what the app does before creating an account.
 * Ids are not UUIDs, so these items are never uploaded to the cloud.
 * Photos are from Unsplash (free to use under the Unsplash License). Three are kept
 * in public/samples because brand names were painted out of them.
 */
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const photo = (id) => id.startsWith('/') ? id : `https://images.unsplash.com/photo-${id}?w=600&q=70&auto=format&fit=crop`;

const item = (n, name, category, subcategory, colorName, color, occasions, seasons, img, extra = {}) => ({
  id: `sample-${n}`,
  name,
  category,
  subcategory: subcategory.toLowerCase(), // matches the form's option values
  color,
  colorName,
  occasions,
  seasons,
  imageUrl: photo(img),
  favorite: false,
  timesWorn: 0,
  dateAdded: daysAgo(n),
  isSample: true,
  ...extra,
});

export const SAMPLE_CLOTHES = [
  // Tops
  item(1, 'Denim Button Shirt', 'tops', 'Shirt', 'Blue', '#3B82F6', ['casual', 'date'], ['all'], '1596755094514-f87e34085b2c', { favorite: true, timesWorn: 12 }),
  item(2, 'Cream Crochet Top', 'tops', 'Sweater', 'Cream', '#FFFDD0', ['casual', 'date', 'party'], ['summer'], '1434389677669-e08b4cac3105', { favorite: true, timesWorn: 7 }),
  item(3, 'Classic White Tee', 'tops', 'T-Shirt', 'White', '#FFFFFF', ['casual', 'gym'], ['all'], '1521572163474-6864f9cf17ab', { timesWorn: 19 }),
  item(4, 'Sky Blue Tee', 'tops', 'T-Shirt', 'Sky Blue', '#87CEEB', ['casual'], ['summer'], '1564584217132-2271feaeb3c5', { timesWorn: 8 }),
  item(5, 'White Sweatshirt', 'tops', 'Sweater', 'White', '#FFFFFF', ['casual'], ['winter', 'monsoon'], '1620799140408-edc6dcb6d633', { timesWorn: 5 }),

  // Bottoms
  item(6, 'Dark Blue Jeans', 'bottoms', 'Jeans', 'Navy', '#1E3A5F', ['casual', 'date', 'party'], ['all'], '1624378439575-d8705ad7ae80', { favorite: true, timesWorn: 21 }),
  item(7, 'Blush Pink Joggers', 'bottoms', 'Trousers', 'Pink', '#EC4899', ['casual', 'gym'], ['all'], '1594633312681-425c7b97ccd1', { timesWorn: 9 }),
  item(8, 'Black Flared Skirt', 'bottoms', 'Skirt', 'Black', '#000000', ['party', 'date', 'formal', 'interview'], ['all'], '1583496661160-fb5886a0aaaa', { timesWorn: 6 }),

  // Shoes
  item(9, 'White Sneakers', 'shoes', 'Sneakers', 'White', '#FFFFFF', ['casual', 'gym', 'date'], ['all'], '/samples/09.webp', { favorite: true, timesWorn: 24 }),
  item(10, 'Printed Stiletto Heels', 'shoes', 'Heels', 'Blue', '#3B82F6', ['party', 'date', 'formal'], ['all'], '1543163521-1bf539c55dd2', { timesWorn: 3 }),
  item(11, 'Tan Strap Sandals', 'shoes', 'Sandals', 'Brown', '#92400E', ['casual'], ['summer', 'monsoon'], '1741783895531-ccc860eb946a', { timesWorn: 11 }),

  // Accessories
  item(12, 'Red Top-Handle Bag', 'accessories', 'Bag', 'Red', '#EF4444', ['party', 'date', 'formal'], ['all'], '/samples/12.webp', { timesWorn: 4 }),
  item(13, 'Teal Satchel', 'accessories', 'Bag', 'Teal', '#14B8A6', ['casual', 'formal', 'interview'], ['all'], '1594223274512-ad4803739b7c', { timesWorn: 10 }),
  item(14, 'Crystal Drop Earrings', 'accessories', 'Jewelry', 'Grey', '#6B7280', ['party', 'wedding', 'date'], ['all'], '1535632066927-ab7c9ab60908', { timesWorn: 2 }),

  // Outerwear
  item(15, 'Denim Jacket', 'outerwear', 'Jacket', 'Blue', '#1E3A5F', ['casual', 'date'], ['winter', 'monsoon'], '/samples/15.webp', { timesWorn: 8 }),
  item(16, 'Rust Bomber Jacket', 'outerwear', 'Jacket', 'Orange', '#F97316', ['casual', 'party'], ['winter'], '1591047139829-d91aecb6caea', { timesWorn: 3 }),
  item(17, 'Navy Blazer', 'outerwear', 'Blazer', 'Navy', '#1E3A5F', ['formal', 'interview'], ['winter', 'all'], '1667283831517-5b747b3c17c8', { timesWorn: 2 }),

  // Ethnic / Traditional
  item(18, 'Purple Silk Saree', 'ethnic', 'Saree', 'Purple', '#A855F7', ['wedding', 'party'], ['all'], '1610030469983-98e550d6193c', { favorite: true, timesWorn: 2 }),
  item(19, 'Gold Anarkali Suit', 'ethnic', 'Salwar Suit', 'Beige', '#F5F5DC', ['wedding', 'party', 'formal'], ['all'], '1571908599407-cdb918ed83bf', { timesWorn: 1 }),
  item(20, 'Maroon Kurta', 'ethnic', 'Kurta', 'Maroon', '#800000', ['casual', 'wedding', 'formal'], ['summer', 'monsoon'], '1628250521470-28c1fc54616c', { timesWorn: 6 }),
];
