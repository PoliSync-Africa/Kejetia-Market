import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { calculateOrderTotal } from "@/lib/marketplace";
import { calculateOrderPlatformFee, calculateStandardShippingFee, DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const orders = await db.collection("orders").find({ buyerId: user._id }).sort({ createdAt: -1 }).limit(100).toArray();
  return NextResponse.json({ items: orders }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const shipping = body?.shipping;
  if (!shipping || typeof shipping !== "object") return NextResponse.json({ error: "Complete shipping details are required." }, { status: 400 });
  const required = ["fullName", "phone", "addressLine1", "city", "region", "country"] as const;
  if (required.some((key) => !cleanText(shipping[key], key === "phone" ? 40 : 160))) {
    return NextResponse.json({ error: "Complete shipping details are required." }, { status: 400 });
  }

  const ghanaRegions = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];
  if (cleanText(shipping.country, 80) === "Ghana" && !ghanaRegions.includes(cleanText(shipping.region, 80))) return NextResponse.json({ error: "Select one of Ghana’s 16 regions." }, { status: 400 });

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const session = client.startSession();

  try {
    let createdOrder: Record<string, unknown> | null = null;
    await session.withTransaction(async () => {
      const cart = await db.collection("carts").findOne({ userId: user._id }, { session });
      const cartItems = Array.isArray(cart?.items) ? cart.items : [];
      if (!cartItems.length) throw new Error("CART_EMPTY");

      const productIds = cartItems.map((item: { productId: ObjectId }) => item.productId);
      const products = await db.collection("products").find({ _id: { $in: productIds }, status: "active" }, { session }).toArray();
      const byId = new Map(products.map((product) => [product._id.toString(), product]));

      // Competitive seller commission: 1.5% for a seller's first 90 days or
      // qualifying sellers with at least GHS 20,000 in paid merchandise sales
      // during the previous 30 days; otherwise 2%. Unknown account data defaults to 2%.
      const sellerIdStrings = [...new Set(products.map((product) => String(product.sellerId || "")).filter(Boolean))];
      const sellerObjectIds = sellerIdStrings.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
      const sellerAccounts = sellerObjectIds.length
        ? await db.collection("users").find({ _id: { $in: sellerObjectIds } }, { projection: { createdAt: 1 } , session }).toArray()
        : [];
      const sellerCreatedAt = new Map(sellerAccounts.map((seller) => [String(seller._id), seller.createdAt ? new Date(seller.createdAt).getTime() : 0]));
      const recentSales = await db.collection("orders").aggregate([
        { $match: { "payment.status": "paid", createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }, "items.sellerId": { $in: [...sellerIdStrings, ...sellerObjectIds] } } },
        { $unwind: "$items" },
        { $match: { "items.sellerId": { $in: [...sellerIdStrings, ...sellerObjectIds] } } },
        { $group: { _id: { $toString: "$items.sellerId" }, gross: { $sum: { $multiply: ["$items.unitPrice", "$items.quantity"] } } } }
      ], { session }).toArray();
      const sellerRecentGross = new Map(recentSales.map((sale) => [String(sale._id), Number(sale.gross || 0)]));
      const sellerFeeBps = new Map(sellerIdStrings.map((sellerId) => {
        const createdAt = sellerCreatedAt.get(sellerId) || 0;
        const isNewSeller = createdAt > 0 && createdAt >= Date.now() - 90 * 24 * 60 * 60 * 1000;
        const isHighVolumeSeller = (sellerRecentGross.get(sellerId) || 0) >= 20000;
        return [sellerId, isNewSeller || isHighVolumeSeller ? 150 : DEFAULT_PLATFORM_FEE_BPS] as const;
      }));

      const items = cartItems.map((cartItem: { productId: ObjectId; quantity: number }) => {
        const product = byId.get(cartItem.productId.toString());
        if (!product) throw new Error("PRODUCT_UNAVAILABLE");
        if (typeof product.currency === "string" && product.currency.trim().toUpperCase() !== "GHS") throw new Error("UNSUPPORTED_CURRENCY");
        if (!Number.isInteger(cartItem.quantity) || cartItem.quantity < 1 || cartItem.quantity > product.stock) throw new Error("INSUFFICIENT_STOCK");
        const promotion = product.promotion;
        const now = Date.now();
        const promotionActive = promotion?.status === "active" &&
          (!promotion.startsAt || new Date(promotion.startsAt).getTime() <= now) &&
          (!promotion.endsAt || new Date(promotion.endsAt).getTime() >= now) &&
          Number(promotion.discountPrice) > 0 &&
          Number(promotion.discountPrice) < Number(product.price);
        return {
          productId: product._id,
          sellerId: product.sellerId,
          sellerName: product.sellerName,
          name: product.name,
          image: product.image || product.images?.[0] || "",
          unitPrice: promotionActive ? Number(promotion.discountPrice) : Number(product.price),
          listPrice: Number(product.price),
          promotion: (() => {
            return promotionActive ? {
              label: typeof promotion.label === "string" ? promotion.label.slice(0, 60) : "Promotion",
              status: "active",
              startsAt: promotion.startsAt || null,
              endsAt: promotion.endsAt || null
            } : null;
          })(),
          platformFeeBps: sellerFeeBps.get(String(product.sellerId || "")) ?? DEFAULT_PLATFORM_FEE_BPS,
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
      const tax = 0;
      const discount = 0;
      const total = Math.round((subtotal + shippingFee + deliveryFee + tax - discount) * 100) / 100;
      const order = {
        buyerId: user._id,
        items,
        subtotal,
        shippingFee,
        deliveryFee,
        tax,
        discount,
        platformFee,
        platformFeeBps,
        total,
        currency,
        status: "pending_payment",
        payment: { status: "unpaid", provider: null, reference: null },
        shipping: {
          fullName: cleanText(shipping.fullName, 120),
          phone: cleanText(shipping.phone, 40),
          addressLine1: cleanText(shipping.addressLine1, 200),
          addressLine2: cleanText(shipping.addressLine2, 200),
          city: cleanText(shipping.city, 80),
          region: cleanText(shipping.region, 80),
          country: cleanText(shipping.country, 80)
        },
        inventoryRestored: false,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const result = await db.collection("orders").insertOne(order, { session });
      createdOrder = { ...order, _id: result.insertedId };
    });

    return NextResponse.json({
      order: createdOrder,
      checkout: { required: true, status: "payment_pending", message: "The order is reserved. A verified payment provider must confirm payment before fulfilment." }
    }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "ORDER_FAILED";
    const messages: Record<string, string> = {
      CART_EMPTY: "Your cart is empty.",
      PRODUCT_UNAVAILABLE: "One of the products is no longer available.",
      INSUFFICIENT_STOCK: "One or more products no longer have enough stock.",
      MIXED_CURRENCIES: "Kejetia Market accepts Ghanaian cedis (GHS) only.",
      UNSUPPORTED_CURRENCY: "Kejetia Market accepts Ghanaian cedis (GHS) only. A product in your cart has an unsupported currency; contact the seller to correct its price."
    };
    return NextResponse.json({ error: messages[code] || "Unable to create the order." }, { status: code === "INSUFFICIENT_STOCK" || code === "MIXED_CURRENCIES" || code === "UNSUPPORTED_CURRENCY" ? 409 : 400 });
  } finally {
    await session.endSession();
  }
}