import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { calculateProductPricing, getPromotionLabel } from "@/lib/product-pricing";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { calculateOrderTotal } from "@/lib/marketplace";
import { calculateOrderPlatformFee, calculateStandardShippingFee, DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const searchParams = new URL(request.url).searchParams;
  const rawPage = searchParams.get("page");
  const rawPageSize = searchParams.get("pageSize");
  const page = rawPage === null ? 1 : Number(rawPage);
  const pageSize = rawPageSize === null ? DEFAULT_PAGE_SIZE : Number(rawPageSize);
  const statusFilter = searchParams.get("filter") || "all";
  const query = (searchParams.get("q") || "").trim().slice(0, 120);

  if (!Number.isSafeInteger(page) || page < 1) {
    return NextResponse.json({ error: "Page must be a positive whole number." }, { status: 400 });
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Page size must be between 1 and 100." }, { status: 400 });
  }
  if (!["all", "active", "pending_payment", "handed_to_driver", "delivered", "cancelled"].includes(statusFilter)) {
    return NextResponse.json({ error: "Invalid order filter." }, { status: 400 });
  }

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const baseFilter: Record<string, unknown> = { buyerId: user._id };
  if (query) {
    const expression = new RegExp(escapeRegex(query), "i");
    const searchConditions: Record<string, unknown>[] = [
      { "items.name": expression },
      { "payment.reference": expression },
      { "deliveryTracking.senderName": expression },
      { "deliveryTracking.vehicle": expression },
      { "shipping.city": expression },
      { "shipping.region": expression },
      { status: expression }
    ];
    if (ObjectId.isValid(query)) searchConditions.push({ _id: new ObjectId(query) });
    baseFilter.$or = searchConditions;
  }

  const inTransit = {
    $or: [
      { "deliveryTracking.status": { $in: ["handed_to_driver", "partially_fulfilled", "shipped"] } },
      { status: { $in: ["handed_to_driver", "partially_fulfilled", "shipped"] } }
    ]
  };
  const delivered = {
    $or: [
      { "deliveryTracking.status": "delivered" },
      { status: "delivered" }
    ]
  };
  const filterConditions: Record<string, Record<string, unknown>> = {
    all: {},
    active: { status: { $nin: ["delivered", "cancelled", "refunded"] } },
    pending_payment: { status: "pending_payment", "payment.status": { $ne: "paid" } },
    handed_to_driver: inTransit,
    delivered,
    cancelled: { status: "cancelled" }
  };
  const withStatus = (condition: Record<string, unknown>) =>
    Object.keys(condition).length ? { $and: [baseFilter, condition] } : baseFilter;

  const countFilters = ["all", "active", "pending_payment", "handed_to_driver", "delivered", "cancelled"] as const;
  const [totalItems, counts, orders] = await Promise.all([
    db.collection("orders").countDocuments(withStatus(filterConditions[statusFilter])),
    Promise.all(countFilters.map(async (key) => [
      key,
      await db.collection("orders").countDocuments(withStatus(filterConditions[key]))
    ] as const)),
    db.collection("orders")
      .find(withStatus(filterConditions[statusFilter]))
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray()
  ]);

  // Return only buyer-facing order fields. Order documents also contain
  // internal settlement, payout, and reconciliation metadata that this page
  // does not need and should not expose through the general order-history API.
  const buyerOrders = orders.map((order) => ({
    _id: order._id,
    subtotal: order.subtotal,
    platformFee: order.platformFee,
    deliveryFee: order.deliveryFee,
    total: order.total,
    currency: order.currency,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: Array.isArray(order.items) ? order.items.map((item: Record<string, unknown>) => ({
      name: item.name,
      quantity: item.quantity,
      image: item.image,
      unitPrice: item.unitPrice,
      sellerName: item.sellerName
    })) : [],
    payment: order.payment ? {
      status: order.payment.status,
      provider: order.payment.provider,
      reference: order.payment.reference
    } : undefined,
    shipping: order.shipping ? {
      fullName: order.shipping.fullName,
      phone: order.shipping.phone,
      addressLine1: order.shipping.addressLine1,
      addressLine2: order.shipping.addressLine2,
      city: order.shipping.city,
      region: order.shipping.region,
      country: order.shipping.country
    } : undefined,
    deliveryHistory: Array.isArray(order.deliveryHistory) ? order.deliveryHistory.map((event: Record<string, unknown>) => ({
      event: event.event,
      status: event.status,
      sellerName: event.sellerName,
      note: event.note,
      createdAt: event.createdAt
    })) : [],
    reviews: order.reviews ? {
      seller: order.reviews.seller,
      platform: order.reviews.platform
    } : undefined,
    deliveryTracking: order.deliveryTracking ? {
      status: order.deliveryTracking.status,
      senderName: order.deliveryTracking.senderName,
      senderPhone: order.deliveryTracking.senderPhone,
      vehicle: order.deliveryTracking.vehicle,
      deliveryTime: order.deliveryTracking.deliveryTime,
      from: order.deliveryTracking.from,
      to: order.deliveryTracking.to,
      note: order.deliveryTracking.note,
      updatedAt: order.deliveryTracking.updatedAt
    } : undefined,
    dispute: order.dispute ? {
      status: order.dispute.status,
      reason: order.dispute.reason,
      openedAt: order.dispute.openedAt
    } : undefined,
    disputeStatus: order.disputeStatus
  }));

  const totalPages = Math.ceil(totalItems / pageSize);
  return NextResponse.json({
    items: buyerOrders,
    counts: Object.fromEntries(counts),
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
      hasPreviousPage: page > 1 && totalPages > 0,
      hasNextPage: page < totalPages
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  const shipping = body.shipping;
  if (!shipping || typeof shipping !== "object" || Array.isArray(shipping)) {
    return NextResponse.json({ error: "Complete shipping details are required." }, { status: 400 });
  }
  const shippingDetails = shipping as Record<string, unknown>;
  const required = ["fullName", "phone", "addressLine1", "city", "region", "country"] as const;
  if (required.some((key) => !cleanText(shippingDetails[key], key === "phone" ? 40 : 160))) {
    return NextResponse.json({ error: "Complete shipping details are required." }, { status: 400 });
  }

  const ghanaRegions = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];
  const shippingCountry = cleanText(shippingDetails.country, 80);
  const shippingRegion = cleanText(shippingDetails.region, 80);
  if (shippingCountry.toLowerCase() === "ghana" && !ghanaRegions.some((region) => region.toLowerCase() === shippingRegion.toLowerCase())) {
    return NextResponse.json({ error: "Select one of Ghana’s 16 regions." }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const session = client.startSession();

  try {
    let createdOrder: Record<string, unknown> | null = null;
    await session.withTransaction(async () => {
      // Serialize concurrent checkout attempts for this buyer, then cap the
      // number of active unpaid orders so abandoned checkouts cannot reserve
      // unlimited inventory. The guard write is part of this transaction.
      const guard = await db.collection("users").updateOne(
        { _id: user._id, disabledAt: { $in: [null] } },
        { $inc: { pendingOrderGuardVersion: 1 } },
        { session }
      );
      if (guard.modifiedCount !== 1) throw new Error("USER_NOT_AVAILABLE");
      const activePendingOrders = await db.collection("orders").countDocuments({
        buyerId: user._id,
        status: "pending_payment",
        "payment.status": { $ne: "paid" },
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      }, { session });
      if (activePendingOrders >= 5) throw new Error("PENDING_ORDER_LIMIT");

      const cart = await db.collection("carts").findOne({ userId: user._id }, { session });
      type StoredCartItem = { productId?: unknown; quantity?: unknown; [key: string]: unknown };
      const storedCartItems = (Array.isArray(cart?.items) ? cart.items : []) as unknown as StoredCartItem[];
      if (!storedCartItems.length) throw new Error("CART_EMPTY");
      const isValidProductId = (value: unknown): value is ObjectId | string =>
        (typeof value === "string" || value instanceof ObjectId) && ObjectId.isValid(value);
      if (storedCartItems.some((item) => !isValidProductId(item.productId))) {
        throw new Error("INVALID_CART");
      }

      // Normalize legacy string IDs before product lookup. Older or malformed
      // cart records must not crash checkout when productId is missing or invalid.
      const normalizedCartItems: Array<StoredCartItem & { productId: ObjectId; quantity: number }> = storedCartItems.map((item) => ({
        ...item,
        productId: item.productId instanceof ObjectId ? item.productId : new ObjectId(item.productId as string),
        quantity: Number(item.quantity)
      }));

      // Older cart data may contain duplicate product lines. Cart updates set
      // the selected quantity (rather than incrementing it), so retain the
      // latest line for each product instead of charging or reserving it twice.
      const uniqueCartItems = new Map<string, (typeof normalizedCartItems)[number]>();
      for (const item of normalizedCartItems) {
        uniqueCartItems.set(item.productId.toString(), item);
      }
      const cartItems = [...uniqueCartItems.values()];

      // Repair legacy duplicate lines within the same transaction as order
      // creation, so subsequent cart reads also see the normalized cart.
      if (cart && cart._id && cartItems.length !== storedCartItems.length) {
        await db.collection("carts").updateOne(
          { _id: cart._id, userId: user._id },
          { $set: { items: cartItems, updatedAt: new Date() } },
          { session }
        );
      }

      const productIds = cartItems.map((item) => item.productId);
      const products = await db.collection("products").find({ _id: { $in: productIds }, status: "active" }, { session }).toArray();
      const byId = new Map(products.map((product) => [product._id.toString(), product]));

      // A product may remain marked active after its seller becomes pending or
      // suspended. Revalidate seller eligibility during checkout, inside the
      // same transaction that reserves stock and creates the order. Match the
      // catalogue's rules: an approved seller user and a supported seller profile.
      const candidateSellerIds = Array.from(new Set(products.map((product) => {
        const value = product.sellerId instanceof ObjectId
          ? product.sellerId.toString()
          : typeof product.sellerId === "string"
            ? product.sellerId.trim()
            : "";
        return ObjectId.isValid(value) ? value : "";
      }).filter((value) => value.length > 0)));
      const candidateSellerObjectIds = candidateSellerIds.map((sellerId) => new ObjectId(sellerId));
      const approvedSellerUsers = candidateSellerObjectIds.length
        ? await db.collection("users").find(
            { _id: { $in: candidateSellerObjectIds }, role: "seller", sellerStatus: "approved" },
            { session, projection: { _id: 1 } }
          ).toArray()
        : [];
      const approvedUserIds = new Set(approvedSellerUsers.map((seller) => String(seller._id)));
      const supportedSellerProfiles = candidateSellerIds.length
        ? await db.collection("seller_profiles").find(
            { userId: { $in: candidateSellerIds }, businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] } },
            { session, projection: { userId: 1 } }
          ).toArray()
        : [];
      const profiledSellerIds = new Set(supportedSellerProfiles.map((profile) => String(profile.userId)));
      const eligibleSellerIds = new Set([...approvedUserIds].filter((sellerId) => profiledSellerIds.has(sellerId)));

      const items = cartItems.map((cartItem) => {
        const product = byId.get(cartItem.productId.toString());
        if (!product) throw new Error("PRODUCT_UNAVAILABLE");
        // Every order line must reference a valid seller so its item-level
        // commission and controlled payout allocation can be reconciled safely.
        const sellerId = product.sellerId instanceof ObjectId
          ? product.sellerId.toString()
          : typeof product.sellerId === "string"
            ? product.sellerId.trim()
            : "";
        if (!ObjectId.isValid(sellerId)) throw new Error("INVALID_PRODUCT_SELLER");
        if (!eligibleSellerIds.has(sellerId)) throw new Error("SELLER_NOT_APPROVED");
        if (typeof product.currency === "string" && product.currency.trim().toUpperCase() !== "GHS") throw new Error("UNSUPPORTED_CURRENCY");
        if (!Number.isSafeInteger(cartItem.quantity) || cartItem.quantity < 1 || !Number.isSafeInteger(product.stock) || cartItem.quantity > product.stock) throw new Error("INSUFFICIENT_STOCK");
        const listPrice = Number(product.price);
        if (!Number.isFinite(listPrice) || listPrice <= 0) throw new Error("INVALID_PRODUCT_PRICE");
        const pricing = calculateProductPricing({ price: product.price, discountPercent: product.discountPercent, promotion: product.promotion });
        const unitPrice = pricing.price;
        const promotion = product.promotion;
        const promotionWindowActive = pricing.promotionWindowActive;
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
          sizes: Array.isArray(product.sizes) ? product.sizes.filter((value: unknown): value is string => typeof value === "string").slice(0, 40) : [],
          colors: Array.isArray(product.colors) ? product.colors.filter((value: unknown): value is string => typeof value === "string").slice(0, 40) : [],
          unitPrice,
          listPrice,
          discountPercent: unitPrice < listPrice ? Math.round((1 - unitPrice / listPrice) * 10000) / 100 : 0,
          promotion: (() => {
            return promotionWindowActive ? {
              label: getPromotionLabel(promotion.type) || (typeof promotion.label === "string" ? promotion.label.slice(0, 60) : "Promotion"),
              status: "active",
              startsAt: promotion.startsAt || null,
              endsAt: promotion.endsAt || null
            } : null;
          })(),
          platformFeeBps: DEFAULT_PLATFORM_FEE_BPS,
          currency: "GHS",
          quantity: cartItem.quantity
        };
      });

      const currencies = [...new Set(items.map((item) => item.currency))];
      if (currencies.length !== 1) throw new Error("MIXED_CURRENCIES");
      const currency = currencies[0];

      for (const item of items) {
        const update = await db.collection("products").updateOne(
          { _id: item.productId, status: "active", stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity }, $set: { updatedAt: new Date() } },
          { session }
        );
        if (update.modifiedCount !== 1) throw new Error("INSUFFICIENT_STOCK");
      }

      const subtotal = calculateOrderTotal(items);
      const platformFee = calculateOrderPlatformFee(items);
      const feeRates = [...new Set(items.map((item: { platformFeeBps: number }) => item.platformFeeBps))];
      const platformFeeBps = feeRates.length === 1 ? feeRates[0] : DEFAULT_PLATFORM_FEE_BPS;
      const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
      const shippingFee = calculateStandardShippingFee(totalItems);
      const deliveryFee = 0;
      const discount = 0;
      // Tax collection is intentionally disabled until Kejetia Market has an
      // approved tax-collection policy and a verified government remittance path.
      // Never accept a client-supplied tax amount or enable collection by env var.
      const taxRateBps = 0;
      const tax = 0;
      const total = Math.round((subtotal + shippingFee + deliveryFee + tax - discount) * 100) / 100;
      const order = {
        buyerId: user._id,
        items,
        subtotal,
        shippingFee,
        deliveryFee,
        tax,
        taxRateBps,
        discount,
        platformFee,
        platformFeeBps,
        total,
        currency,
        status: "pending_payment",
        payment: { status: "unpaid", provider: null, reference: null },
        shipping: {
          fullName: cleanText(shippingDetails.fullName, 120),
          phone: cleanText(shippingDetails.phone, 40),
          addressLine1: cleanText(shippingDetails.addressLine1, 200),
          addressLine2: cleanText(shippingDetails.addressLine2, 200),
          city: cleanText(shippingDetails.city, 80),
          region: cleanText(shippingDetails.region, 80),
          country: cleanText(shippingDetails.country, 80)
        },
        inventoryRestored: false,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const result = await db.collection("orders").insertOne(order, { session });
      createdOrder = { ...order, _id: result.insertedId };

      // Clear the buyer cart inside the same transaction as the order and stock
      // reservation. This prevents a refresh or repeat checkout from reserving
      // the same cart items a second time. If the transaction fails, the cart
      // remains unchanged and can be retried safely.
      if (cart?._id) {
        await db.collection("carts").updateOne(
          { _id: cart._id, userId: user._id },
          { $set: { items: [], updatedAt: new Date() } },
          { session }
        );
      }
    });

    const orderForNotification = createdOrder as Record<string, unknown> | null;
    if (orderForNotification && orderForNotification._id) {
      const orderId = String(orderForNotification._id);
      await createOrderNotification(db, {
        recipientId: user._id,
        orderId,
        event: "order_created_payment_pending",
        title: "We received your order",
        message: `Order ${orderId} was created and is awaiting payment. Fulfilment will begin only after payment is verified.`,
        metadata: { status: "pending_payment" }
      });
    }

    return NextResponse.json({
      order: createdOrder,
      checkout: { required: true, status: "payment_pending", message: "The order is reserved. A verified payment provider must confirm payment before fulfilment." }
    }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "ORDER_FAILED";
    const messages: Record<string, string> = {
      CART_EMPTY: "Your cart is empty.",
      PENDING_ORDER_LIMIT: "You have five unpaid orders awaiting payment. Complete payment or wait for an order to expire before creating another order.",
      USER_NOT_AVAILABLE: "This account is not available to place an order.",
      INVALID_CART: "Your cart contains an invalid item. Please remove it and try again.",
      PRODUCT_UNAVAILABLE: "One of the products is no longer available.",
      INVALID_PRODUCT_SELLER: "One of the products has an invalid seller record. Please contact support before placing the order.",
      SELLER_NOT_APPROVED: "One of the products is no longer available from an approved seller. Remove it from your cart and try again.",
      INSUFFICIENT_STOCK: "One or more products no longer have enough stock.",
      MIXED_CURRENCIES: "Kejetia Market accepts Ghanaian cedis (GHS) only.",
      UNSUPPORTED_CURRENCY: "Kejetia Market accepts Ghanaian cedis (GHS) only. A product in your cart has an unsupported currency; contact the seller to correct its price.",
      INVALID_PRODUCT_PRICE: "One of the products has an invalid price. Please contact the seller.",
      INVALID_ORDER_TOTAL: "The order total is outside the supported price range. Please contact support."
    };
    return NextResponse.json({ error: messages[code] || "Unable to create the order." }, { status: code === "PENDING_ORDER_LIMIT" ? 429 : code === "SELLER_NOT_APPROVED" || code === "INSUFFICIENT_STOCK" || code === "MIXED_CURRENCIES" || code === "UNSUPPORTED_CURRENCY" || code === "INVALID_PRODUCT_PRICE" || code === "INVALID_ORDER_TOTAL" ? 409 : 400 });
  } finally {
    await session.endSession();
  }
}