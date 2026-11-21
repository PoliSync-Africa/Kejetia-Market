import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const paystackVerify = read("../src/app/api/payments/paystack/verify/route.ts");
const paystackInitialize = read("../src/app/api/payments/paystack/initialize/route.ts");
const paystackWebhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const flutterwaveInitialize = read("../src/app/api/payments/flutterwave/initialize/route.ts");
const flutterwaveVerify = read("../src/app/api/payments/flutterwave/verify/route.ts");
const flutterwaveWebhook = read("../src/app/api/payments/flutterwave/webhook/route.ts");
const checkoutPage = read("../src/app/checkout/page.tsx");
const orders = read("../src/app/api/orders/route.ts");
const orderSummary = read("../src/app/api/orders/[id]/summary/route.ts");
const cart = read("../src/app/api/cart/route.ts");
const tracking = read("../src/app/api/orders/[id]/tracking/route.ts");
const expiry = read("../src/app/api/cron/expire-unpaid-orders/route.ts");
const expiryWorkflow = read("../.github/workflows/expire-unpaid-orders.yml");
const payments = read("../src/lib/payments.ts");
const marketplace = read("../src/lib/marketplace.ts");
const sellerPage = read("../src/app/seller/page.tsx");

test("seller inventory rejects empty stock or threshold before numeric conversion", () => {
  const emptyInputGuard = sellerPage.indexOf('if (edit.stock.trim() === "" || edit.threshold.trim() === "")');
  const stockConversion = sellerPage.indexOf("const stock = Number(edit.stock);");
  const thresholdConversion = sellerPage.indexOf("const lowStockThreshold = Number(edit.threshold);");

  assert.notEqual(emptyInputGuard, -1, "empty stock/threshold guard must exist");
  assert.ok(emptyInputGuard < stockConversion, "guard must run before stock conversion");
  assert.ok(emptyInputGuard < thresholdConversion, "guard must run before threshold conversion");
  assert.match(sellerPage.slice(emptyInputGuard, stockConversion), /Enter both stock quantity and low-stock alert threshold/);
  assert.equal(Number(""), 0, "documents why empty input must be rejected before Number conversion");
});

test("legacy Paystack references without initialization timestamps are verified before retry", () => {
  assert.match(paystackInitialize, /!Number\.isFinite\(startedAtMs\) \|\| Date\.now\(\) - startedAtMs > recoveryAgeMs/);
  assert.ok(paystackInitialize.includes("transaction/verify/${encodeURIComponent(existingReference)}"));
  assert.match(paystackInitialize, /terminalFailureConfirmed/);
  assert.match(paystackInitialize, /notFoundConfirmed/);
});

test("saved Paystack checkout sessions are verified against the matching order before resume", () => {
  assert.match(paystackInitialize, /function isPaystackAuthorizationUrl/);
  assert.ok(paystackInitialize.includes('url.hostname.toLowerCase() === "checkout.paystack.com"'));
  assert.ok(paystackInitialize.includes("sessionExpectedAmount"));
  assert.ok(paystackInitialize.includes("sessionVerifiedAmount === sessionExpectedAmount"));
  assert.ok(paystackInitialize.includes('String(verifiedSession?.currency || "").toUpperCase() === "GHS"'));
  assert.ok(paystackInitialize.includes("sessionStatus === \"success\""));
  assert.ok(paystackInitialize.includes("resumed: true"));
});

test("Paystack verification and webhook require the exact provider reference", () => {
  assert.match(paystackVerify, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(paystackWebhook, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(paystackVerify, /verifiedAmount\s*!==\s*expectedAmount/);
  assert.match(paystackWebhook, /verifiedAmount\s*!==\s*expectedAmount/);
  assert.match(paystackVerify, /Number\.isSafeInteger\(expectedAmount\)/);
  assert.match(paystackWebhook, /Number\.isSafeInteger\(expectedAmount\)/);
  assert.match(paystackVerify, /String\(data\.currency\)\.toUpperCase\(\)/);
  assert.match(paystackWebhook, /String\(data\.currency\)\.toUpperCase\(\)/);
});

test("Flutterwave is available beside Paystack with verified server-side payment flows", () => {
  for (const route of [flutterwaveInitialize, flutterwaveVerify, flutterwaveWebhook]) {
    assert.ok(route.length > 0);
    assert.match(route, /flutterwave/i);
  }
  assert.match(flutterwaveInitialize, /FLW_SECRET_KEY/);
  assert.match(flutterwaveInitialize, /payment\.provider/);
  assert.match(flutterwaveVerify, /FLW_SECRET_KEY/);
  assert.match(flutterwaveVerify, /tx_ref/);
  assert.match(flutterwaveVerify, /verifiedAmount/);
  assert.match(flutterwaveWebhook, /verifyFlutterwaveSignature/);
  assert.ok(flutterwaveWebhook.includes("/v3/transactions/"));
  assert.match(checkoutPage, /start\("paystack"\)/);
  assert.match(checkoutPage, /start\("flutterwave"\)/);
});

test("Paystack checkout, verification, and webhooks preserve saved order-level commission snapshots", () => {
  for (const route of [paystackInitialize, paystackVerify, paystackWebhook]) {
    assert.ok(route.includes("const savedOrderFeeBps = order.platformFeeBps == null ? undefined : Number(order.platformFeeBps);"));
    assert.ok(route.includes("savedOrderFeeBps)"));
  }
});

test("order summary preserves saved commission rates and zero-valued fees", () => {
  assert.ok(orderSummary.includes("const savedOrderFeeBps = order.platformFeeBps == null ? Number.NaN : Number(order.platformFeeBps);"));
  assert.ok(orderSummary.includes("Number.isSafeInteger(savedOrderFeeBps) && savedOrderFeeBps >= 0 && savedOrderFeeBps <= 10000"));
  assert.ok(orderSummary.includes("const savedPlatformFee = order.platformFee == null ? Number.NaN : Number(order.platformFee);"));
  assert.ok(orderSummary.includes("Number.isFinite(savedPlatformFee) && savedPlatformFee >= 0"));
  assert.ok(orderSummary.includes("calculateOrderPlatformFee(orderItems, platformFeeBps)"));
});

test("Paystack webhooks authenticate signatures and payment marking is state guarded", () => {
  assert.ok(paystackWebhook.includes("verifyPaystackSignature(rawBody"));
  assert.ok(payments.includes('status: "pending_payment"'));
  assert.ok(payments.includes("createIndex({ orderId: 1, type: 1 }, { unique: true"));
  assert.ok(payments.includes("DEFAULT_PLATFORM_FEE_BPS = 500"));
  assert.ok(payments.includes("calculateOrderPayableTotal"));
});

test("checkout uses a database transaction and conditional stock decrement", () => {
  assert.match(orders, /session\.withTransaction/);
  assert.match(orders, /stock:\s*\{\s*\$gte:\s*item\.quantity\s*\}/);
  assert.match(orders, /\$inc:\s*\{ stock: -item\.quantity \}/);
  assert.match(orders, /promotionWindowActive/);
  assert.match(cart, /Authentication required/);
  assert.match(cart, /Not enough stock available/);
});

test("delivery tracking is seller-scoped and requires verified payment", () => {
  assert.match(tracking, /user\.role !== "seller"/);
  assert.match(tracking, /order\.items \|\| \[\]\)\.some\(\(item\) => item\.sellerId === sellerId\)/);
  assert.match(tracking, /paymentStatus !== "paid" && !legacyPaidOrder/);
  assert.match(tracking, /DELIVERY_STATE_REGRESSION/);
});

test("unpaid expiry is scheduled and restores inventory transactionally", () => {
  assert.match(expiryWorkflow, /cron:\s*"2,17,32,47 \* \* \* \*"/);
  assert.match(expiryWorkflow, /secrets\.CRON_SECRET/);
  assert.match(expiryWorkflow, /Authorization: Bearer \$CRON_SECRET/);
  assert.match(expiry, /if \(!authorized\(request\)\)/);
  assert.match(expiry, /providerResult\.status !== "terminal_failure"/);
  assert.match(expiry, /session\.withTransaction/);
  assert.match(expiry, /restoreOrderInventory\(db, current\._id, session\)/);
  assert.match(marketplace, /inventoryRestored:\s*\{\s*\$ne:\s*true\s*\}/);
});

test("unpaid expiry count increments only after a successful transaction callback completes", () => {
  assert.match(expiry, /let expiredInCommittedTransaction = false/);
  assert.match(expiry, /expiredInCommittedTransaction = false;[\s\S]*?await restoreOrderInventory/);
  assert.match(expiry, /expiredInCommittedTransaction = true;\s*\}\);\s*\/\/ Count only after withTransaction resolves successfully[\s\S]*?if \(expiredInCommittedTransaction\) expired \+= 1;/);
  const callback = expiry.slice(expiry.indexOf("await session.withTransaction"), expiry.indexOf("// Count only after withTransaction resolves successfully"));
  assert.doesNotMatch(callback, /expired\s*\+=\s*1/);
});
test("checkout prevents stale order summaries from being displayed or paid", () => {
  assert.ok(checkoutPage.includes("setSummary(null);"));
  assert.ok(checkoutPage.includes("setSummaryLoading(true);"));
  assert.ok(checkoutPage.includes("setSummaryOrderId(orderId);"));
  assert.ok(checkoutPage.includes("summaryOrderId === orderId"));
  assert.ok(checkoutPage.includes("summaryOrderId !== orderId"));
});


test("authentication JSON endpoints enforce bounded request bodies", () => {
  const authRoutes = [
    "../src/app/api/auth/signin/route.ts",
    "../src/app/api/auth/forgot-password/route.ts",
    "../src/app/api/auth/reset-password/route.ts",
    "../src/app/api/auth/verify-email/route.ts",
    "../src/app/api/auth/resend-verification/route.ts",
  ].map(read);
  for (const route of authRoutes) {
    assert.match(route, /readJsonBodyLimited\(request, 16 \* 1024\)/);
    assert.match(route, /parsedBody\.kind === "too_large"/);
    assert.match(route, /status: 413/);
    assert.match(route, /parsedBody\.kind !== "ok"/);
    assert.doesNotMatch(route, /request\.json\(\)/);
  }
  const limitedJson = read("../src/lib/limited-json.ts");
  assert.match(limitedJson, /content-length/);
  assert.match(limitedJson, /request\.body\?\.getReader\(\)/);
  assert.match(limitedJson, /totalBytes \+= value\.byteLength/);
  assert.match(limitedJson, /totalBytes > maxBytes/);
  assert.match(limitedJson, /JSON\.parse/);
});

test("signup enforces streaming request-size limits for JSON and multipart forms", () => {
  const signup = read("../src/app/api/auth/signup/route.ts");
  assert.ok(signup.includes("MAX_SIGNUP_JSON_BYTES = 16 * 1024"));
  assert.ok(signup.includes("MAX_SIGNUP_MULTIPART_BYTES = 128 * 1024 * 1024"));
  assert.ok(signup.includes("request.body.getReader()"));
  assert.ok(signup.includes("totalBytes += value.byteLength"));
  assert.ok(signup.includes("totalBytes > maxBytes"));
  assert.ok(signup.includes('jsonError("Registration request is too large.", 413)'));
  assert.ok(signup.includes("boundedRequest.formData()"));
  assert.ok(signup.includes("boundedRequest.json()"));
  assert.ok(!signup.includes("await request.formData()"));
  assert.ok(!signup.includes("await request.json()"));
});


test("campaign create and edit enforce bounded streaming request bodies", () => {
  const campaignCreate = read("../src/app/api/advertising/campaigns/route.ts");
  const campaignEdit = read("../src/app/api/advertising/campaigns/[id]/route.ts");
  const boundedBody = read("../src/lib/request-body.ts");
  for (const route of [campaignCreate, campaignEdit]) {
    assert.ok(route.includes("readJsonBodyLimited(request, MAX_CAMPAIGN_REQUEST_BYTES)"));
    assert.ok(route.includes("Campaign request must be 22 MB or smaller"));
    assert.ok(route.includes('status: parsedBody.reason === "too_large" ? 413 : 400'));
    assert.ok(!route.includes("request.json()"));
  }
  assert.ok(boundedBody.includes("content-length"));
  assert.ok(boundedBody.includes("totalBytes += value.byteLength"));
  assert.ok(boundedBody.includes("totalBytes > maxBytes"));
  assert.ok(boundedBody.includes("reader.cancel()"));
  assert.ok(boundedBody.includes("JSON.parse(new TextDecoder().decode(bytes))"));
  assert.ok(boundedBody.includes('reason: "too_large"'));
  assert.ok(boundedBody.includes('reason: "invalid_json"'));
});

test("campaign image uploads enforce their own 15 MB limit while campaign APIs bound JSON bodies", () => {
  for (const path of ["../src/app/api/advertising/campaigns/route.ts", "../src/app/api/advertising/campaigns/[id]/route.ts"]) {
    const route = read(path);
    assert.ok(route.includes("Campaign request must be 22 MB or smaller"));
    assert.ok(route.includes("validateCampaignCreativeUrl"));
    assert.doesNotMatch(route, /normalizeImageDataUrl|data:${normalized\.contentType};base64/);
  }
  const upload = read("../src/app/api/uploads/route.ts");
  assert.ok(upload.includes("Each source image must be 15 MB or smaller"));
  assert.ok(upload.includes("MAX_IMAGE_UPLOAD_BYTES + 1024 * 1024"));
  const imageProcessing = read("../src/lib/image-processing.ts");
  assert.ok(imageProcessing.includes("bytes.length > MAX_IMAGE_UPLOAD_BYTES"));
});

test("new campaign images are stored in R2 and campaign documents keep a validated URL", () => {
  const upload = read("../src/app/api/uploads/route.ts");
  const media = read("../src/lib/campaign-media.ts");
  const campaignCreate = read("../src/app/api/advertising/campaigns/route.ts");
  const campaignEdit = read("../src/app/api/advertising/campaigns/[id]/route.ts");
  const advertisePage = read("../src/app/advertise/page.tsx");
  const advertiseStudio = read("../src/app/advertise/AdvertisingTemplateStudio.tsx");

  assert.ok(upload.includes('request.headers.get("x-upload-purpose")'));
  assert.ok(upload.includes('purpose === "campaign" ? "campaigns" : "products"'));
  assert.ok(upload.includes("canUseAdvertiserSelfService(user.role, user.sellerStatus)"));
  assert.ok(upload.includes("CAMPAIGN_UPLOAD_LIMIT = 10"));
  assert.ok(media.includes('candidate.origin !== base.origin'));
  assert.ok(media.includes('${basePath}/campaigns/${encodeURIComponent(userId)}/'));
  assert.ok(media.includes("(?:webp|jpg|gif)"));
  assert.ok(campaignCreate.includes("storedCreativeUrl = validatedUrl"));
  assert.ok(campaignEdit.includes("campaign.creativeUrl !== creativeUrl"));
  assert.ok(campaignEdit.includes("storedCreativeUrl = validatedUrl"));
  assert.ok(advertiseStudio.includes('"x-upload-purpose": "campaign"'), "the extracted banner studio must upload creatives using the campaign purpose");
  assert.ok(advertisePage.includes('onCreativeReady={(url, templateId) => { setCampaign(current => ({ ...current, creativeUrl: url, templateId }))'), "the studio must persist the accepted creative URL and selected template to the campaign draft");
  assert.doesNotMatch(advertisePage, /new FileReader\(\)/);
});

const campaignEditRoute = read("../src/app/api/advertising/campaigns/[id]/route.ts");
test("campaign edits report conflicts when a concurrent change prevents the update", () => {
  assert.ok(campaignEditRoute.includes("const updateResult = await campaigns.updateOne("));
  assert.ok(campaignEditRoute.includes('billingStatus: { $nin: ["payment_pending", "paid"] }'));
  assert.ok(campaignEditRoute.includes("updatedAt: campaign.updatedAt ?? null"));
  assert.ok(campaignEditRoute.includes("Math.max(Date.now(), previousUpdatedAt + 1)"));
  assert.ok(campaignEditRoute.includes("updateResult.matchedCount !== 1"));
  assert.ok(campaignEditRoute.includes('status: 409, headers: { "Cache-Control": "no-store" }'));
  assert.ok(campaignEditRoute.includes("This campaign changed while you were editing it"));
});


const cancelOrderRoute = read("../src/app/api/orders/[id]/cancel/route.ts");
test("order cancellation cannot release stock while a payment session may exist", () => {
  assert.match(cancelOrderRoute, /preflightPayment\?\.reference/);
  assert.match(cancelOrderRoute, /preflightPayment\?\.provider/);
  assert.match(cancelOrderRoute, /status: "pending_payment"/);
  assert.match(cancelOrderRoute, /"payment\.status": \{ \$ne: "paid" \}/);
  assert.match(cancelOrderRoute, /"payment\.reference": \{ \$exists: false \}/);
  assert.match(cancelOrderRoute, /"payment\.provider": \{ \$exists: false \}/);
  assert.match(cancelOrderRoute, /if \(cancellation\.modifiedCount !== 1\) throw new Error\("NOT_CANCELLABLE"\)/);
  const claim = cancelOrderRoute.indexOf("const cancellation = await db.collection(\"orders\").updateOne(");
  const restore = cancelOrderRoute.indexOf("await restoreOrderInventory(db, order._id, session)");
  assert.ok(claim !== -1 && restore !== -1 && claim < restore, "cancellation must be claimed conditionally before inventory restoration");
  assert.match(cancelOrderRoute, /"payment\.status": "void"/);
  assert.doesNotMatch(cancelOrderRoute, /"payment\.status": order\.payment\?\.status === "paid" \? "refund_required"/);
});

const payoutAccount = read("../src/app/api/seller/payout-account/route.ts");
test("verified Paystack reversals are excluded from eligible seller payout balances", () => {
  assert.match(payoutAccount, /from: "payment_reconciliation"/);
  assert.match(payoutAccount, /reversalAfterOrderPaid/);
  assert.match(payoutAccount, /webhook_verified_terminal_status_reversed/);
  assert.match(payoutAccount, /hasVerifiedPaymentReversal/);
  assert.match(payoutAccount, /\$ne: \["\$hasVerifiedPaymentReversal", true\]/);
  assert.match(payoutAccount, /\$eq: \["\$hasVerifiedPaymentReversal", true\]/);
  assert.match(payoutAccount, /settledAmount:/);
  assert.match(payoutAccount, /ACTIVE_DISPUTE_STATES/);
});


const publicProduct = read("../src/lib/public-product.ts");
const publicCatalogue = read("../src/app/api/products/route.ts");
const publicProductDetails = read("../src/app/api/products/[id]/route.ts");

test("public product responses use an explicit allowlist", () => {
  assert.match(publicProduct, /const PUBLIC_PRODUCT_FIELDS = \[/);
  assert.match(publicProduct, /"name"/);
  assert.match(publicProduct, /"price"/);
  assert.match(publicProduct, /"images"/);
  assert.match(publicProduct, /hasOwnProperty\.call\(product, field\)/);
  assert.match(publicProduct, /PUBLIC_DERIVED_FIELDS\.has\(field\)/);
  assert.doesNotMatch(publicProduct, /sellerId|sellerEmail|sellerPhone|vendorEmail|vendorPhone|lowStockThreshold/);
  assert.match(publicProduct, /"sku"/, "SKU is intentionally included for public catalogue search and product identity.");
  assert.match(publicCatalogue, /toPublicProduct\(item,/);
  assert.match(publicProductDetails, /toPublicProduct\(product,/);
  assert.doesNotMatch(publicCatalogue, /return \{\s*\.\.\.item/);
  assert.doesNotMatch(publicProductDetails, /const publicItem = \{\s*\.\.\.product/);
});

test("public product routes retain approved-seller eligibility checks", () => {
  assert.match(publicCatalogue, /sellerStatus: "approved"/);
  assert.match(publicCatalogue, /baseFilter\.sellerId = \{ \$in: approvedSellerIds \}/);
  assert.match(publicProductDetails, /sellerStatus: "approved"/);
  assert.match(publicProductDetails, /!sellerUser \|\| !sellerProfile/);
});


test("advertising studio only reports saved creatives and bounds Gemini image output", () => {
  const advertisePage = read("../src/app/advertise/page.tsx");
  const studio = read("../src/app/advertise/AdvertisingTemplateStudio.tsx");
  const imageRoute = read("../src/app/api/advertising/template-image/route.ts");

  assert.ok(advertisePage.includes('setMessage(url ? "Banner preview accepted and saved to your campaign draft." : "")'));
  assert.ok(studio.includes('onCreativeReady("", templateId)'));
  assert.ok(imageRoute.includes("function isValidBase64ImageData(value: unknown, maxBytes: number)"));
  assert.ok(imageRoute.includes("value.length % 4 !== 0"));
  assert.ok(imageRoute.includes("decoded.length <= maxBytes"));
  assert.ok(imageRoute.includes('decoded.toString("base64") === value'));
  assert.ok(imageRoute.includes("!isValidBase64ImageData(data, MAX_IMAGE_BYTES) || !mimeTypes.has(generatedMime)"));
  assert.ok(imageRoute.includes("!mimeTypes.has(mimeType) || !isValidBase64ImageData(imageBase64, MAX_IMAGE_BYTES)"));
});


const superAdminAdvertising = read("../src/app/api/super-admin/advertising/route.ts");
const superAdminAdvertisingUi = read("../src/app/super-admin/advertising/AdvertisingControlCentre.tsx");
const advertisingPaymentInitialize = read("../src/app/api/advertising/payments/initialize/route.ts");
const advertisingPaystackWebhook = read("../src/app/api/payments/paystack/webhook/route.ts");

test("Super Admin free publishing cannot waive paid or in-flight campaigns, including concurrent payment updates", () => {
  assert.ok(superAdminAdvertising.includes('["paid", "payment_pending"].includes(String(campaign.billingStatus))'));
  assert.ok(superAdminAdvertising.includes('...(action === "publish_free" ? { billingStatus: { $nin: ["paid", "payment_pending"] } } : {})'));
  assert.ok(superAdminAdvertisingUi.includes('!["paid","payment_pending"].includes(String(item.billingStatus))'));
  assert.ok(advertisingPaymentInitialize.includes('billingStatus: { $nin: ["paid", "admin_comped", "payment_pending"] }'));
  const campaignWebhookUpdate = advertisingPaystackWebhook.slice(advertisingPaystackWebhook.indexOf("const campaignUpdate = await campaigns.updateOne("));
  assert.ok(campaignWebhookUpdate.includes('billingStatus: "payment_pending"'));
});

test("Super Admin campaign listing omits huge legacy creative URLs and edits preserve unchanged creatives", () => {
  const listProjection = superAdminAdvertising.slice(superAdminAdvertising.indexOf("campaignsCollection.find({})"), superAdminAdvertising.indexOf("campaignsCollection.countDocuments({})"));
  assert.ok(!listProjection.includes("creativeUrl: 1"));
  assert.ok(superAdminAdvertising.includes("keepExistingCreative"));
  assert.ok(superAdminAdvertisingUi.includes("leave blank to preserve the current creative"));
  assert.ok(!superAdminAdvertisingUi.includes("item.creativeUrl ||"));
});

test("Super Admin campaign edits reject blank, invalid, and non-positive paid prices", () => {
  assert.ok(superAdminAdvertising.includes('body.budget !== undefined && (typeof body.budget !== "number" && typeof body.budget !== "string" || typeof body.budget === "string" && body.budget.trim() === "")'));
  assert.ok(superAdminAdvertising.includes('body.budget !== undefined && budget <= 0 && campaign.billingStatus !== "admin_comped"'));
  assert.ok(superAdminAdvertisingUi.includes('budget.trim() === "" || !Number.isFinite(Number(budget)) || (Number(budget) <= 0 && item.billingStatus !== "admin_comped")'));
  assert.ok(superAdminAdvertising.includes('campaign.budget > 0 || campaign.billingStatus === "admin_comped"'));
});
