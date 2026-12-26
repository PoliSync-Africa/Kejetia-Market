import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const productRoute = read("../src/app/api/seller/products/[id]/route.ts");
const sellerPage = read("../src/app/seller/page.tsx");
const catalogueRoute = read("../src/app/api/products/route.ts");

test("listing edits are scoped to the authenticated owner and validated fields", () => {
  assert.doesNotMatch(productRoute, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  assert.match(productRoute, /user\.role === "staff" \|\| user\.sellerStatus === "suspended"/);
  assert.match(productRoute, /findOne\(\{ _id: new ObjectId\(id\), sellerId: user\._id\.toString\(\) \}\)/);
  assert.match(productRoute, /Product name must be between 1 and 160 characters/);
  assert.match(productRoute, /Product description must be between 1 and 4,000 characters/);
  assert.match(productRoute, /Product price must be a positive amount in GHS/);
  assert.match(productRoute, /Provide up to five valid image URLs/);
  assert.match(productRoute, /updateResult\.matchedCount !== 1/);
});

test("active percentage discounts remain consistent with seller price edits", () => {
  assert.match(productRoute, /if \(hasPrice && !hasPromotion && !endPromotion/);
  assert.match(productRoute, /updates\.promotion = \{ \.\.\.existing\.promotion, discountPrice \}/);
  assert.match(productRoute, /End the current discount promotion before changing this price/);
  assert.match(productRoute, /const listPrice = Math\.round\(Number\(updates\.price \?\? existing\.price\) \* 100\) \/ 100/);
});

test("seller cannot reactivate subscription-expired or moderation-controlled listings by editing details", () => {
  assert.match(productRoute, /const sellerManageableStatuses = \["active", "paused"\]/);
  assert.match(productRoute, /if \(!sellerManageableStatuses\.includes\(String\(existing\.status\)\)\)/);
  assert.match(productRoute, /Listings that are inactive, awaiting review, or blocked by moderation/);
  assert.match(productRoute, /subscription renewal/);
});

test("seller detail edits always require review, including paused listings and resume requests", () => {
  assert.match(
    productRoute,
    /if \(hasProductDetails\) \{\s*const reviewReturnStatus = existing\.status === "paused" \? "paused" : "active";\s*updates\.reviewReturnStatus = reviewReturnStatus;\s*updates\.status = "pending_review";/
  );
  assert.doesNotMatch(productRoute, /if \(existing\.status === "active" && hasProductDetails\)/);
});

test("seller edits preserve active or paused visibility intent and report moderation accurately", () => {
  assert.match(productRoute, /const reviewReturnStatus = existing\.status === "paused" \? "paused" : "active"/);
  assert.match(productRoute, /updates\.reviewReturnStatus = reviewReturnStatus/);
  assert.match(productRoute, /Product details saved and submitted for approval/);
  assert.match(productRoute, /listing remains hidden until an authorised moderator approves it/);
});

test("seller delete is a soft archive and preserves order history", () => {
  assert.match(productRoute, /export async function DELETE/);
  assert.match(productRoute, /status: "archived"/);
  assert.match(productRoute, /archivedAt: new Date\(\)/);
  assert.match(productRoute, /Soft-archive instead of hard deletion/);
  assert.doesNotMatch(productRoute, /products\.deleteOne\(/);
  assert.match(productRoute, /sellerId: user\._id\.toString\(\), status: \{ \$ne: "archived" \}/);
});

test("seller photo URL lists split on real newlines", () => {
  assert.equal((sellerPage.match(/draft\.images\.split\(\/\\r\?\\n\/\)/g) || []).length, 3);
});

test("seller workspace exposes editing, photo replacement, pause/resume, and archive actions", () => {
  assert.match(sellerPage, /Edit details/);
  assert.match(sellerPage, /Save product details/);
  assert.match(sellerPage, /uploadExistingProductPhoto/);
  assert.match(sellerPage, /Pause listing/);
  assert.match(sellerPage, /Resume listing/);
  assert.match(sellerPage, /Archive product/);
  assert.match(sellerPage, /method: "DELETE"/);
});

test("paused and archived products are excluded from the public catalogue", () => {
  assert.match(catalogueRoute, /const baseFilter: Record<string, unknown> = \{ status: "active" \}/);
});
