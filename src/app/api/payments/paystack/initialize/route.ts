import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { amountToSubunit, calculateOrderPlatformFee, DEFAULT_PLATFORM_FEE_BPS, makeReference } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!ObjectId.isValid(orderId)) return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId), buyerId: user._id });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.status !== "pending_payment" || order.payment?.status === "paid") return NextResponse.json({ error: "This order is not awaiting payment." }, { status: 409 });

  const subtotal = Number(order.subtotal);
  const orderItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const platformFee = calculateOrderPlatformFee(orderItems);
  const expectedTotal = Math.round((subtotal + Number(order.deliveryFee || 0)) * 100) / 100;
  if (!Number.isFinite(subtotal) || subtotal < 0 ||
      Math.round(Number(order.platformFee) * 100) / 100 !== platformFee ||
      Math.round(Number(order.total) * 100) / 100 !== expectedTotal) {
    return NextResponse.json({ error: "Order totals are inconsistent. Please recreate your order." }, { status: 409 });
  }

  const email = user.email || (typeof body?.email === "string" ? body.email.trim().toLowerCase() : "");
  if (!email) return NextResponse.json({ error: "A customer email is required for Paystack checkout." }, { status: 400 });

  const reference = makeReference("KMPS", order._id);
  const callback = new URL("/checkout/callback", process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin);
  callback.searchParams.set("orderId", order._id.toString());
  const callbackUrl = callback.toString();

  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      amount: String(amountToSubunit(Number(order.total))),
      currency: order.currency || "GHS",
      reference,
      callback_url: callbackUrl,
      metadata: { orderId: order._id.toString() }
    }),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.status || !payload?.data?.authorization_url) {
    return NextResponse.json({ error: "Unable to initialize Paystack checkout." }, { status: 502 });
  }

  await db.collection("orders").updateOne(
    { _id: order._id, buyerId: user._id, status: "pending_payment" },
    { $set: { "payment.provider": "paystack", "payment.reference": reference, updatedAt: new Date() } }
  );

  return NextResponse.json({ provider: "paystack", reference, authorizationUrl: payload.data.authorization_url, accessCode: payload.data.access_code });
}
