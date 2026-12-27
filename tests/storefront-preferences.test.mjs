import test from "node:test";
import assert from "node:assert/strict";
import { emptyPreferences, parsePreferences, recordProductView, rankProductsByPreference } from "../src/lib/storefront-preferences.mjs";
const products = [
  { id: "a", category: "Fashion", storeName: "Ama Wear" },
  { id: "b", category: "Groceries", storeName: "Fresh Stall" },
  { id: "c", category: "Computing", storeName: "Byte Shop" },
  { id: "d", category: "Groceries", storeName: "Other Stall" },
];
const ids = list => list.map(item => item.id).join("");
test("a shopper with no saved or viewed products sees the marketplace's own order", () => {
  assert.equal(rankProductsByPreference(products, emptyPreferences()), products);
});
test("categories the shopper opened come first, and the rest keep their order", () => {
  const prefs = recordProductView(emptyPreferences(), { category: "Groceries", storeName: "" });
  assert.equal(ids(rankProductsByPreference(products, prefs)), "bdac");
});
test("saved products count more than viewed ones, and a saved store beats its category alone", () => {
  const prefs = recordProductView(emptyPreferences(), { category: "Computing", storeName: "Byte Shop" });
  assert.equal(ids(rankProductsByPreference(products, prefs, [{ category: "Groceries", storeName: "Other Stall" }])), "dbca");
});
test("stored preferences that are damaged are ignored instead of breaking the page", () => {
  assert.deepEqual(parsePreferences("not json"), emptyPreferences());
  assert.deepEqual(parsePreferences('{"categories":{"Fashion":2,"x":"bad"},"stores":null}'), { categories: { fashion: 2 }, stores: {} });
});
