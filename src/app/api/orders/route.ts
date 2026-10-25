import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { calculateOrderTotal } from "@/lib/marketplace";
import { calculateOrderPlatformFee, DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  if (["seller", "admin", "super_admin"].includes(String(user.role))) {
    const sellerOrders = await db.collection("orders").find({ "items.sellerId": user._id }).sort({ createdAt: -1 }).limit(100).toArray();
    return NextResponse.json({ items: sellerOrders }, { headers: { "Cache-Control": "no-store" } });
  }
  const orders = await db.collection("orders").find({ buyerId: user._id }).sort({ createdAt: -1 }).limit(100).toArray();
  return NextResponse.json({ items: orders }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);

  // Sellers use the same protected endpoint to record final delivery details.
  if (body?.action === "update_tracking") {
    if (!user.role || !["seller", "admin", "super_admin"].includes(String(user.role))) {
      return NextResponse.json({ error: "Seller access required." }, { status: 403 });
    }
    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    if (!ObjectId.isValid(orderId)) return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });
    const senderName = cleanText(body.senderName, 120);
    const phoneNumber = cleanText(body.phoneNumber, 40);
    const carNumber = cleanText(body.carNumber, 40);
    const deliveryTime = cleanText(body.time, 80);
    if (!senderName || !phoneNumber || !carNumber || !deliveryTime) {
      return NextResponse.json({ error: "Sender name, phone number, car number and delivery time are required." }, { status: 400 });
    }
    const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
    const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId) });
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    const sellerId = String(user._id);
    const ownsOrder = Array.isArray(order.items) && order.items.some((item: { sellerId?: unknown }) => String(item.sellerId || "") === sellerId);
    if (!ownsOrder && !["admin", "super_admin"].includes(String(user.role))) return NextResponse.json({ error: "You cannot update this order." }, { status: 403 });
    if (order.payment?.status !== "paid") return NextResponse.json({ error: "Tracking can only be completed after payment is confirmed." }, { status: 409 });
    const tracking = { senderName, phoneNumber, carNumber, time: deliveryTime, updatedAt: new Date() };
    await db.collection("orders").updateOne(
      { _id: order._id },
      { $set: { deliveryStatus: "delivered", tracking, deliveryNotification: { type: "delivered", message: "Your order has been delivered.", createdAt: new Date(), read: false }, updatedAt: new Date() } }
    );
    return NextResponse.json({ ok: true, deliveryStatus: "delivered", tracking });
  }

  const shipping = body?.shipping;
  if (!shipping || typeof shipping !== "object") return NextResponse.json({ error: "Complete shipping details are required." }, { status: 400 });
  const required = ["fullName", "phone", "addressLine1", "city", "country"] as const;
  if (required.some((key) => !cleanText(shipping[key], key === "phone" ? 40 : 160))) {
    return NextResponse.json({ error: "Complete shipping details are required." }, { status: 400 });
  }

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

      const items = cartItems.map((cartItem: { productId: ObjectId; quantity: number }) => {
        const product = byId.get(cartItem.productId.toString());
        if (!product) throw new Error("PRODUCT_UNAVAILABLE");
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
          platformFeeBps: promotionActive ? 500 : DEFAULT_PLATFORM_FEE_BPS,
          currency: product.currency || "GHS",
          quantity: cartItem.quantity
        };
      });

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
      const platformFeeBps = items.some((item: { platformFeeBps: number }) => item.platformFeeBps === 500) ? 500 : DEFAULT_PLATFORM_FEE_BPS;
      // The 3.7% platform commission is deducted from seller proceeds, not added to the buyer's bill.
      const total = Math.round(subtotal * 100) / 100;
      const order = {
        buyerId: user._id,
        items,
        subtotal,
        deliveryFee: 0,
        platformFee,
        platformFeeBps,
        total,
        currency: "GHS",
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
      INSUFFICIENT_STOCK: "One or more products no longer have enough stock."
    };
    return NextResponse.json({ error: messages[code] || "Unable to create the order." }, { status: code === "INSUFFICIENT_STOCK" ? 409 : 400 });
  } finally {
    await session.endSession();
  }
}