import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const productDetailRoute = read("../src/app/api/products/[id]/route.ts");
const productDetailPage = read("../src/app/product/[slug]/page.tsx");
const publicProductPage = read("../src/lib/public-product-page.ts");

test("product detail directs buyers to the seller instead of adding to cart", () => {
  const modalStart = homepage.indexOf("{selectedProduct &&");
  const modalEnd = homepage.indexOf("\n      })()}", modalStart);
  assert.notEqual(modalStart, -1, "product detail modal should exist");
  assert.notEqual(modalEnd, -1, "product detail modal should have a clear boundary");
  const modal = homepage.slice(modalStart, modalEnd);

  // The storefront uses translation keys for these labels, so assert the
  // semantic contact controls rather than hard-coded English copy.
  assert.match(modal, /t\("contactSellerHeading"\)/);
  assert.match(modal, /t\("callSeller"\)/);
  assert.match(modal, /t\("whatsappSeller"\)/);
  assert.match(modal, /t\("messageSeller"\)/);
  assert.match(modal, /href=\{"tel:" \+ \(vendorContact\?\.phone \?\? ""\)\}/,
    "seller phone links should remain null-safe");
  assert.match(modal, /contactSellerOnWhatsApp\(detail\)/);
  assert.match(homepage, /https:\/\/wa\.me\//);
  assert.match(modal, /href=\{"\/messages\?productId=" \+ encodeURIComponent\(detail\.id\)\}/,
    "buyers should be able to message the seller about the selected listing");
  assert.doesNotMatch(modal, /addToCart\(detail\.id\)/,
    "product detail must not initiate a cart/checkout action");
  assert.match(modal, /Seller contact details are not available for this listing yet\./,
    "missing seller contact details should be communicated without fabricating contact data");
});

test("direct seller contact comes only from an eligible public seller listing", () => {
  assert.match(productDetailRoute, /status:\s*"active"/);
  assert.match(productDetailRoute, /role: \{ \$in: \["buyer", "seller"\] \}, sellerStatus: "approved"/);
  assert.match(productDetailRoute, /status:\s*"approved",\s*\$or:/);
  assert.match(productDetailRoute, /sellerProfile\.status !== "approved"/);
  assert.match(productDetailRoute, /ALLOWED_BUSINESS_TYPES\.includes/);
  assert.match(productDetailRoute, /vendorSubscription/);
  assert.match(productDetailRoute, /resolveVendorListingDisplay/);
  assert.match(productDetailRoute, /if \\(product\\.sellerMode === "personal"\\)/);
  assert.match(productDetailRoute, /product\\.sellerPhone[\\s\\S]*owner\\.phone/);
  assert.match(productDetailRoute, /product\\.sellerWhatsappPhone/);
  assert.match(productDetailRoute, /if \\(product\\.sellerMode === "shop"\\)/);
  assert.match(productDetailRoute, /personalPhone: product\\.sellerPhone \\|\\| owner\\.phone/);
  assert.match(productDetailRoute, /personalWhatsapp: product\\.sellerWhatsappPhone \\|\\| owner\\.whatsappPhone/);
  assert.match(productDetailRoute, /shopWhatsapp: sellerProfile\\.whatsappSameAsPhone !== false/);
  assert.match(productDetailRoute, /vendorContact: \{ phone: display\.phone, whatsappPhone: display\.whatsappPhone/);
  assert.doesNotMatch(productDetailRoute, /whatsappSameAsPhone \? phone : ""/);
  assert.match(productDetailRoute, /"Cache-Control":\s*"no-store"/);
});


test("seller contact includes a multilingual interactive conversation starter rail", () => {
  assert.match(homepage, /conversationStarters = language === "tw"/, "suggestions should support Asante Twi");
  assert.match(homepage, /language === "fr"/, "suggestions should support French");
  assert.match(homepage, /conversation-starters-rail/, "suggestions should render in a horizontal rail");
  assert.match(homepage, /onTouchStart/, "touch interaction should pause automatic movement");
  assert.match(homepage, /onMouseDown/, "mouse dragging should be supported");
  assert.match(homepage, /prefers-reduced-motion: reduce/, "automatic movement should respect reduced-motion preferences");
  assert.match(homepage, /conversationStarterDirectionRef\.current = -1/, "automatic movement should reverse at the end instead of jumping to the start");
  assert.match(homepage, /onFocusCapture=\{\(\) => \{ conversationStarterPauseRef\.current = true; \}\}/, "automatic movement should pause for keyboard focus");
  assert.match(homepage, /onMouseLeave=\{\(\) => \{\s*if \(!conversationStarterDragRef\.current\.moved\) conversationStarterPauseRef\.current = false;/, "leaving during a drag should keep auto-scroll paused");
  assert.match(homepage, /window\.addEventListener\("mouseup", finishConversationStarterDrag\)/, "releasing the mouse outside the rail should finish dragging");
  assert.match(homepage, /conversationStarterSuppressClickRef\.current = false;\s*conversationStarterDragRef\.current = \{ x: event\.clientX/, "a new drag should clear stale click suppression");
  assert.match(homepage, /&suggestion=/, "selected questions should be passed to the message composer");
});

test("suggested seller question pre-fills the message composer", () => {
  const messagesClient = read("../src/components/MessagesClient.tsx");
  assert.match(messagesClient, /params\.get\("suggestion"\)/);
  assert.match(messagesClient, /setDraft\(suggestion\.slice\(0, 2000\)\)/);
});

test("public product detail pages display available seller phone, WhatsApp and in-platform messaging", () => {
  assert.match(publicProductPage, /phone: 1, whatsappPhone: 1, whatsappSameAsPhone: 1/);
  assert.match(publicProductPage, /vendorContact: \{/);
  assert.match(productDetailPage, /Contact the seller directly/);
  assert.match(productDetailPage, /href=\{"tel:" \+ vendorPhone\}/);
  assert.match(productDetailPage, /https:\/\/wa\.me\//);
  assert.match(productDetailPage, /\/messages\?productId=/);
  assert.match(productDetailPage, /Kejetia does not collect payment for marketplace purchases/);
});


test("optional shop setup keeps phone and WhatsApp separate by default", () => {
  const onboarding = read("../src/app/seller/onboarding/page.tsx");
  const activationApi = read("../src/app/api/seller/activate/route.ts");
  assert.ok(onboarding.includes('aria-label="Customer contact options"'));
  assert.ok(onboarding.includes("Use one phone number for both calls and WhatsApp"));
  assert.ok(onboarding.includes("useState(false)"));
  assert.ok(onboarding.includes("checked={whatsappSameAsPhone}"));
  assert.ok(onboarding.includes("disabled={whatsappSameAsPhone}"));
  assert.ok(activationApi.includes("const whatsappSameAsPhone = body.whatsappSameAsPhone === true"));
  assert.ok(activationApi.includes("const shopWhatsapp = whatsappSameAsPhone ? (shopPhone || personalPhone) : separateWhatsapp;"));
  assert.ok(activationApi.includes("if (!whatsappSameAsPhone && rawShopWhatsapp && !separateWhatsapp)"));
  assert.ok(activationApi.includes("whatsappPhone: shopWhatsapp"));
});
