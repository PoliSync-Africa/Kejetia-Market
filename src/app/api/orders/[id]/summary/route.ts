import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { calculatePlatformFee, DEFAULT_PLATFORM_FEE_BPS } from "@/lib/payments";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const db = await getDatabase();
  const order = await db.collection("orders").findOne(
    { _id: new ObjectId(id), buyerId: user._id },
    { projection: { subtotal: 1, deliveryFee: 1, platformFee: 1, platformFeeBps: 1, total: 1, currency: 1, status: 1, payment: 1 } }
  );
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const subtotal = Math.round(Number(order.subtotal || 0) * 100) / 100;
  const platformFeeBps = DEFAULT_PLATFORM_FEE_BPS;
  const platformFee = calculatePlatformFee(subtotal, platformFeeBps);
  const deliveryFee = Math.round(Number(order.deliveryFee || 0) * 100) / 100;
  const sellerNet = Math.round((subtotal - platformFee) * 100) / 100;
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;
  if (Math.round(Number(order.platformFee || 0) * 100) / 100 !== platformFee ||
      Math.round(Number(order.total || 0) * 100) / 100 !== total) {
    return NextResponse.json({ error: "Order totals need to be refreshed. Please recreate the order from your cart." }, { status: 409 });
  }

  return NextResponse.json({
    orderId: order._id.toString(),
    subtotal, platformFee, platformFeeBps, feeRatePercent: 3.7, sellerNet,
    deliveryFee, total, currency: order.currency || "GHS",
    status: order.status, paid: order.payment?.status === "paid"
  }, { headers: { "Cache-Control": "no-store" } });
}
