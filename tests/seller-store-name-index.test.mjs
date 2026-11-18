import test from "node:test";
import assert from "node:assert/strict";
import { hasExpectedSellerStoreNameIndex } from "../src/lib/seller-store-name.ts";

const expectedIndex = {
  name: "uniq_seller_store_name_normalized",
  unique: true,
  key: { storeNameNormalized: 1 },
  partialFilterExpression: { storeNameNormalized: { $type: "string" } }
};

test("accepts only the exact migration-owned seller shop-name index", () => {
  assert.equal(hasExpectedSellerStoreNameIndex(structuredClone(expectedIndex)), true);
});

test("rejects an index with additional partial-filter fields", () => {
  assert.equal(hasExpectedSellerStoreNameIndex({
    ...structuredClone(expectedIndex),
    partialFilterExpression: {
      storeNameNormalized: { $type: "string" },
      status: "approved"
    }
  }), false);
});

test("rejects an index with additional operators inside the normalized-name filter", () => {
  assert.equal(hasExpectedSellerStoreNameIndex({
    ...structuredClone(expectedIndex),
    partialFilterExpression: { storeNameNormalized: { $type: "string", $gt: "" } }
  }), false);
});

test("rejects alternate index semantics and wrong index identity", () => {
  assert.equal(hasExpectedSellerStoreNameIndex({ ...structuredClone(expectedIndex), collation: { locale: "en", strength: 2 } }), false);
  assert.equal(hasExpectedSellerStoreNameIndex({ ...structuredClone(expectedIndex), sparse: true }), false);
  assert.equal(hasExpectedSellerStoreNameIndex({ ...structuredClone(expectedIndex), key: { storeNameNormalized: 1, status: 1 } }), false);
  assert.equal(hasExpectedSellerStoreNameIndex({ ...structuredClone(expectedIndex), name: "other_index" }), false);
  assert.equal(hasExpectedSellerStoreNameIndex({ ...structuredClone(expectedIndex), unique: false }), false);
});
