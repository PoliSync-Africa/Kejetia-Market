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
    return NextResponse.json({ item: product });
  } catch {
    return NextResponse.json({ error: "The product catalogue is temporarily unavailable." }, { status: 503 });
  }
}
