import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const fallbackProducts = [
  { _id: "sample-1", name: "Wireless headphones with deep bass", category: "Electronics", price: 349, currency: "GHS", image: "https://images.unsplash.com/photo-1508636571-6e6c0a8a5f5a?auto=format&fit=crop&w=800&q=85", sellerName: "SoundHouse", source: "catalogue-preview" },
  { _id: "sample-2", name: "Everyday classic sneakers", category: "Fashion", price: 285, currency: "GHS", image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=85", sellerName: "Accra Streetwear", source: "catalogue-preview" }
];

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) || "";
  const category = request.nextUrl.searchParams.get("category")?.trim().slice(0, 80) || "";
  const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 24);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(60, Math.floor(rawLimit))) : 24;

  if (!process.env.MONGODB_URI) {
    return NextResponse.json({
      items: fallbackProducts.filter((product) => (!query || product.name.toLowerCase().includes(query.toLowerCase())) && (!category || product.category.toLowerCase() === category.toLowerCase())),
      source: "preview",
      configured: false,
      message: "Catalogue preview only. Connect MongoDB to enable persistent products."
    }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const db = await getDatabase();
    const filter: Record<string, unknown> = { status: "active" };
    if (category) filter.category = category;
    if (query) filter.$text = { $search: query };
    const items = await db.collection("products").find(filter).sort({ featured: -1, createdAt: -1 }).limit(limit).toArray();
    return NextResponse.json({ items, source: "database", configured: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({
      items: fallbackProducts.map((product) => ({ _id: product._id, name: product.name, category: product.category, price: product.price, currency: product.currency, image: product.image, sellerName: product.sellerName, source: "catalogue-preview" })),
      source: "preview",
      configured: true,
      warning: "Database catalogue unavailable; preview fallback returned."
    }, { headers: { "Cache-Control": "no-store" } });
  }
}
