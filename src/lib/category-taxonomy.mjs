/**
 * Canonical marketplace category taxonomy shared by storefronts, vendor listing
 * validation and category photography. Keep display names stable; aliases exist
 * only to read older listing/category values safely.
 */
export const MARKETPLACE_CATEGORY_NAMES = Object.freeze([
  "Electronics",
  "Phones & tablets",
  "Fashion",
  "Home & living",
  "Computing",
  "Beauty",
  "Groceries",
  "Appliances",
  "Sports & outdoors",
  "Baby & kids",
  "Toys & games",
  "Automotive",
  "Books & stationery",
  "Health & wellness",
  "Pet supplies",
  "Office supplies",
  "Jewelry & watches",
  "Furniture",
  "Garden & outdoors",
  "Tools & hardware",
  "Food & drinks",
  "Other"
]);

const aliases = new Map();
const categoryLabels = new Map();
const addAliases = (canonical, values) => {
  const labels = categoryLabels.get(canonical) || [];
  for (const value of [canonical, ...values]) {
    aliases.set(normalizeCategoryKey(value), canonical);
    if (!labels.includes(value)) labels.push(value);
  }
  categoryLabels.set(canonical, labels);
};
function normalizeCategoryKey(value) {
  return typeof value === "string"
    ? value.normalize("NFKC").toLocaleLowerCase("en").replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim()
    : "";
}

addAliases("Electronics", ["Electronic products", "Electronics and gadgets", "Consumer electronics"]);
addAliases("Phones & tablets", ["Phones and tablets", "Phones & Tablets", "Phones", "Mobile phones", "Mobile phones and accessories", "Phone accessories"]);
addAliases("Fashion", ["Clothing", "Shoes", "Fashion and accessories", "Jewellery & Accessories", "Jewellery and accessories", "Jewelry & Accessories", "Jewellery", "Jewelry"]);
addAliases("Home & living", ["Home and living", "Home", "Homeware", "Home & Living", "Home and garden", "Home décor", "Home decor"]);
addAliases("Computing", ["Computers", "Laptops", "Computer accessories", "Computing and IT"]);
addAliases("Beauty", ["Beauty & Personal Care", "Beauty and personal care", "Personal care", "Cosmetics"]);
addAliases("Groceries", ["Food", "Fresh produce", "Grocery"]);
addAliases("Appliances", ["Home appliances", "Electronics appliances"]);
addAliases("Sports & outdoors", ["Sports and outdoors", "Sports", "Outdoors", "Fitness"]);
addAliases("Baby & kids", ["Baby and kids", "Baby", "Kids", "Children"]);
addAliases("Toys & games", ["Toys and games", "Toys & Games", "Games", "Board games"]);
addAliases("Automotive", ["Cars", "Auto parts", "Car accessories"]);
addAliases("Books & stationery", ["Books and stationery", "Books", "Stationery"]);
addAliases("Health & wellness", ["Health", "Health and wellness", "Health & Beauty", "Health and beauty", "Wellness"]);
addAliases("Pet supplies", ["Pets", "Pet care"]);
addAliases("Office supplies", ["Office", "Office equipment"]);
addAliases("Jewelry & watches", ["Jewellery & watches", "Jewellery and watches", "Jewelry", "Jewellery", "Watches", "Jewellery & Accessories", "Jewellery and accessories"]);
addAliases("Furniture", ["Furniture and décor", "Furniture and decor"]);
addAliases("Garden & outdoors", ["Garden and outdoors", "Garden", "Gardening", "Outdoor living"]);
addAliases("Tools & hardware", ["Tools and hardware", "Hardware", "Tools"]);
addAliases("Other", ["Miscellaneous", "Other products"]);
addAliases("Food & drinks", ["Food and drinks", "Food & beverages", "Food and beverages", "Drinks", "Beverages"]);

export function normalizeMarketplaceCategory(value) {
  const key = normalizeCategoryKey(value);
  return aliases.get(key) || "";
}

export function marketplaceCategoryAliases(value) {
  const canonical = normalizeMarketplaceCategory(value);
  return canonical ? [...(categoryLabels.get(canonical) || [canonical])] : [];
}

export function isMarketplaceCategory(value) {
  return MARKETPLACE_CATEGORY_NAMES.includes(value);
}
