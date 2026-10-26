import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

type OrderItem = { sellerId?: string };
type DeliveryEvent = {
  status: string;
  senderName: string;
  senderPhone: string;
  vehicle: string;
  deliveryTime: string;
  from: string;
  to: string;
  note: string;
  updatedAt: Date;
  updatedBy: string;
  event: string;
  createdAt: Date;
};
type OrderRecord = {
  _id: ObjectId;
  items?: OrderItem[];
  status?: string;
  payment?: { status?: string; reference?: string | null };
  deliveryTracking?: { status?: string; from?: string; to?: string };
  deliveryHistory?: DeliveryEvent[];
};

export const dynamic = "force-dynamic";

const DELIVERY_STATES = ["pending_delivery", "handed_to_driver", "delivered"] as const;
type DeliveryState = (typeof DELIVERY_STATES)[number];

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
  }

  const { id } = await params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid order." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const status = typeof body?.status === "string" ? body.status as DeliveryState : "";
  if (!DELIVERY_STATES.includes(status as DeliveryState)) {
    return NextResponse.json({ error: "Choose pending_delivery, handed_to_driver, or delivered." }, { status: 400 });
  }

  const senderName = typeof body?.senderName === "string" ? body.senderName.trim().slice(0, 120) : "";
  const senderPhone = typeof body?.senderPhone === "string" ? body.senderPhone.trim().slice(0, 40) : "";
  const vehicle = typeof body?.vehicle === "string" ? body.vehicle.trim().slice(0, 40) : "";
  const deliveryTime = typeof body?.deliveryTime === "string" ? body.deliveryTime.trim().slice(0, 80) : "";
  const from = typeof body?.from === "string" ? body.from.trim().slice(0, 160) : "";
  const to = typeof body?.to === "string" ? body.to.trim().slice(0, 160) : "";
  if (status !== "pending_delivery" && (!senderName || !senderPhone || !vehicle || !deliveryTime || !from || !to)) {
    return NextResponse.json({ error: "From, destination, driver/rider name, telephone, vehicle registration and delivery time are required before handover or delivery." }, { status: 400 });
  }

  const db = await getDatabase();
  const orderId = new ObjectId(id);
  const orders = db.collection<OrderRecord>("orders");
  const order = await orders.findOne({ _id: orderId });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const sellerId = user._id.toString();
  if (!(order.items || []).some((item) => item.sellerId === sellerId)) {
    return NextResponse.json({ error: "This order does not contain your products." }, { status: 403 });
  }

  // Never allow dispatch until the payment provider has confirmed payment.
  if (order.payment?.status !== "paid" && order.status !== "paid" && order.status !== "processing" && order.status !== "shipped") {
    return NextResponse.json({ error: "Delivery updates are locked until verified payment is confirmed." }, { status: 409 });
  }
  if (order.deliveryTracking?.status === "delivered" && status !== "delivered") {
    return NextResponse.json({ error: "A delivered order cannot be moved back to an earlier delivery state." }, { status: 409 });
  }

  const now = new Date();
  const trackingUpdate = {
    status,
    senderName: status === "pending_delivery" ? "" : senderName,
    senderPhone: status === "pending_delivery" ? "" : senderPhone,
    vehicle: status === "pending_delivery" ? "" : vehicle,
    deliveryTime: status === "pending_delivery" ? "" : deliveryTime,
    from: status === "pending_delivery" ? "" : from,
    to: status === "pending_delivery" ? "" : to,
    note: typeof body?.note === "string" ? body.note.trim().slice(0, 300) : "",
    updatedAt: now,
    updatedBy: sellerId
  };
  const event = { ...trackingUpdate, event: status, createdAt: now };
  const orderStatus = status === "delivered" ? "delivered" : status === "handed_to_driver" ? "shipped" : "processing";
  await orders.updateOne(
    { _id: orderId },
    { $set: { deliveryTracking: trackingUpdate, updatedAt: now, status: orderStatus }, $push: { deliveryHistory: event } }
  );

  return NextResponse.json({ ok: true, tracking: trackingUpdate }, { headers: { "Cache-Control": "no-store" } });
}
