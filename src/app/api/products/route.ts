import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { products as previewProducts } from "@/data/products";

export const dynamic = "force-dynamic";

const fallbackProducts = previewProducts.map((product) => ({
  _id: product.id,
  name: product.name,
  category: product.category,
  price: product.price,
  previousPrice: product.previousPrice,
  rating: product.rating,
  reviews: product.reviews,
  badge: product.badge,
  currency: "GHS",
  image: product.image,
  sellerName: product.seller,
  source: "catalogue-preview"
}));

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
    const demoItems = fallbackProducts.filter((product) =>
      (!query || product.name.toLowerCase().includes(query.toLowerCase())) &&
      (!category || product.category.toLowerCase() === category.toLowerCase())
    );
    // Keep the shared preview catalogue available for QA even when MongoDB is connected.
    // Preview IDs (p1–p8) intentionally remain local-only and cannot enter real checkout.
    const combined = [...items, ...demoItems].slice(0, limit);
    return NextResponse.json({ items: combined, source: items.length ? "database-with-demo" : "preview", configured: true, demoCount: demoItems.length }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({
      items: fallbackProducts.filter((product) => (!query || product.name.toLowerCase().includes(query.toLowerCase())) && (!category || product.category.toLowerCase() === category.toLowerCase())).slice(0, limit),
      source: "preview",
      configured: true,
      warning: "Database catalogue unavailable; preview fallback returned."
    }, { headers: { "Cache-Control": "no-store" } });
  }
}
