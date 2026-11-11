import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { isGuestOrderAuthorized } from "@/lib/guest-session";
import { calculateOrderPlatformFee, DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";
import { getDatabase } from "@/lib/mongodb";
import { calculateProductPricing } from "@/lib/product-pricing";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const db = await getDatabase();
  const order = await db.collection("orders").findOne(
    { _id: new ObjectId(id) },
    { projection: { buyerId: 1, guestSessionHash: 1, guestAccessTokenHash: 1, guestAccessExpiresAt: 1, items: 1, subtotal: 1, shippingFee: 1, deliveryFee: 1, tax: 1, discount: 1, platformFee: 1, platformFeeBps: 1, total: 1, currency: 1, status: 1, payment: 1 } }
  );
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const accountOwnsOrder = Boolean(user && order.buyerId && String(order.buyerId) === String(user._id));
  const guestOwnsOrder = !order.buyerId && isGuestOrderAuthorized(request, id, order);
  if (!accountOwnsOrder && !guestOwnsOrder) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const subtotal = Math.round(Number(order.subtotal || 0) * 100) / 100;
  const orderItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const savedOrderFeeBps = order.platformFeeBps == null ? Number.NaN : Number(order.platformFeeBps);
  const platformFeeBps = Number.isSafeInteger(savedOrderFeeBps) && savedOrderFeeBps >= 0 && savedOrderFeeBps <= 10000
    ? savedOrderFeeBps
    : DEFAULT_PLATFORM_FEE_BPS;
  const savedPlatformFee = order.platformFee == null ? Number.NaN : Number(order.platformFee);
  const platformFee = Math.round((Number.isFinite(savedPlatformFee) && savedPlatformFee >= 0
    ? savedPlatformFee
    : calculateOrderPlatformFee(orderItems, platformFeeBps)) * 100) / 100;
  const shippingFee = Math.round(Number(order.shippingFee || 0) * 100) / 100;
  const deliveryFee = Math.round(Number(order.deliveryFee || 0) * 100) / 100;
  const tax = Math.round(Number(order.tax || 0) * 100) / 100;
  const discount = Math.round(Number(order.discount || 0) * 100) / 100;
  const sellerNet = Math.round((subtotal - platformFee) * 100) / 100;
  const items = (Array.isArray(order.items) ? order.items : []).map((item: {
    productId?: ObjectId | string; name?: string; quantity?: number; listPrice?: number; unitPrice?: number;
    discountPercent?: number; image?: string; description?: string; category?: string; brand?: string;
    sku?: string; condition?: string; warranty?: string; shippingInfo?: string; sizes?: string[]; colors?: string[];
    promotion?: { status?: unknown; label?: unknown } | null;
  }) => ({
    productId: item.productId ? String(item.productId) : "",
    name: String(item.name || "Product"),
    quantity: Math.max(0, Number(item.quantity) || 0),
    listPrice: Math.max(0, Number(item.listPrice ?? item.unitPrice) || 0),
    unitPrice: Math.max(0, Number(item.unitPrice) || 0),
    discountPercent: Math.max(0, Number(item.discountPercent) || 0),
    promotionLabel: calculateProductPricing({ price: item.listPrice ?? item.unitPrice, promotion: item.promotion }).promotionWindowActive && typeof item.promotion?.label === "string" ? item.promotion.label : null,
    image: typeof item.image === "string" ? item.image : "",
    description: typeof item.description === "string" ? item.description : "",
    category: typeof item.category === "string" ? item.category : "",
    brand: typeof item.brand === "string" ? item.brand : "",
    sku: typeof item.sku === "string" ? item.sku : "",
    condition: typeof item.condition === "string" ? item.condition : "",
    warranty: typeof item.warranty === "string" ? item.warranty : "",
    shippingInfo: typeof item.shippingInfo === "string" ? item.shippingInfo : "",
    sizes: Array.isArray(item.sizes) ? item.sizes.filter((value): value is string => typeof value === "string") : [],
    colors: Array.isArray(item.colors) ? item.colors.filter((value): value is string => typeof value === "string") : []
  }));
  const productSavings = Math.round(items.reduce((sum, item) => sum + Math.max(0, item.listPrice - item.unitPrice) * item.quantity, 0) * 100) / 100;
  const total = Math.round((subtotal + shippingFee + deliveryFee + tax - discount) * 100) / 100;
  if (Math.round(Number(order.total || 0) * 100) / 100 !== total) {
    return NextResponse.json({ error: "Order totals need to be refreshed. Please recreate the order from your cart." }, { status: 409 });
  }

  return NextResponse.json({
    orderId: order._id.toString(),
    items, productSavings, subtotal, shippingFee, deliveryFee, tax, discount, platformFee, platformFeeBps,
    sellerNet, total, currency: order.currency || "GHS",
    status: order.status, paid: order.payment?.status === "paid"
  }, { headers: { "Cache-Control": "no-store" } });
}
