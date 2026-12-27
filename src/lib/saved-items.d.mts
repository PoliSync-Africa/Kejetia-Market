export type SavedItemsSnapshot = {
  ids: string[];
  savedAt: Record<string, number>;
};

export const SAVED_PRODUCTS_KEY: "kejetia-market-saved-products";
export const SAVED_PRODUCT_TIMES_KEY: "kejetia-market-saved-products-saved-at";
export const SAVED_ITEM_LIFESPAN_MS: number;

export function pruneSavedItems(ids: string[], savedAt: Record<string, number>, now: number): SavedItemsSnapshot;
export function restoreSavedItems(idsJson: string | null, timesJson: string | null, now: number): SavedItemsSnapshot;
export function toggleSavedItem(snapshot: SavedItemsSnapshot, id: string, now: number): SavedItemsSnapshot;
