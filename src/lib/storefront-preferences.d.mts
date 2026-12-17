export type ShopperPreferences = { categories: Record<string, number>; stores: Record<string, number> };
type PreferenceProduct = { category?: string | null; storeName?: string | null };
export const PREFERENCE_STORAGE_KEY: string;
export function emptyPreferences(): ShopperPreferences;
export function parsePreferences(raw: unknown): ShopperPreferences;
export function recordProductView(preferences: ShopperPreferences, product: PreferenceProduct | null | undefined): ShopperPreferences;
export function preferenceScore(product: PreferenceProduct, preferences: ShopperPreferences, savedProducts?: readonly PreferenceProduct[]): number;
export function rankProductsByPreference<T extends PreferenceProduct>(products: T[], preferences: ShopperPreferences, savedProducts?: readonly PreferenceProduct[]): T[];
