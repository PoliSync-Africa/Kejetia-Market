import type { Db } from "mongodb";

/**
 * Run this explicitly during a controlled setup/migration task, not on every
 * request. Unique slug and text indexes support the catalogue API.
 */
export async function ensureProductIndexes(db: Db) {
  const products = db.collection("products");
  await products.createIndex({ slug: 1 }, { unique: true, name: "product_slug_unique" });
  await products.createIndex({ status: 1, featured: -1, createdAt: -1 }, { name: "active_featured_recent" });
  await products.createIndex({ name: "text", description: "text", category: "text" }, { name: "product_search_text" });
  await products.createIndex({ sellerId: 1, status: 1, updatedAt: -1 }, { name: "seller_products_status" });
}
