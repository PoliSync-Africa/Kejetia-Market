import test from "node:test";
import assert from "node:assert/strict";
import {
  SAVED_ITEM_LIFESPAN_MS,
  pruneSavedItems,
  restoreSavedItems,
  toggleSavedItem,
} from "../src/lib/saved-items.mjs";

const NOW = Date.parse("2026-12-20T00:00:00.000Z");

test("a saved item is removed after 24 hours while a newer item remains", () => {
  const result = pruneSavedItems(
    ["old", "new"],
    { old: NOW - 25 * 60 * 60 * 1000, new: NOW - 60 * 60 * 1000 },
    NOW,
  );
  assert.deepEqual(result, { ids: ["new"], savedAt: { new: NOW - 60 * 60 * 1000 } });
});

test("a saved item expires at exactly 24 hours", () => {
  const result = pruneSavedItems(["product"], { product: NOW - SAVED_ITEM_LIFESPAN_MS }, NOW);
  assert.deepEqual(result, { ids: [], savedAt: {} });
});

test("legacy saved IDs start a fresh 24-hour lifetime when first restored", () => {
  const result = restoreSavedItems(JSON.stringify(["one", "two", "one"]), null, NOW);
  assert.deepEqual(result, { ids: ["one", "two"], savedAt: { one: NOW, two: NOW } });
});

test("saving an item again starts a new 24-hour lifetime", () => {
  const saved = toggleSavedItem({ ids: [], savedAt: {} }, "product", NOW - 25 * 60 * 60 * 1000);
  const removed = toggleSavedItem(saved, "product", NOW);
  const savedAgain = toggleSavedItem(removed, "product", NOW);
  assert.deepEqual(savedAgain, { ids: ["product"], savedAt: { product: NOW } });
  assert.deepEqual(pruneSavedItems(savedAgain.ids, savedAgain.savedAt, NOW + 23 * 60 * 60 * 1000).ids, ["product"]);
});

test("invalid stored JSON does not prevent the wishlist from opening", () => {
  assert.deepEqual(restoreSavedItems("not-json", "not-json", NOW), { ids: [], savedAt: {} });
});
