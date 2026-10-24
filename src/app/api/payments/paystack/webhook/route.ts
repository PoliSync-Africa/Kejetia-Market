import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoClient } from "@/lib/mongodb";
import { markOrderPaid, verifyPaystackSignature } from "@/lib/payments";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  if (!verifyPaystackSignature(rawBody, signature)) return new NextResponse("Unauthorized", { status: 401 });

  const payload = JSON.parse(rawBody) as { event?: string; data?: { reference?: string; amount?: number; currency?: string; id?: number } };
  if (payload.event !== "charge.success" || !payload.data?.reference) return NextResponse.json({ ok: true });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const reference = payload.data.reference;
  const order = await db.collection("orders").findOne({ "payment.reference": reference });
  if (!order) return NextResponse.json({ ok: true });

  try {
    await db.collection("payment_events").insertOne({
      key: `paystack:${reference}:charge.success`,
      provider: "paystack",
      reference,
      receivedAt: new Date(),
      payload: { event: payload.event, reference }
    });
  } catch {
    return NextResponse.json({ ok: true });
  }

  const amount = Number(payload.data.amount) / 100;
  await markOrderPaid(db, order._id, "paystack", reference, payload.data.id ? String(payload.data.id) : null, amount, String(payload.data.currency || order.currency));
  return NextResponse.json({ ok: true });
}
