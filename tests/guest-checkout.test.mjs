import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const guestSession = read("../src/lib/guest-session.ts");
const guestSessionRoute = read("../src/app/api/guest/session/route.ts");
const guestOrdersRoute = read("../src/app/api/guest/orders/route.ts");
const productsRoute = read("../src/app/api/products/route.ts");
const guestAccessRoute = read("../src/app/api/guest/orders/access/route.ts");
const cartPage = read("../src/app/cart/page.tsx");
const homePage = read("../src/app/HomePageClient.tsx");
const checkoutSummaryRoute = read("../src/app/api/orders/[id]/summary/route.ts");
const paymentInitRoute = read("../src/app/api/payments/paystack/initialize/route.ts");
const paymentVerifyRoute = read("../src/app/api/payments/paystack/verify/route.ts");
const guestOrderPage = read("../src/app/guest-order/page.tsx");
const expiryRoute = read("../src/app/api/cron/expire-unpaid-orders/route.ts");
const checkoutPage = read("../src/app/checkout/page.tsx");
const paymentCallbackPage = read("../src/app/checkout/callback/page.tsx");

test("guest session uses high-entropy HttpOnly SameSite cookies and stores only token hashes", () => {
  assert.match(guestSession, /randomBytes\(32\)\.toString\("base64url"\)/);
  assert.match(guestSessionRoute, /httpOnly:\s*true/);
  assert.match(guestSessionRoute, /sameSite:\s*"lax"/);
  assert.match(guestSessionRoute, /GUEST_SESSION_COOKIE/);
  assert.match(guestSession, /hashGuestSessionToken/);
  assert.match(guestSession, /hashGuestOrderAccessToken/);
  assert.match(guestSession, /timingSafeEqual/);
  assert.match(guestSession, /expiresAt\.getTime\(\) <= Date\.now\(\)/);
});

test("guest checkout creates no permanent account and recalculates live prices, commission, shipping, and stock", () => {
  assert.match(guestOrdersRoute, /getGuestSessionHash\(request\)/);
  assert.match(guestOrdersRoute, /guestEmail:\s*email/);
  assert.match(guestOrdersRoute, /guestSessionHash/);
  assert.match(guestOrdersRoute, /calculateProductPricing/);
  assert.match(guestOrdersRoute, /calculateOrderPlatformFee/);
  assert.match(guestOrdersRoute, /role: "seller", sellerStatus: "approved"/);
  assert.match(guestOrdersRoute, /collection\("seller_profiles"\)/);
  assert.match(guestOrdersRoute, /calculateStandardShippingFee/);
  assert.match(guestOrdersRoute, /stock:\s*\{\s*\$gte:\s*item\.quantity\s*\}/);
  assert.match(guestOrdersRoute, /session\.withTransaction/);
  assert.doesNotMatch(guestOrdersRoute, /collection\("users"\)\.insertOne/);
  assert.doesNotMatch(guestOrdersRoute, /body\.items\s*\|\|\s*\[\]/);
});

test("ordinary guest checkout has no OTP gate and sends a secure email order-access link", () => {
  assert.doesNotMatch(guestOrdersRoute, /\b(?:otp|verificationCode|emailVerified|phoneVerified)\b/i);
  assert.match(guestOrdersRoute, /validEmail\(email\)/);
  assert.match(guestOrdersRoute, /sendBrevoEmail/);
  assert.match(guestOrdersRoute, /guestAccessEmailSent/);
  assert.match(guestOrdersRoute, /accessUrl\.hash\s*=\s*accessToken/);
  assert.match(guestAccessRoute, /guestAccessExpiresAt:\s*\{\s*\$gt:\s*now\s*\}/);
  assert.match(guestAccessRoute, /httpOnly:\s*true/);
  assert.match(guestAccessRoute, /timingSafeEqual/);
});

test("guest cart restoration fetches bounded product IDs through the approved public catalogue", () => {
  assert.match(productsRoute, /rawIds.length > 60/);
  assert.ok(productsRoute.includes("baseFilter._id = { $in: requestedIds }"));
  assert.match(productsRoute, /role: "seller", sellerStatus: "approved"/);
  assert.ok(cartPage.includes("/api/products?ids="));
});

test("guest access token is not returned by the API and is exchanged for an expiring HttpOnly cookie", () => {
  assert.match(guestOrdersRoute, /guestAccessTokenHash/);
  assert.match(guestOrdersRoute, /accessUrl\.hash\s*=\s*accessToken/);
  assert.match(guestAccessRoute, /guestAccessExpiresAt:\s*\{\s*\$gt:\s*now\s*\}/);
  assert.match(guestAccessRoute, /httpOnly:\s*true/);
  assert.match(guestAccessRoute, /GUEST_ORDER_ACCESS_COOKIE_PREFIX/);
  assert.match(guestOrderPage, /window\.location\.hash/);
  assert.match(guestOrderPage, /window\.history\.replaceState/);
  assert.match(guestOrderPage, /\/api\/guest\/orders\/access/);
  assert.doesNotMatch(guestOrdersRoute, /guestAccessToken:\s*accessToken/);
});

test("homepage and cart permit anonymous shoppers and retain guest cart edits locally", () => {
  assert.ok((homePage.match(/href="\/cart"/g) || []).length >= 3);
  assert.match(cartPage, /fetch\("\/api\/guest\/session"/);
  assert.match(cartPage, /if\(isGuest\)/);
  assert.match(cartPage, /window\.localStorage\.setItem\("kejetia-market-cart"/);
  assert.match(cartPage, /fetch\(isGuest\?"\/api\/guest\/orders":"\/api\/orders"/);
  assert.doesNotMatch(cartPage, /window\.location\.replace\("\/account\?returnTo=%2Fcart"\)/);
  assert.match(cartPage, /guestEmail/);
  assert.match(checkoutPage, /Guest checkout/);
});

test("guest order summary and Paystack payment operations verify ownership rather than trusting an order ID", () => {
  assert.match(checkoutSummaryRoute, /isGuestOrderAuthorized\(request,\s*id,\s*order\)/);
  assert.match(paymentInitRoute, /isGuestOrderAuthorized\(request,\s*orderId,\s*order\)/);
  assert.match(paymentVerifyRoute, /isGuestOrderAuthorized\(request,\s*orderId,\s*order\)/);
  assert.match(paymentInitRoute, /typeof order\.guestEmail === "string"/);
  assert.match(paymentInitRoute, /callback\.searchParams\.set\("guest", "1"\)/);
  assert.match(paymentCallbackPage, /params\.get\("guest"\)/);
});

test("Paystack verification checks the server transaction, exact amount, currency, and status before marking paid", () => {
  assert.match(paymentVerifyRoute, /api\.paystack\.co\/transaction\/verify/);
  assert.match(paymentVerifyRoute, /data\?\.status !== "success"/);
  assert.match(paymentVerifyRoute, /verifiedAmount !== expectedAmount/);
  assert.match(paymentVerifyRoute, /String\(data\.currency\)\.toUpperCase\(\)/);
  assert.match(paymentVerifyRoute, /String\(data\.reference\) !== reference/);
  assert.match(paymentVerifyRoute, /markOrderPaid\(/);
});

test("unpaid guest orders continue to use inventory restoration without in-app notifications to a missing user", () => {
  assert.match(guestOrdersRoute, /status:\s*"pending_payment"/);
  assert.match(guestOrdersRoute, /inventoryRestored:\s*false/);
  assert.match(expiryRoute, /if \(expiredInCommittedTransaction && candidate\.buyerId\)/);
});

test("guest checkout validates the public app URL before committing orders or reserving stock", () => {
  assert.match(guestOrdersRoute, /function getPublicAppBaseUrl\(request: Request\): URL \| null/);
  assert.match(guestOrdersRoute, /process\.env\.NODE_ENV === "production" && url\.protocol !== "https:"/);
  assert.match(guestOrdersRoute, /if \(!appBaseUrl\)[\s\S]*?status: 503/);
  assert.ok(guestOrdersRoute.indexOf("if (!appBaseUrl)") < guestOrdersRoute.indexOf("session.withTransaction"));
  assert.match(guestOrdersRoute, /new URL\("\/guest-order", appBaseUrl\)/);
});

test("Paystack initialization validates callback URL before claiming a payment reference", () => {
  assert.match(paymentInitRoute, /function getPublicAppBaseUrl\(request: Request\): URL \| null/);
  assert.match(paymentInitRoute, /if \(!appBaseUrl\)[\s\S]*?status: 503/);
  assert.ok(paymentInitRoute.indexOf("if (!appBaseUrl)") < paymentInitRoute.indexOf('const claim = await db.collection("orders").updateOne'));
  assert.ok(paymentInitRoute.indexOf('new URL("/checkout/callback", appBaseUrl)') < paymentInitRoute.indexOf('const claim = await db.collection("orders").updateOne'));
  assert.match(paymentInitRoute, /callback\.searchParams\.set\("orderId"/);
});
