import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const ALLOWED_BUSINESS_TYPES = ["retail", "wholesale", "suppliers", "manufacturers"];

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Product details require the catalogue database." }, { status: 503 });

  try {
    const db = await getDatabase();
    const product = await db.collection("products").findOne({ _id: new ObjectId(id), status: "active" });
    if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });

    const rawSellerId = typeof product.sellerId === "string" ? product.sellerId : String(product.sellerId || "");
    const sellerIdObject = ObjectId.isValid(rawSellerId) ? new ObjectId(rawSellerId) : null;
    if (!sellerIdObject) return NextResponse.json({ error: "Product not found." }, { status: 404 });

    const [sellerProfile, sellerUser] = await Promise.all([
      db.collection("seller_profiles").findOne(
        { $or: [{ userId: rawSellerId }, { userId: sellerIdObject }] },
        { projection: { storeName: 1, publishStoreName: 1, userId: 1, businessType: 1 } },
      ),
      db.collection("users").findOne(
        { _id: sellerIdObject, role: "seller", sellerStatus: "approved" },
        { projection: { _id: 1, businessVerified: 1 } },
      ),
    ]);

    // Direct product URLs must enforce the same seller eligibility as the public catalogue.
    if (!sellerUser || !sellerProfile || !ALLOWED_BUSINESS_TYPES.includes(String(sellerProfile.businessType || ""))) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const publishStoreName = sellerProfile.publishStoreName === true && typeof sellerProfile.storeName === "string";
    const storeName = publishStoreName ? sellerProfile.storeName.trim() : "";
    const publicItem = {
      ...product,
      seller: storeName,
      sellerName: undefined,
      sellerBusinessType: undefined,
      sellerEmail: undefined,
      sellerPhone: undefined,
      sellerContact: undefined,
      vendorName: undefined,
      vendorEmail: undefined,
      vendorPhone: undefined,
      storeName,
      sellerStoreName: storeName,
      sellerBusinessVerified: sellerUser.businessVerified === true,
    };
    return NextResponse.json({ item: publicItem }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The product catalogue is temporarily unavailable." }, { status: 503 });
  }
}
