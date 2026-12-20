export interface PrivateSellerDocumentKeys {
  keys: string[];
  unsafeKeys: string[];
}

export function collectPrivateSellerDocumentKeys(
  profile: unknown,
  ownerId: string,
): PrivateSellerDocumentKeys;

export function collectComplaintEvidenceKeys(
  complaints: unknown,
  ownerId: string,
): string[];
