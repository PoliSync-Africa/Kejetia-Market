import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getGuestSessionHash, createGuestOrderAccessToken, hashGuestOrderAccessToken, GUEST_SESSION_MAX_AGE_SECONDS } from "@/lib/guest-session";
import { calculateProductPricing, getPromotionLabel } from "@/lib/product-pricing";
import { calculateOrderTotal } from "@/lib/marketplace";
import { calculateOrderPayableTotal, calculateOrderPlatformFee, calculateStandardShippingFee, DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { sendBrevoEmail, escapeHtml } from "@/lib/brevo-email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GHANA_REGIONS = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"] as const;
const MAX_GUEST_ITEMS = 50;
const MAX_GUEST_ACTIVE_ORDERS = 5;
let guestSessionIndexesPromise: Promise<void> | null = null;

function getPublicAppBaseUrl(request: Request): URL | null {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  try {
    const url = new URL(configured || request.url);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return null;
    if (configured && url.pathname !== "/") return null;
    return new URL(url.origin);
  } catch {
    return null;
  }
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function ensureGuestSessionExpiryIndex(db: Db) {
  if (!guestSessionIndexesPromise) {
    guestSessionIndexesPromise = db.collection("guest_sessions").createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "guest_session_expiry" }
    ).then(() => undefined).catch((error: unknown) => {
      guestSessionIndexesPromise = null;
      throw error;
    });
  }
  await guestSessionIndexesPromise;
}

export async function POST(request: Request) {
  const guestSessionHash = getGuestSessionHash(request);
  if (!guestSessionHash) {
    return NextResponse.json({ error: "Your guest session has expired. Refresh the cart and try again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const parsed = await readJsonBodyLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsed.value as Record<string, unknown>;
  const email = cleanText(body.email, 254).toLowerCase();
  if (!validEmail(email)) {
    return NextResponse.json({ error: "Enter a valid email address for guest checkout." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const shippingValue = body.shipping;
  if (!shippingValue || typeof shippingValue !== "object" || Array.isArray(shippingValue)) {
    return NextResponse.json({ error: "Complete your delivery details before continuing." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const shipping = shippingValue as Record<string, unknown>;
  const fullName = cleanText(shipping.fullName, 120);
  const phone = cleanText(shipping.phone, 40);
  const addressLine1 = cleanText(shipping.addressLine1, 200);
  const addressLine2 = cleanText(shipping.addressLine2, 200);
  const city = cleanText(shipping.city, 80);
  const region = cleanText(shipping.region, 80);
  const country = cleanText(shipping.country, 80);
  const normalizedPhone = phone.replace(/[\s().-]/g, "");
  const validPhone = /^(?:0[25]\d{8}|\+233[25]\d{8}|233[25]\d{8})$/.test(normalizedPhone);
  if (!fullName || !validPhone || !addressLine1 || !city || !region || country.toLowerCase() !== "ghana") {
    return NextResponse.json({ error: "Enter your name, a valid Ghana mobile number, delivery address, city, and region." }, { status: 400 });
  }
  const canonicalRegion = GHANA_REGIONS.find((allowed) => allowed.toLowerCase() === region.toLowerCase());
  if (!canonicalRegion) {
    return NextResponse.json({ error: "Select one of Ghana’s 16 regions." }, { status: 400 });
  }

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_GUEST_ITEMS) {
    return NextResponse.json({ error: "Your guest cart must contain between 1 and 50 products." }, { status: 400 });
  }
  const cartItems: Array<{ productId: ObjectId; quantity: number }> = [];
  const seen = new Set<string>();
  for (const value of body.items) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return NextResponse.json({ error: "Your cart contains an invalid item." }, { status: 400 });
    }
    const item = value as Record<string, unknown>;
    const productId = typeof item.productId === "string" ? item.productId : "";
    const quantity = item.quantity;
    if (!ObjectId.isValid(productId) || typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) {
      return NextResponse.json({ error: "Each cart item must have a valid product and quantity between 1 and 99." }, { status: 400 });
    }
    if (seen.has(productId)) {
      return NextResponse.json({ error: "Your cart contains duplicate product lines. Refresh it and try again." }, { status: 400 });
    }
    seen.add(productId);
    cartItems.push({ productId: new ObjectId(productId), quantity });
  }

  const clientIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !clientIp) {
    return NextResponse.json({ error: "Guest checkout is temporarily unavailable. Please refresh and try again." }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }

  const appBaseUrl = getPublicAppBaseUrl(request);
  if (!appBaseUrl) {
    return NextResponse.json({ error: "Guest checkout is temporarily unavailable because the application URL is not configured correctly." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const now = new Date();
  const sessionRateKey = createHash("sha256").update("guest-checkout-session:" + guestSessionHash).digest("hex");
  if (!(await consumeAuthRateLimit(db, sessionRateKey, MAX_GUEST_ACTIVE_ORDERS, 60 * 60 * 1000, now))) {
    return NextResponse.json({ error: "Too many checkout attempts from this guest session. Please try again later." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  }
  if (clientIp) {
    const ipRateKey = createHash("sha256").update("guest-checkout-ip:" + clientIp).digest("hex");
    if (!(await consumeAuthRateLimit(db, ipRateKey, 20, 60 * 60 * 1000, now))) {
      return NextResponse.json({ error: "Too many guest checkout attempts from this network. Please try again later." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
    }
  }

  await ensureGuestSessionExpiryIndex(db);
  const session = client.startSession();
  const accessToken = createGuestOrderAccessToken();
  const accessTokenHash = hashGuestOrderAccessToken(accessToken);
  const accessExpiresAt = new Date(now.getTime() + GUEST_SESSION_MAX_AGE_SECONDS * 1000);
  let createdOrder: Record<string, unknown> | null = null;

  try {
    await session.withTransaction(async () => {
      // This shared session document serializes concurrent guest checkout attempts
      // and has a TTL so abandoned guest-session state is eventually removed.
      await db.collection<{ _id: string; pendingOrderGuardVersion: number; updatedAt: Date; expiresAt: Date; createdAt: Date }>("guest_sessions").updateOne(
        { _id: guestSessionHash },
        {
          $inc: { pendingOrderGuardVersion: 1 },
          $set: { updatedAt: now, expiresAt: accessExpiresAt },
          $setOnInsert: { createdAt: now }
        },
        { upsert: true, session }
      );
      const activePendingOrders = await db.collection("orders").countDocuments({
        guestSessionHash,
        status: "pending_payment",
        "payment.status": { $ne: "paid" },
        createdAt: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) }
      }, { session });
      if (activePendingOrders >= MAX_GUEST_ACTIVE_ORDERS) throw new Error("GUEST_PENDING_ORDER_LIMIT");

      const products = await db.collection("products").find(
        { _id: { $in: cartItems.map((item) => item.productId) }, status: "active" },
        { session }
      ).toArray();
      const byId = new Map(products.map((product) => [product._id.toString(), product]));
      const productSellerIds = [...new Set(products.map((product) =>
        product.sellerId instanceof ObjectId
          ? product.sellerId.toString()
          : typeof product.sellerId === "string" ? product.sellerId.trim() : ""
      ))].filter(Boolean);
      const sellerObjectIds = productSellerIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
      if (sellerObjectIds.length !== productSellerIds.length) throw new Error("PRODUCT_UNAVAILABLE");
      const sellerProfiles = sellerObjectIds.length
        ? await db.collection("seller_profiles").find(
            {
              userId: { $in: [...sellerObjectIds, ...productSellerIds] },
              businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] }
            },
            { session, projection: { userId: 1 } }
          ).toArray()
        : [];
      const sellerProfileIds = new Set(sellerProfiles.map((profile) => String(profile.userId)));
      const approvedSellerUsers = sellerObjectIds.length
        ? await db.collection("users").find(
            { _id: { $in: sellerObjectIds }, role: "seller", sellerStatus: "approved" },
            { session, projection: { _id: 1 } }
          ).toArray()
        : [];
      const approvedSellerIds = new Set(approvedSellerUsers.map((seller) => String(seller._id)).filter((id) => sellerProfileIds.has(id)));
      const items = cartItems.map((cartItem) => {
        const product = byId.get(cartItem.productId.toString());
        if (!product) throw new Error("PRODUCT_UNAVAILABLE");
        const sellerId = product.sellerId instanceof ObjectId
          ? product.sellerId.toString()
          : typeof product.sellerId === "string" ? product.sellerId.trim() : "";
        if (!ObjectId.isValid(sellerId)) throw new Error("INVALID_PRODUCT_SELLER");
        if (!approvedSellerIds.has(sellerId)) throw new Error("PRODUCT_UNAVAILABLE");
        if (typeof product.currency === "string" && product.currency.trim().toUpperCase() !== "GHS") throw new Error("UNSUPPORTED_CURRENCY");
        if (!Number.isSafeInteger(product.stock) || cartItem.quantity > product.stock) throw new Error("INSUFFICIENT_STOCK");
        const listPrice = Number(product.price);
        if (!Number.isFinite(listPrice) || listPrice <= 0) throw new Error("INVALID_PRODUCT_PRICE");
        const pricing = calculateProductPricing({ price: product.price, discountPercent: product.discountPercent, promotion: product.promotion }, now.getTime());
        return {
          productId: product._id,
          sellerId,
          sellerName: product.sellerName,
          name: product.name,
          image: product.image || product.images?.[0] || "",
          description: typeof product.description === "string" ? product.description.slice(0, 4000) : "",
          category: typeof product.category === "string" ? product.category.slice(0, 100) : "",
          brand: typeof product.brand === "string" ? product.brand.slice(0, 100) : "",
          sku: typeof product.sku === "string" ? product.sku.slice(0, 100) : "",
          condition: typeof product.condition === "string" ? product.condition.slice(0, 40) : "",
          warranty: typeof product.warranty === "string" ? product.warranty.slice(0, 300) : "",
          shippingInfo: typeof product.shippingInfo === "string" ? product.shippingInfo.slice(0, 300) : "",
          sizes: Array.isArray(product.sizes) ? product.sizes.filter((item: unknown): item is string => typeof item === "string").slice(0, 40) : [],
          colors: Array.isArray(product.colors) ? product.colors.filter((item: unknown): item is string => typeof item === "string").slice(0, 40) : [],
          unitPrice: pricing.price,
          listPrice,
          discountPercent: pricing.price < listPrice ? Math.round((1 - pricing.price / listPrice) * 10000) / 100 : 0,
          promotion: pricing.promotionWindowActive ? {
            label: getPromotionLabel(product.promotion?.type) || (typeof product.promotion?.label === "string" ? product.promotion.label.slice(0, 60) : "Promotion"),
            status: "active",
            startsAt: product.promotion?.startsAt || null,
            endsAt: product.promotion?.endsAt || null
          } : null,
          platformFeeBps: DEFAULT_PLATFORM_FEE_BPS,
          currency: "GHS",
          quantity: cartItem.quantity
        };
      });

      if (items.length !== cartItems.length) throw new Error("PRODUCT_UNAVAILABLE");
      if ([...new Set(items.map((item) => item.currency))].length !== 1) throw new Error("UNSUPPORTED_CURRENCY");
      const subtotal = calculateOrderTotal(items);
      const platformFee = calculateOrderPlatformFee(items);
      const feeRates = [...new Set(items.map((item) => item.platformFeeBps))];
      const platformFeeBps = feeRates.length === 1 ? feeRates[0] : DEFAULT_PLATFORM_FEE_BPS;
      const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
      const shippingFee = calculateStandardShippingFee(totalItems);
      const deliveryFee = 0;
      const discount = 0;
      const taxRateBps = 0;
      const tax = 0;
      const total = calculateOrderPayableTotal({ subtotal, shippingFee, deliveryFee, tax, discount });
      if (!Number.isFinite(subtotal) || subtotal <= 0 || !Number.isFinite(total) || total <= 0) throw new Error("INVALID_ORDER_TOTAL");

      for (const item of items) {
        const update = await db.collection("products").updateOne(
          { _id: item.productId, status: "active", stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity }, $set: { updatedAt: now } },
          { session }
        );
        if (update.modifiedCount !== 1) throw new Error("INSUFFICIENT_STOCK");
      }

      const order = {
        items,
        guestSessionHash,
        guestEmail: email,
        guestAccessTokenHash: accessTokenHash,
        guestAccessExpiresAt: accessExpiresAt,
        subtotal, shippingFee, deliveryFee, tax, taxRateBps, discount, platformFee, platformFeeBps, total,
        currency: "GHS",
        status: "pending_payment",
        payment: { status: "unpaid", provider: null, reference: null },
        shipping: { fullName, phone, addressLine1, addressLine2, city, region: canonicalRegion, country: "Ghana" },
        inventoryRestored: false,
        createdAt: now,
        updatedAt: now
      };
      const inserted = await db.collection("orders").insertOne(order, { session });
      createdOrder = {
        _id: inserted.insertedId,
        status: order.status,
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        total: order.total,
        currency: order.currency
      };
    });

    const publicOrder = createdOrder as Record<string, unknown> | null;
    if (!publicOrder?._id) throw new Error("GUEST_ORDER_FAILED");
    let guestAccessEmailSent = false;
    const orderId = String(publicOrder._id);
    // Validate the public application URL before the order transaction commits, so
    // access-link construction cannot turn a committed order into a false failure.
    const accessUrl = new URL("/guest-order", appBaseUrl);
    accessUrl.searchParams.set("orderId", orderId);
    accessUrl.hash = accessToken;
    try {
      const safeLink = escapeHtml(accessUrl.toString());
      const safeOrderId = escapeHtml(orderId);
      await sendBrevoEmail({
        to: email,
        subject: "Your Kejetia Market guest order",
        htmlContent: "<p>We received guest order <strong>" + safeOrderId + "</strong>.</p><p>You can review payment and order details securely here:</p><p><a href=\"" + safeLink + "\">Open your order</a></p><p>This access link expires in 30 days. You do not need to create a permanent account.</p>",
        textContent: "We received guest order " + orderId + ". Review it securely here: " + accessUrl.toString() + ". This access link expires in 30 days. No permanent account is required."
      });
      guestAccessEmailSent = true;
    } catch {
      // Do not roll back an order after inventory has been reserved if email is temporarily unavailable.
      console.error("Guest order access email delivery failed.");
    }

    return NextResponse.json({
      order: publicOrder,
      guestAccessEmailSent,
      checkout: { required: true, status: "payment_pending", message: "Your guest order is reserved. Payment must be verified before fulfilment." }
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "GUEST_ORDER_FAILED";
    const messages: Record<string, string> = {
      GUEST_PENDING_ORDER_LIMIT: "You have five unpaid guest orders. Complete payment or wait for an order to expire before trying again.",
      PRODUCT_UNAVAILABLE: "One of the products is no longer available.",
      INVALID_PRODUCT_SELLER: "One of the products has an invalid seller record. Please contact support.",
      INSUFFICIENT_STOCK: "One or more products no longer have enough stock.",
      UNSUPPORTED_CURRENCY: "Kejetia Market accepts Ghanaian cedis (GHS) only.",
      INVALID_PRODUCT_PRICE: "One of the products has an invalid price. Please contact the seller.",
      INVALID_ORDER_TOTAL: "The order total is outside the supported payment range."
    };
    return NextResponse.json({ error: messages[code] || "Unable to create your guest order." }, {
      status: code === "GUEST_PENDING_ORDER_LIMIT" ? 429 : code === "INSUFFICIENT_STOCK" || code === "UNSUPPORTED_CURRENCY" || code === "INVALID_PRODUCT_PRICE" || code === "INVALID_ORDER_TOTAL" ? 409 : 400,
      headers: { "Cache-Control": "no-store" }
    });
  } finally {
    await session.endSession();
  }
}
