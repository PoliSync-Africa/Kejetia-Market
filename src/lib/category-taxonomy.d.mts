/** Type declarations for the shared JavaScript category taxonomy. */
export const MARKETPLACE_CATEGORY_NAMES: readonly string[];
export function normalizeMarketplaceCategory(value: unknown): string;
export function isMarketplaceCategory(value: unknown): boolean;
export function marketplaceCategoryAliases(value: unknown): string[];
