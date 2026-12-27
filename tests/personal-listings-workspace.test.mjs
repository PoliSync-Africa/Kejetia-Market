import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const sell = read("../src/app/sell/page.tsx");
const api = read("../src/app/api/listings/route.ts");
const onboarding = read("../src/app/seller/onboarding/page.tsx");
const uploads = read("../src/app/api/uploads/route.ts");
const styles = read("../src/app/sell/personal-listings.css");
const catalogue = read("../src/app/api/products/route.ts");
const productDetail = read("../src/app/api/products/[id]/route.ts");
const publicPage = read("../src/lib/public-product-page.ts");

test("personal ad composer opens at Step 1 of 5: Photos with camera and multi-photo upload", () => {
  assert.match(sell, /const STEPS = \["Photos", "Details", "Price", "Location & contact", "Review"\]/);
  assert.match(sell, /STEP \{step\+1\} OF 5/);
  assert.match(sell, /Add photos/);
  assert.match(sell, /Take photo/);
  assert.match(sell, /capture="environment"/);
  assert.match(sell, /slice\(0,5\)/);
  assert.match(sell, /Ad quality/);
  assert.match(sell, /screen === "post" && authenticated/);
  assert.match(sell, /screen === "my-ads" && <section className="dashboard-card my-ads-panel"/);
  assert.match(sell, /Back to My Ads/);
});

test("My Ads exposes all five status filters, search and no fabricated activity metrics", () => {
  for (const label of ["All", "Ready", "Drafts", "Paused", "Sold"]) assert.match(sell, new RegExp(`"${label}"`));
  assert.match(sell, /Search your ads/);
  assert.match(sell, /Post without a shop/);
  assert.doesNotMatch(sell, /Listing views|Call clicks|WhatsApp taps|Message enquiries/);
  assert.match(sell, /updateStatus\(item,"paused"\)/);
  assert.match(sell, /updateStatus\(item,"sold"\)/);
});

test("personal ad drafts autosave to the authenticated account and are owner-scoped", () => {
  assert.match(sell, /intent:"draft"/);
  assert.match(sell, /Draft saved/);
  assert.match(api, /marketplace_listing_drafts/);
  assert.match(api, /userId: user\._id/);
  assert.match(api, /export async function DELETE/);
  assert.match(api, /export async function PATCH/);
  assert.match(api, /sellerId: user\._id\.toString\(\), sellerMode: "personal"/);
});

test("personal ads require moderation, photos, age confirmation and support up to five uploaded images", () => {
  assert.match(api, /images = safeImages\(body\.images\)/);
  assert.match(api, /images\.length === 0/);
  assert.match(api, /ageConfirmed = body\.ageConfirmed === true/);
  assert.match(api, /status: "pending_review"/);
  assert.match(api, /sellerMode: "personal"/);
  assert.match(api, /region, town: townCity/);
  assert.match(catalogue, /personalPhone: item.sellerPhone \|\| sellerUser\?\.phone/);
  assert.match(productDetail, /personalPhone: product.sellerPhone \|\| sellerUser\.phone/);
  assert.match(publicPage, /product\.sellerWhatsappPhone/);
  assert.match(uploads, /\["buyer", "seller"\]\.includes\(user\.role\) && user\.sellerStatus !== "suspended"/);
  assert.match(uploads, /approvedShopAccount = user\.role === "seller" && user\.sellerStatus === "approved"/);
});

test("optional shop setup stays on the same account and does not require payout or identity documents", () => {
  assert.match(onboarding, /Set up a shop/);
  assert.match(onboarding, /Optional/);
  assert.match(onboarding, /Post without a shop/);
  assert.match(onboarding, /mode,shopName,description/);
  assert.match(onboarding, /useState\(false\)/);
  assert.match(onboarding, /whatsappSameAsPhone/);
  assert.doesNotMatch(onboarding, /ghanaCardNumber|payoutMethod|payoutAccountNumber|passportPhoto|trainingCourse/);
});

test("390px mobile filter bar scrolls horizontally without page-level horizontal overflow", () => {
  assert.match(styles, /\.my-ads-filters\{[^}]*flex-wrap:nowrap/);
  assert.match(styles, /\.my-ads-filters\{[^}]*overflow-x:auto/);
  assert.match(styles, /\.my-ads-filters button\{[^}]*flex:0 0 auto/);
  assert.match(styles, /\.personal-listings-page\{[^}]*overflow-x:clip/);
  assert.match(styles, /@media\(max-width:600px\)/);
});


test("one general signup account can buy, post listings and access advertising without vendor registration", () => {
  const signup = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");
  const account = readFileSync(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");
  const sellPage = readFileSync(new URL("../src/app/sell/page.tsx", import.meta.url), "utf8");
  assert.match(signup, /one general account/i);
  assert.match(signup, /body\.accountType === "seller"/);
  assert.match(account, /Kejetia member account · Buying · Selling · Advertising/);
  assert.match(account, /href="\/advertise"/);
  assert.match(sellPage, /at least 18 years old to post this advertisement/);
  assert.doesNotMatch(sellPage, /window\.location\.replace\("\/seller"\)/);
  assert.doesNotMatch(api, /Use Vendor Centre to post under your approved shop and subscription/);
  assert.doesNotMatch(api, /Use Vendor Centre to manage approved shop listings/);
});
