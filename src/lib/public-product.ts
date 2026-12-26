const PUBLIC_PRODUCT_FIELDS = [
  "_id",
  "name",
  "slug",
  "description",
  "category",
  "price",
  "currency",
  "images",
  "image",
  "sizes",
  "colors",
  "brand",
  "condition",
  "warranty",
  "shippingInfo",
  "region",
  "town",
  "stock",
  "rating",
  "reviews",
  "featured",
  "createdAt",
  "updatedAt",
  "discountPercent",
  "promotion",
] as const;

const PUBLIC_DERIVED_FIELDS = new Set([
  // Values that are public but computed by the server must override raw database fields.
  "price",
  "discountPercent",
  "seller",
  "previousPrice",
  "promotionLabel",
  "promotion",
  "sellerStoreName",
  "sellerLocation",
  "sellerBusinessType",
  "sellerBusinessVerified",
  "storeName",
]);

/**
 * Build a public catalogue response from an untrusted database document.
 * Keep this allowlist explicit so future internal fields are not exposed by
 * accidentally spreading a MongoDB product record into an API response.
 */
export function toPublicProduct(
  product: Record<string, unknown>,
  publicFields: Record<string, unknown> = {},
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of PUBLIC_PRODUCT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(product, field)) {
      result[field] = product[field];
    }
  }

  for (const [field, value] of Object.entries(publicFields)) {
    if (PUBLIC_DERIVED_FIELDS.has(field) && value !== undefined) result[field] = value;
  }

  return result;
}
