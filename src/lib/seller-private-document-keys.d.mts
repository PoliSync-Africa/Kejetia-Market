export interface PrivateSellerDocumentKeys {
  keys: string[];
  unsafeKeys: string[];
}

export function collectPrivateSellerDocumentKeys(
  profile: unknown,
  ownerId: string,
): PrivateSellerDocumentKeys;
