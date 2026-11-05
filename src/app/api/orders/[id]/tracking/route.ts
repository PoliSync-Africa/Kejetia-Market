import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";

type DeliveryTracking = {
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
};
type OrderItem = { sellerId?: string };
type DeliveryEvent = DeliveryTracking & {
  event: string;
  createdAt: Date;
  sellerId?: string;
  sellerName?: string;
};
type OrderRecord = {
  _id: ObjectId;
  buyerId?: ObjectId;
  items?: OrderItem[];
  status?: string;
  payment?: { status?: string; reference?: string | null };
  deliveryTracking?: DeliveryTracking;
  sellerDeliveryTracking?: Record<string, DeliveryTracking>;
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
  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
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

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const session = client.startSession();
  const orderId = new ObjectId(id);
  const orders = db.collection<OrderRecord>("orders");
  const sellerId = user._id.toString();
  const sellerName = [user.firstName, user.surname].filter(Boolean).join(" ").slice(0, 160);
  let responseTracking: DeliveryTracking | null = null;
  let overallStatus = "";
  let buyerIdForNotification: ObjectId | undefined;

  try {
    await session.withTransaction(async () => {
      const order = await orders.findOne({ _id: orderId }, { session });
      if (!order) throw new Error("NOT_FOUND");
      buyerIdForNotification = order.buyerId;
      if (!(order.items || []).some((item) => item.sellerId === sellerId)) throw new Error("NOT_SELLER_ORDER");
      if (order.status === "cancelled" || order.status === "refunded") throw new Error("ORDER_TERMINAL");

      // Never allow dispatch until the payment provider has confirmed payment.
      const paymentStatus = order.payment?.status;
      const legacyPaidOrder = paymentStatus == null && order.status === "paid";
      if (paymentStatus !== "paid" && !legacyPaidOrder) {
        throw new Error("PAYMENT_NOT_CONFIRMED");
      }

      const existingSellerTracking = order.sellerDeliveryTracking?.[sellerId];
      if (existingSellerTracking?.status === "delivered") {
        throw new Error("ALREADY_DELIVERED");
      }
      if (existingSellerTracking?.status === "handed_to_driver" && status === "pending_delivery") {
        throw new Error("DELIVERY_STATE_REGRESSION");
      }
      if (status === "delivered" && existingSellerTracking?.status !== "handed_to_driver" && existingSellerTracking?.status !== "delivered") {
        throw new Error("DELIVERY_HANDOVER_REQUIRED");
      }

      const now = new Date();
      const trackingUpdate: DeliveryTracking = {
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

      const sellerIds = [...new Set((order.items || []).map((item) => item.sellerId).filter((value): value is string => typeof value === "string" && value.length > 0))];
      const sellerTrackings: Record<string, DeliveryTracking> = { ...(order.sellerDeliveryTracking || {}), [sellerId]: trackingUpdate };
      const allSellersDelivered = sellerIds.length > 0 && sellerIds.every((id) => sellerTrackings[id]?.status === "delivered");
      const anySellerInTransitOrDelivered = sellerIds.some((id) => sellerTrackings[id]?.status === "handed_to_driver" || sellerTrackings[id]?.status === "delivered");

      const preserveFulfilmentStatus = ["packed", "shipped", "out_for_delivery"].includes(String(order.status));
      overallStatus = allSellersDelivered
        ? "delivered"
        : anySellerInTransitOrDelivered
          ? "partially_fulfilled"
          : preserveFulfilmentStatus
            ? String(order.status)
            : "processing";

      const overallTracking: DeliveryTracking = allSellersDelivered
        ? trackingUpdate
        : {
            ...trackingUpdate,
            status: anySellerInTransitOrDelivered ? "partially_fulfilled" : "pending_delivery"
          };
      const event: DeliveryEvent = {
        ...trackingUpdate,
        event: status,
        createdAt: now,
        sellerId,
        sellerName
      };

      await orders.updateOne(
        { _id: orderId },
        {
          $set: {
            [`sellerDeliveryTracking.${sellerId}`]: trackingUpdate,
            deliveryTracking: overallTracking,
            status: overallStatus,
            updatedAt: now
          },
          $push: { deliveryHistory: event }
        },
        { session }
      );
      responseTracking = trackingUpdate;
    });

    const confirmedTracking = responseTracking as DeliveryTracking | null;
    if (buyerIdForNotification && confirmedTracking) {
      const eventKey = `delivery_${confirmedTracking.status}_seller_${sellerId}`;
      const title = confirmedTracking.status === "delivered"
        ? "Seller marked your shipment delivered"
        : confirmedTracking.status === "handed_to_driver"
          ? "Your order is with the delivery driver"
          : "Delivery status updated";
      const message = confirmedTracking.status === "delivered"
        ? `Seller ${sellerName || "your seller"} marked their shipment for order ${id} as delivered. Please confirm receipt only after you receive your items.`
        : confirmedTracking.status === "handed_to_driver"
          ? `Seller ${sellerName || "your seller"} handed the shipment for order ${id} to the delivery driver.`
          : `Delivery tracking for order ${id} was updated by ${sellerName || "your seller"}.`;
      await createOrderNotification(db, {
        recipientId: buyerIdForNotification,
        orderId: id,
        event: eventKey,
        title,
        message,
        metadata: { sellerId, sellerName, deliveryStatus: confirmedTracking.status }
      });
    }

    return NextResponse.json(
      { ok: true, tracking: confirmedTracking, orderStatus: overallStatus },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const code = error instanceof Error ? error.message : "TRACKING_UPDATE_FAILED";
    const messages: Record<string, string> = {
      NOT_FOUND: "Order not found.",
      NOT_SELLER_ORDER: "This order does not contain your products.",
      ORDER_TERMINAL: "Cancelled or refunded orders cannot receive delivery updates.",
      PAYMENT_NOT_CONFIRMED: "Delivery updates are locked until verified payment is confirmed.",
      ALREADY_DELIVERED: "Your items are already marked delivered and cannot be moved back to an earlier delivery state.",
      DELIVERY_STATE_REGRESSION: "Delivery status cannot move backwards from handed to driver to pending delivery.",
      DELIVERY_HANDOVER_REQUIRED: "Mark the order as handed to the driver before marking it delivered."
    };
    const statusCode = code === "NOT_FOUND" ? 404 : code === "NOT_SELLER_ORDER" ? 403 : code === "ORDER_TERMINAL" || code === "PAYMENT_NOT_CONFIRMED" || code === "ALREADY_DELIVERED" || code === "DELIVERY_STATE_REGRESSION" || code === "DELIVERY_HANDOVER_REQUIRED" ? 409 : 500;
    return NextResponse.json({ error: messages[code] || "Unable to update delivery tracking." }, { status: statusCode });
  } finally {
    await session.endSession();
  }
}
