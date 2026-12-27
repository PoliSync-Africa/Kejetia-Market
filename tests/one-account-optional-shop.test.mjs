import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolveVendorListingDisplay } from "../src/lib/vendor-listing-display.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("signed-in members can manage their own listings without a seller-role gate", () => {
  const productsApi = read("../src/app/api/seller/products/route.ts");
  const productApi = read("../src/app/api/seller/products/[id]/route.ts");
  const directDealsApi = read("../src/app/api/direct-deals/route.ts");
  const analyticsApi = read("../src/app/api/seller/analytics/route.ts");
  const leadsApi = read("../src/app/api/seller/analytics/leads/route.ts");

  assert.doesNotMatch(productsApi, /user\.role !== "seller"/);
  assert.doesNotMatch(productApi, /user\.role !== "seller"/);
  assert.match(productsApi, /ensurePersonalSellerProfile/);
  const personalSelling = read("../src/lib/personal-selling.ts");
  assert.match(personalSelling, /set\.vendorSubscription = \{[\s\S]*status: "pending_first_listing"/);
  assert.match(personalSelling, /status: "approved"/);
  assert.match(personalSelling, /profile.status !== "approved"/);
  assert.doesNotMatch(personalSelling, /role: "seller"/);
  assert.doesNotMatch(directDealsApi, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  const dealsPage = read("../src/app/seller/direct-deals/page.tsx");
  assert.doesNotMatch(dealsPage, /authData\.user\?\.role !== "seller"/);
  assert.match(dealsPage, /item\.viewerIsVendor/);
  assert.doesNotMatch(analyticsApi, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  assert.doesNotMatch(leadsApi, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
});

test("personal listing contact details fall back without merging phone and WhatsApp", () => {
  const productsApi = read("../src/app/api/products/route.ts");
  const productApi = read("../src/lib/public-product-page.ts");
  const displayPath = new URL("../src/lib/vendor-listing-display.ts", import.meta.url);
  assert.ok(existsSync(displayPath), "the shared personal/shop display fallback helper must exist");
  const displayHelper = readFileSync(displayPath, "utf8");

  assert.match(displayHelper, /shopName/);
  assert.match(displayHelper, /displayName|firstName/);
  assert.match(displayHelper, /shopPhone/);
  assert.match(displayHelper, /shopWhatsapp/);
  assert.match(displayHelper, /personalWhatsapp/);
  assert.match(displayHelper, /listingRegion/);
  assert.match(displayHelper, /listingTown/);
  assert.match(productsApi, /resolveVendorListingDisplay/);
  assert.match(productApi, /resolveVendorListingDisplay/);
  assert.match(displayHelper, /Deliberately do not fall back to phone/);
  const personal = resolveVendorListingDisplay({
    displayName: "Ama Mensah",
    personalPhone: "+233241234567",
    personalWhatsapp: "",
    listingRegion: "Ashanti",
    listingTown: "Kumasi",
  });
  assert.deepEqual(personal, {
    sellerName: "Ama Mensah",
    phone: "+233241234567",
    whatsappPhone: "",
    region: "Ashanti",
    town: "Kumasi",
    location: "Kumasi, Ashanti",
  });
  const shop = resolveVendorListingDisplay({
    shopName: "Ama's Shop",
    shopPhone: "+233201234567",
    shopWhatsapp: "",
    personalPhone: "+233241234567",
    personalWhatsapp: "",
  });
  assert.equal(shop.sellerName, "Ama's Shop");
  assert.equal(shop.phone, "+233201234567");
  assert.equal(shop.whatsappPhone, "", "a blank WhatsApp number must not fall back to the call number");
});

test("seller onboarding is one-screen optional shop setup with a skip path", () => {
  const onboarding = read("../src/app/seller/onboarding/page.tsx");
  const sellPage = read("../src/app/sell/page.tsx");
  assert.doesNotMatch(onboarding, /const STEPS = \[/);
  assert.match(onboarding, /redirect\("\/sell"\)/);
  assert.match(sellPage, /Set up a shop \(optional\)/);
  assert.match(sellPage, /Use my shop profile on this listing/);
  assert.match(sellPage, /Call number/);
  assert.match(sellPage, /WhatsApp number \(optional\)/);
  assert.doesNotMatch(sellPage, /Payout Setup|Passport-size photo|Ghana Card front|Ghana Card back/);
  const activationApi = read("../src/app/api/seller/activate/route.ts");
  assert.match(activationApi, /ensurePersonalSellerProfile/);
  assert.doesNotMatch(activationApi, /payoutMethod|bankAccount|momoNumber|ghanaCardNumber/);
  const statusApi = read("../src/app/api/seller/onboard/route.ts");
  assert.match(statusApi, /shopPhone:profile/);
  assert.match(statusApi, /shopWhatsapp:profile/);
});

test("Vendor Centre is available to signed-in personal sellers without changing approved-shop status", () => {
  const page = read("../src/app/seller/page.tsx");
  assert.doesNotMatch(page, /window\.location\.replace\("\/seller\/onboarding"\)/);
  assert.match(page, /canManageListings/);
  assert.match(page, /sellerStatus === "approved"/);
});
