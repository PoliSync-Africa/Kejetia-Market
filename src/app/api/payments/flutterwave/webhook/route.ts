import { NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { calculateOrderPlatformFee, DEFAULT_PLATFORM_FEE_BPS, markOrderPaid, verifyFlutterwaveSignature } from "@/lib/payments";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("flutterwave-signature") || request.headers.get("verif-hash");
  if (!verifyFlutterwaveSignature(rawBody, signature)) return new NextResponse("Unauthorized", { status: 401 });

  const payload = JSON.parse(rawBody) as {
    event?: string;
    data?: { id?: number; tx_ref?: string; status?: string };
  };
  const reference = payload.data?.tx_ref;
  if (!reference || payload.data?.status !== "successful" || !payload.data?.id) return NextResponse.json({ ok: true });

  const secret = process.env.FLW_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secret) return new NextResponse("Payment service not configured", { status: 503 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ "payment.reference": reference });
  if (!order) return NextResponse.json({ ok: true });

  const verifyResponse = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(payload.data.id))}/verify`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store"
  });
  const verifyPayload = await verifyResponse.json().catch(() => null);
  const data = verifyPayload?.data;
  if (!verifyResponse.ok || verifyPayload?.status !== "success" || data?.status !== "successful") return NextResponse.json({ ok: true });
  const subtotal = Number(order.subtotal);
  const orderItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const expectedFee = calculateOrderPlatformFee(orderItems);
  const expectedTotal = Math.round((subtotal + Number(order.deliveryFee || 0)) * 100) / 100;
  if (
    Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
    Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
    String(data.tx_ref) !== reference ||
    String(data.currency).toUpperCase() !== String(order.currency).toUpperCase() ||
    Math.round(Number(data.amount) * 100) / 100 !== expectedTotal
  ) return NextResponse.json({ ok: true });

  try {
    await db.collection("payment_events").insertOne({
      key: `flutterwave:${payload.data.id}:${payload.event || "charge.completed"}`,
      provider: "flutterwave",
      reference,
      receivedAt: new Date()
    });
  } catch {
    // Event logging must not block a verified payment from being processed on retry.
  }

  await markOrderPaid(db, order._id, "flutterwave", reference, String(data.id), Number(order.total), String(order.currency));
  return NextResponse.json({ ok: true });
}
