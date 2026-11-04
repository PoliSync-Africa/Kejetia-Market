import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Product details require the catalogue database." }, { status: 503 });

  try {
    const product = await (await getDatabase()).collection("products").findOne({ _id: new ObjectId(id), status: "active" });
    if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });

    const rawSellerId = typeof product.sellerId === "string" ? product.sellerId : String(product.sellerId || "");
    const sellerIdObject = ObjectId.isValid(rawSellerId) ? new ObjectId(rawSellerId) : null;
    const sellerProfile = await (await getDatabase()).collection("seller_profiles").findOne(
      sellerIdObject ? { $or: [{ userId: rawSellerId }, { userId: sellerIdObject }] } : { userId: rawSellerId },
      { projection: { storeName: 1, publishStoreName: 1, userId: 1 } },
    );
    const publishStoreName = sellerProfile?.publishStoreName === true && typeof sellerProfile.storeName === "string";
    const storeName = publishStoreName ? sellerProfile.storeName.trim() : "";
    const sellerUser = sellerIdObject
      ? await (await getDatabase()).collection("users").findOne(
          { _id: sellerIdObject, role: "seller", sellerStatus: "approved", businessVerified: true },
          { projection: { _id: 1 } },
        )
      : null;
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
      sellerBusinessVerified: Boolean(sellerUser),
    };
    return NextResponse.json({ item: publicItem }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The product catalogue is temporarily unavailable." }, { status: 503 });
  }
}
