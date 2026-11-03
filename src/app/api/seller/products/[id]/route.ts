import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product identifier." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A valid inventory update is required." }, { status: 400 });
  }

  const updates: { stock?: number; lowStockThreshold?: number; updatedAt: Date } = { updatedAt: new Date() };
  if (Object.prototype.hasOwnProperty.call(body, "stock")) {
    if (!Number.isSafeInteger(body.stock) || body.stock < 0 || body.stock > 100000000) {
      return NextResponse.json({ error: "Stock must be a whole number between 0 and 100,000,000." }, { status: 400 });
    }
    updates.stock = body.stock;
  }
  if (Object.prototype.hasOwnProperty.call(body, "lowStockThreshold")) {
    if (!Number.isSafeInteger(body.lowStockThreshold) || body.lowStockThreshold < 1 || body.lowStockThreshold > 1000000) {
      return NextResponse.json({ error: "Low-stock threshold must be a whole number between 1 and 1,000,000." }, { status: 400 });
    }
    updates.lowStockThreshold = body.lowStockThreshold;
  }
  if (Object.keys(updates).length === 1) {
    return NextResponse.json({ error: "No supported inventory changes were supplied." }, { status: 400 });
  }

  const result = await (await getDatabase()).collection("products").updateOne(
    { _id: new ObjectId(id), sellerId: user._id.toString() },
    { $set: updates },
  );
  if (result.matchedCount !== 1) {
    return NextResponse.json({ error: "Product not found in your inventory." }, { status: 404 });
  }

  return NextResponse.json({ message: "Inventory updated successfully." }, { headers: { "Cache-Control": "no-store" } });
}
