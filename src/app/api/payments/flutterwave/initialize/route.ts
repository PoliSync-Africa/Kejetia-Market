import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { calculateOrderPlatformFee, makeReference } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const secret = process.env.FLW_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Flutterwave is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!ObjectId.isValid(orderId)) return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId), buyerId: user._id });
  if (!order || order.status !== "pending_payment") return NextResponse.json({ error: "Order is not awaiting payment." }, { status: 409 });
  if (String(order.currency || "GHS").toUpperCase() !== "GHS") return NextResponse.json({ error: "Only GHS orders are supported. Please recreate this order in Ghana cedis." }, { status: 409 });
  if (order.payment?.status === "paid") return NextResponse.json({ error: "This order has already been paid." }, { status: 409 });
  if (order.payment?.reference) return NextResponse.json({ error: "A payment session has already been initialized for this order. Do not start another payment session." }, { status: 409 });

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
  if (!email) return NextResponse.json({ error: "A customer email is required for Flutterwave checkout." }, { status: 400 });

  const reference = makeReference("KMFLW", order._id);
  const claim = await db.collection("orders").updateOne(
    { _id: order._id, buyerId: user._id, status: "pending_payment", "payment.status": { $ne: "paid" },
      $or: [{ "payment.reference": { $exists: false } }, { "payment.reference": null }, { "payment.reference": "" }] },
    { $set: { "payment.provider": "flutterwave", "payment.reference": reference, "payment.initializationStartedAt": new Date(), updatedAt: new Date() } }
  );
  if (claim.modifiedCount !== 1) return NextResponse.json({ error: "Payment initialization is already in progress or a payment session already exists. Please refresh the order before trying again." }, { status: 409 });

  const redirectUrlObject = new URL("/checkout/callback", process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin);
  redirectUrlObject.searchParams.set("orderId", order._id.toString());
  const redirectUrl = redirectUrlObject.toString();

  let response: Response;
  let payload: { status?: string; data?: { link?: string } } | null;
  try {
    response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: reference,
        amount: Number(order.total),
        currency: "GHS",
        redirect_url: redirectUrl,
        customer: { email, name: [user.firstName, user.surname].filter(Boolean).join(" "), phonenumber: user.phone || undefined },
        customizations: { title: "Kejetia Market" },
        meta: { orderId: order._id.toString() }
      }),
      cache: "no-store"
    });
    payload = await response.json().catch(() => null);
  } catch {
    await db.collection("orders").updateOne(
      { _id: order._id, buyerId: user._id, status: "pending_payment", "payment.reference": reference },
      { $unset: { "payment.provider": "", "payment.reference": "", "payment.initializationStartedAt": "" }, $set: { updatedAt: new Date() } }
    );
    return NextResponse.json({ error: "Unable to initialize Flutterwave checkout. Please try again." }, { status: 502 });
  }

  if (!response.ok || payload?.status !== "success" || !payload?.data?.link) {
    await db.collection("orders").updateOne(
      { _id: order._id, buyerId: user._id, status: "pending_payment", "payment.reference": reference },
      { $unset: { "payment.provider": "", "payment.reference": "", "payment.initializationStartedAt": "" }, $set: { updatedAt: new Date() } }
    );
    return NextResponse.json({ error: "Unable to initialize Flutterwave checkout." }, { status: 502 });
  }

  return NextResponse.json({ provider: "flutterwave", reference, checkoutUrl: payload.data.link });
}
