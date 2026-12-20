export const SAVED_PRODUCTS_KEY = "kejetia-market-saved-products";
export const SAVED_PRODUCT_TIMES_KEY = "kejetia-market-saved-products-saved-at";
export const SAVED_ITEM_LIFESPAN_MS = 24 * 60 * 60 * 1000;

/** Remove saved products once their own 24-hour lifetime has elapsed. */
export function pruneSavedItems(ids, savedAt, now) {
  const keptIds = ids.filter((id) => {
    const timestamp = savedAt[id];
    return typeof timestamp === "number" && Number.isFinite(timestamp) && now - timestamp < SAVED_ITEM_LIFESPAN_MS;
  });
  return {
    ids: keptIds,
    savedAt: Object.fromEntries(keptIds.map((id) => [id, savedAt[id]])),
  };
}

/** Restore the current format and give legacy ID-only saves a 24-hour lifetime from now. */
export function restoreSavedItems(idsJson, timesJson, now) {
  let parsedIds = [];
  let parsedTimes = {};
  try {
    const value = JSON.parse(idsJson || "[]");
    if (Array.isArray(value)) parsedIds = value.filter((id) => typeof id === "string");
  } catch { /* Invalid device data starts empty. */ }
  try {
    const value = JSON.parse(timesJson || "{}");
    if (value && typeof value === "object" && !Array.isArray(value)) parsedTimes = value;
  } catch { /* Missing or invalid times are restarted below. */ }

  const ids = [...new Set(parsedIds)];
  const savedAt = Object.fromEntries(ids.map((id) => {
    const timestamp = parsedTimes[id];
    return [id, typeof timestamp === "number" && Number.isFinite(timestamp) && timestamp > 0 ? timestamp : now];
  }));
  return pruneSavedItems(ids, savedAt, now);
}

/** Add a product with a fresh timestamp, or remove it and its timestamp. */
export function toggleSavedItem(snapshot, id, now) {
  if (snapshot.ids.includes(id)) {
    return {
      ids: snapshot.ids.filter((savedId) => savedId !== id),
      savedAt: Object.fromEntries(Object.entries(snapshot.savedAt).filter(([savedId]) => savedId !== id)),
    };
  }
  return { ids: [...snapshot.ids, id], savedAt: { ...snapshot.savedAt, [id]: now } };
}
