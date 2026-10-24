import { NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { markOrderPaid, verifyFlutterwaveSignature } from "@/lib/payments";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("flutterwave-signature") || request.headers.get("verif-hash");
  if (!verifyFlutterwaveSignature(rawBody, signature)) return new NextResponse("Unauthorized", { status: 401 });

  const payload = JSON.parse(rawBody) as {
    event?: string;
    data?: { id?: number; tx_ref?: string; status?: string; amount?: number; currency?: string };
  };
  const reference = payload.data?.tx_ref;
  if (!reference || payload.data?.status !== "successful") return NextResponse.json({ ok: true });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ "payment.reference": reference });
  if (!order) return NextResponse.json({ ok: true });

  const key = `flutterwave:${payload.data?.id || reference}:${payload.event || "charge.completed"}`;
  try {
    await db.collection("payment_events").insertOne({ key, provider: "flutterwave", reference, receivedAt: new Date() });
  } catch {
    return NextResponse.json({ ok: true });
  }

  if (payload.data?.amount == null || !payload.data.currency) return NextResponse.json({ ok: true });
  await markOrderPaid(db, order._id, "flutterwave", reference, payload.data.id ? String(payload.data.id) : null, Number(order.total), String(payload.data.currency));
  return NextResponse.json({ ok: true });
}
