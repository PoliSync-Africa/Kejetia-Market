import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { calculateOrderPlatformFee, DEFAULT_PLATFORM_FEE_BPS, markOrderPaid } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const secret = process.env.FLW_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Flutterwave is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
  if (!reference) return NextResponse.json({ error: "reference is required." }, { status: 400 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ "payment.reference": reference, buyerId: user._id });
  if (!order) return NextResponse.json({ error: "Payment reference does not match an order." }, { status: 404 });

  const response = await fetch(`https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store"
  });
  const payload = await response.json().catch(() => null);
  const data = payload?.data;
  if (!response.ok || payload?.status !== "success" || data?.status !== "successful") {
    return NextResponse.json({ paid: false, status: data?.status || "unverified" }, { status: 409 });
  }

  const subtotal = Number(order.subtotal);
  const expectedFee = calculateOrderPlatformFee(Array.isArray(order.items) ? order.items : []);
  const expectedTotal = Math.round((subtotal + Number(order.deliveryFee || 0)) * 100) / 100;
  if (
    Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
    Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
    String(data.tx_ref) !== reference ||
    String(data.currency).toUpperCase() !== String(order.currency).toUpperCase() ||
    Math.round(Number(data.amount) * 100) / 100 !== expectedTotal
  ) {
    return NextResponse.json({ error: "Payment details do not match the order." }, { status: 409 });
  }

  await markOrderPaid(db, order._id, "flutterwave", reference, data.id ? String(data.id) : null, Number(order.total), String(order.currency));
  return NextResponse.json({ paid: true, orderId: order._id.toString(), status: "paid" });
}
