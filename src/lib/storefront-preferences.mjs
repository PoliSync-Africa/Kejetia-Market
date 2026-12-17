// Shopper preferences kept on the shopper's own device: which categories and
// stores they save or open. Used only to order Featured products for them.
export const PREFERENCE_STORAGE_KEY = "kejetia-market-preferences";
const SAVED_WEIGHT = 3;
const VIEW_WEIGHT = 1;
const MAX_WEIGHT = 12;
const MAX_KEYS = 40;
const clean = value => String(value || "").trim().toLowerCase();
function bump(map, key, weight) {
  if (!key) return map;
  const next = { ...map, [key]: Math.min(MAX_WEIGHT, (map[key] || 0) + weight) };
  const keys = Object.keys(next);
  if (keys.length <= MAX_KEYS) return next;
  // Keep the strongest interests when the list grows.
  return Object.fromEntries(keys.sort((a, b) => next[b] - next[a]).slice(0, MAX_KEYS).map(k => [k, next[k]]));
}
export function emptyPreferences() { return { categories: {}, stores: {} }; }
export function parsePreferences(raw) {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const pick = source => Object.fromEntries(Object.entries(source && typeof source === "object" ? source : {}).filter(([key, value]) => typeof key === "string" && Number.isFinite(value) && value > 0).slice(0, MAX_KEYS).map(([key, value]) => [clean(key), Math.min(MAX_WEIGHT, value)]));
    return { categories: pick(parsed?.categories), stores: pick(parsed?.stores) };
  } catch { return emptyPreferences(); }
}
export function recordProductView(preferences, product) {
  return { categories: bump(preferences.categories, clean(product?.category), VIEW_WEIGHT), stores: bump(preferences.stores, clean(product?.storeName), VIEW_WEIGHT) };
}
export function preferenceScore(product, preferences, savedProducts = []) {
  const category = clean(product?.category);
  const store = clean(product?.storeName);
  let score = (preferences.categories[category] || 0) + (preferences.stores[store] || 0);
  for (const saved of savedProducts) {
    if (category && clean(saved?.category) === category) score += SAVED_WEIGHT;
    if (store && clean(saved?.storeName) === store) score += SAVED_WEIGHT;
  }
  return score;
}
// Stable: products the shopper has shown no interest in keep the marketplace's own order.
export function rankProductsByPreference(products, preferences, savedProducts = []) {
  const scored = products.map((product, index) => ({ product, index, score: preferenceScore(product, preferences, savedProducts) }));
  if (!scored.some(entry => entry.score > 0)) return products;
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map(entry => entry.product);
}
