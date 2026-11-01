import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { normalizeImageBuffer, ImageProcessingError } from "@/lib/image-processing";
import { products as previewProducts } from "@/data/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Image search is not configured yet. The marketplace administrator must configure the AI search service." }, { status: 503 });
  }

  try {
    const form = await request.formData();
    const file = form.get("image");
    const language = String(form.get("language") || "en");
    if (!(file instanceof File)) return NextResponse.json({ error: "Upload a product photo to search." }, { status: 400 });
    if (file.size < 1 || file.size > 15 * 1024 * 1024) return NextResponse.json({ error: "Images must be between 1 byte and 15 MB." }, { status: 413 });
    if (!file.type.startsWith("image/")) return NextResponse.json({ error: "Choose a valid image file." }, { status: 415 });

    const normalized = await normalizeImageBuffer(Buffer.from(await file.arrayBuffer()), "product");
    const imageDataUrl = `data:${normalized.contentType};base64,${normalized.buffer.toString("base64")}`;
    const languageInstruction = language === "tw"
      ? "Return the product description and search terms in English, while considering common Ghanaian/Akan/Asante Twi names for the object."
      : language === "fr"
        ? "Understand the image, but return the search terms in English so they can match the marketplace catalogue."
        : "Return search terms in English.";

    const visionResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_SEARCH_MODEL || "gpt-4o-mini",
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You identify retail products from photos for marketplace search. Return JSON only with keys: query (short product name), terms (array of up to 8 short search terms including object type, visible brand/model when legible, and distinctive attributes). Do not invent unreadable brands. Prefer broad useful terms over guesses." },
          { role: "user", content: [
            { type: "text", text: `Identify the main purchasable product in this photo and suggest catalogue search terms. ${languageInstruction}` },
            { type: "image_url", image_url: { url: imageDataUrl, detail: "high" } }
          ] }
        ]
      })
    });
    if (!visionResponse.ok) {
      return NextResponse.json({ error: "The visual search service could not analyse this photo right now." }, { status: 502 });
    }
    const visionPayload = await visionResponse.json();
    const raw = visionPayload?.choices?.[0]?.message?.content;
    let analysis: { query?: string; terms?: unknown[] };
    try { analysis = JSON.parse(typeof raw === "string" ? raw : "{}"); }
    catch { return NextResponse.json({ error: "The photo could not be identified. Try a clearer product image." }, { status: 422 }); }
    const terms = Array.from(new Set([analysis.query, ...(Array.isArray(analysis.terms) ? analysis.terms : [])]
      .filter((term): term is string => typeof term === "string")
      .map(term => term.trim().slice(0, 80))
      .filter(Boolean))).slice(0, 8);
    if (!terms.length) return NextResponse.json({ query: "", items: [] });

    let items: Record<string, unknown>[] = [];
    if (process.env.MONGODB_URI) {
      const db = await getDatabase();
      const clauses = terms.map(term => {
        const regex = { $regex: escapeRegex(term), $options: "i" };
        return { $or: ["name", "description", "category", "brand", "sku"].map(field => ({ [field]: regex })) };
      });
      const found = await db.collection("products").find({ status: "active", $or: clauses }).sort({ featured: -1, createdAt: -1 }).limit(30).toArray();
      items = found.map(item => ({ ...item, _id: String(item._id), sellerName: item.sellerName || item.seller || "Marketplace seller" }));
    } else {
      const normalizedTerms = terms.map(term => term.toLowerCase());
      items = previewProducts.filter(product => {
        const text = [product.name, product.category, product.seller].join(" ").toLowerCase();
        return normalizedTerms.some(term => text.includes(term));
      }).map(product => ({
        _id: product.id, name: product.name, category: product.category, price: product.price,
        rating: product.rating, reviews: product.reviews, image: product.image, sellerName: product.seller
      }));
    }
    return NextResponse.json({ query: analysis.query || terms[0], terms, items, matchType: "visual-description" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ImageProcessingError) {
      const status = error.code === "too_large" ? 413 : error.code === "unsupported" ? 415 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Image search is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
