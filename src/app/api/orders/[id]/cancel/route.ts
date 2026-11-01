import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { restoreOrderInventory } from "@/lib/marketplace";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      const order = await db.collection("orders").findOne({ _id: new ObjectId(id), buyerId: user._id }, { session });
      if (!order) throw new Error("NOT_FOUND");
      // Inventory can be released here only for an unpaid order. Paid orders need a verified refund workflow before cancellation or stock restoration.\n      if (order.status !== "pending_payment" || order.payment?.status === "paid") throw new Error("NOT_CANCELLABLE");
      await restoreOrderInventory(db, order._id, session);
      await db.collection("orders").updateOne(
        { _id: order._id },
        { $set: { status: "cancelled", "payment.status": order.payment?.status === "paid" ? "refund_required" : "void", updatedAt: new Date() } },
        { session }
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "CANCEL_FAILED";
    return NextResponse.json(
      { error: code === "NOT_FOUND" ? "Order not found." : code === "NOT_CANCELLABLE" ? "This order can no longer be cancelled." : "Unable to cancel order." },
      { status: code === "NOT_FOUND" ? 404 : 409 }
    );
  } finally {
    await session.endSession();
  }
}