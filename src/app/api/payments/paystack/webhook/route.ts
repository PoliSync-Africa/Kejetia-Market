import { NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid, verifyPaystackSignature } from "@/lib/payments";

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifyPaystackSignature(rawBody, request.headers.get("x-paystack-signature"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  let payload: {
    event?: string;
    data?: { reference?: string; id?: number };
  };
  try { payload = JSON.parse(rawBody) as typeof payload; } catch { return new NextResponse("Bad Request", { status: 400 }); }
  const reference = payload.data?.reference;
  if (payload.event !== "charge.success" || !reference) return NextResponse.json({ ok: true });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ "payment.reference": reference });
  if (!order || order.payment?.provider !== "paystack" || !["pending_payment", "paid"].includes(String(order.status))) return NextResponse.json({ ok: true });

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return new NextResponse("Payment service not configured", { status: 503 });

  const verifyResponse = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store"
  });
  const verifyPayload = await verifyResponse.json().catch(() => null);
  const data = verifyPayload?.data;

  if (!verifyResponse.ok || !verifyPayload?.status || data?.status !== "success") {
    return NextResponse.json({ ok: true });
  }
  const orderItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const expectedFee = calculateOrderPlatformFee(orderItems);
  let expectedTotal: number;
  try { expectedTotal = calculateOrderPayableTotal(order); } catch { return NextResponse.json({ error: "Order totals are invalid." }, { status: 409 }); }
  if (
    Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
    Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
    String(data.reference) !== reference ||
    Number(data.amount) !== amountToSubunit(expectedTotal) ||
    String(data.currency).toUpperCase() !== String(order.currency).toUpperCase()
  ) {
    return NextResponse.json({ ok: true });
  }

  try {
    await db.collection("payment_events").insertOne({
      key: `paystack:${reference}:${payload.event}`,
      provider: "paystack",
      reference,
      receivedAt: new Date()
    });
  } catch {
    // Event logging must not block a verified payment from being processed on retry.
  }

  await markOrderPaid(db, order._id, "paystack", reference, data.id ? String(data.id) : null, Number(order.total), String(order.currency));
  return NextResponse.json({ ok: true });
}
