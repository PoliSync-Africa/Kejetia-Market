import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { consumeAiRateLimit } from "@/lib/ai-rate-limit";
import { getDatabase } from "@/lib/mongodb";
import { calculateProductPricing, getPromotionLabel } from "@/lib/product-pricing";
import { toPublicProduct } from "@/lib/public-product";
import { isProductPromotionAllowedByCalendar, resolveActiveFeaturedPromotionKey } from "@/lib/featured-promotion-calendar";
import { normalizeImageBuffer, ImageProcessingError } from "@/lib/image-processing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
  const rateLimit = await consumeAiRateLimit(request, "image-search", 8).catch(() => null);
  if (!rateLimit) return NextResponse.json({ error: "AI service is temporarily unavailable. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!rateLimit.allowed) return NextResponse.json({ error: "You have reached the temporary request limit. Please try again later." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(rateLimit.retryAfterSeconds) } });
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Product catalogue is temporarily unavailable because the database is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI image search is not configured yet. The marketplace administrator must add GEMINI_API_KEY in Render." }, { status: 503 });
  }

  try {
    const form = await request.formData();
    const file = form.get("image");
    const language = String(form.get("language") || "en");
    if (!(file instanceof File)) return NextResponse.json({ error: "Upload a product photo to search." }, { status: 400 });
    if (file.size < 1 || file.size > 15 * 1024 * 1024) return NextResponse.json({ error: "Images must be between 1 byte and 15 MB." }, { status: 413 });
    if (!file.type.startsWith("image/")) return NextResponse.json({ error: "Choose a valid image file." }, { status: 415 });

    const normalized = await normalizeImageBuffer(Buffer.from(await file.arrayBuffer()), "product");
    const imageBase64 = normalized.buffer.toString("base64");
    const languageInstruction = language === "tw"
      ? "The shopper selected Asante Twi (Akan, Ghana). Identify the visible retail product and consider common Asante Twi names, Ghanaian market vocabulary, everyday phrases, and code-switching with English. Return catalogue search terms in English, with any useful Twi names also included. Do not invent a brand or model that cannot be read."
      : language === "fr"
        ? "The shopper selected French. Understand the product regardless of French wording in the request; return catalogue search terms in English so they match the marketplace catalogue."
        : "The shopper selected English. Return concise catalogue search terms in English.";

    const prompt = [
      "You power product-photo search for Kejetia Market Online Shopping Mall.",
      "Identify the main purchasable product visible in the image. Return valid JSON only with keys: query (a short product name), terms (an array of up to 8 short search terms).",
      "Include the product type, visible brand/model only if legible, and distinctive attributes such as color or material when helpful.",
      "Use searchable concise words likely to match a real product catalogue. Do not describe the background unless it helps identify the product. Do not invent unreadable labels.",
      languageInstruction
    ].join(" ");

    const configuredModel = process.env.GEMINI_IMAGE_MODEL?.trim();
    // Google is restricting the Gemini 2.5 models for projects that have not
    // previously used them. Keep legacy values from Render from breaking
    // visual search, while still allowing intentional custom model overrides.
    const legacyRestrictedModels = new Set(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);
    const model = !configuredModel || legacyRestrictedModels.has(configuredModel)
      ? "gemini-3.5-flash-lite"
      : configuredModel;
    const visionResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { text: prompt },
              { inline_data: { mime_type: normalized.contentType, data: imageBase64 } }
            ]
          }],
          generationConfig: { temperature: 0.1, responseMimeType: "application/json" }
        })
      }
    );
    if (!visionResponse.ok) {
      const status = visionResponse.status;
      return NextResponse.json({
        error: status === 429
          ? "Gemini's current free-tier quota is temporarily exhausted. Try again later."
          : status === 403 || status === 401
            ? "Gemini could not authorize the request. Check the GEMINI_API_KEY configured in Render."
            : status === 400 || status === 404
              ? "The configured Gemini image model is unavailable. Use gemini-3.5-flash-lite for image search."
              : "The Gemini visual search service could not analyse this photo right now."
      }, { status: status === 429 ? 429 : status === 401 || status === 403 ? 503 : 502 });
    }

    const visionPayload = await visionResponse.json();
    const candidate = visionPayload?.candidates?.[0];
    const raw = candidate?.content?.parts
      ?.map((part: { text?: string }) => part.text || "")
      .join("\n");
    let analysis: { query?: string; terms?: unknown[] };
    try {
      const content = typeof raw === "string"
        ? raw.trim().replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "")
        : "";
      if (!content) throw new Error("No text returned");
      analysis = JSON.parse(content);
    } catch {
      return NextResponse.json({
        error: candidate?.finishReason === "SAFETY"
          ? "This photo could not be analysed. Try a clear photo showing only the product."
          : "The photo could not be identified. Try a clearer product image."
      }, { status: 422 });
    }
    const terms = Array.from(new Set([analysis.query, ...(Array.isArray(analysis.terms) ? analysis.terms : [])]
      .filter((term): term is string => typeof term === "string")
      .map(term => term.trim().slice(0, 80))
      .filter(Boolean))).slice(0, 8);
    if (!terms.length) return NextResponse.json({ query: "", items: [] });

    // Match both complete phrases and meaningful individual words. Vision models often
    // return descriptive phrases (for example, "black leather handbag") that do not
    // occur verbatim in a seller's shorter product title.
    const stopWords = new Set(["the", "and", "for", "with", "from", "this", "that", "product", "item"]);
    const normalizedTerms = Array.from(new Set(terms.flatMap(term => {
      const words = term.toLowerCase().split(/[^a-z0-9À-ÿ]+/i).filter(word => word.length >= 3 && !stopWords.has(word));
      return [term.toLowerCase(), ...words];
    }))).slice(0, 24);
    const scoreProduct = (values: unknown[]) => {
      const searchable = values.filter((value): value is string => typeof value === "string").join(" ").toLowerCase();
      return normalizedTerms.reduce((score, term) => score + (searchable.includes(term) ? (term.includes(" ") ? 3 : 1) : 0), 0);
    };

    const db = await getDatabase();
    const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
    const clauses = normalizedTerms.map(term => {
      const regex = { $regex: escapeRegex(term), $options: "i" };
      return { $or: ["name", "description", "category", "brand", "sku"].map(field => ({ [field]: regex })) };
    });
    // Bound the candidate scan first, then load only the profiles and user records
    // associated with those candidates. Do not materialize every vendor profile
    // or every approved seller for each image-search request.
    const [candidateProducts, calendarSettings] = await Promise.all([
      db.collection("products")
        .find({ status: "active", $or: clauses })
        .sort({ featured: -1, createdAt: -1 })
        .limit(300)
        .toArray(),
      db.collection<{ _id: string; schedule?: unknown }>("platform_settings").findOne(
        { _id: "featured_promotion_calendar" },
        { projection: { schedule: 1 } },
      ),
    ]);
    const candidateSellerIds = Array.from(new Set(candidateProducts
      .map(item => String(item.sellerId || ""))
      .filter(id => /^[a-f0-9]{24}$/i.test(id))));
    const candidateObjectIds = candidateSellerIds.map(id => new ObjectId(id));
    const [profiles, approvedUsers] = candidateSellerIds.length
      ? await Promise.all([
          db.collection("seller_profiles").find(
            {
              $or: [
                { userId: { $in: candidateObjectIds } },
                { userId: { $in: candidateSellerIds } },
              ],
              status: "approved",
              businessType: { $in: allowedBusinessTypes },
            },
            { projection: { userId: 1, businessType: 1, storeName: 1, publishStoreName: 1 } },
          ).toArray(),
          db.collection("users").find(
            { _id: { $in: candidateObjectIds }, role: "seller", sellerStatus: "approved" },
            { projection: { _id: 1, businessVerified: 1 } },
          ).toArray(),
        ])
      : [[], []];
    const profileByUserId = new Map(profiles.map(profile => [String(profile.userId), profile]));
    const approvedUserIds = new Set(approvedUsers.map(user => String(user._id)));
    const approvedSellerIds = Array.from(profileByUserId.keys()).filter(id => approvedUserIds.has(id));
    const approvedSellerIdSet = new Set(approvedSellerIds);
    const found = candidateProducts
      .filter(item => approvedSellerIdSet.has(String(item.sellerId)))
      .slice(0, 100);
    if (!found.length) {
      return NextResponse.json({ query: analysis.query || terms[0], terms, items: [], matchType: "visual-description" }, { headers: { "Cache-Control": "no-store" } });
    }
    // Rank using the internal SKU when useful, but never serialize it to shoppers.
    found.sort((a, b) =>
      scoreProduct([b.name, b.description, b.category, b.brand, b.sku]) -
      scoreProduct([a.name, a.description, a.category, a.brand, a.sku])
    );
    const activeSeasonalKey = resolveActiveFeaturedPromotionKey(calendarSettings?.schedule, new Date());
    const storeNameBySeller = new Map(profiles.map(profile => [
      String(profile.userId),
      profile.publishStoreName === true && typeof profile.storeName === "string" ? profile.storeName.trim() : ""
    ]));
    const verifiedSellerIds = new Set(approvedUsers.filter(user => user.businessVerified === true).map(user => String(user._id)));
    const now = new Date();
    const nowMs = now.getTime();
    const items: Record<string, unknown>[] = found.map(item => {
      const rawPromotion = item.promotion && typeof item.promotion === "object" && !Array.isArray(item.promotion)
        ? item.promotion as Record<string, unknown>
        : null;
      const promotionAllowed = isProductPromotionAllowedByCalendar(rawPromotion?.type, activeSeasonalKey);
      const promotion = rawPromotion && promotionAllowed ? {
        type: rawPromotion.type,
        status: rawPromotion.status,
        startsAt: rawPromotion.startsAt,
        endsAt: rawPromotion.endsAt,
        discountPrice: rawPromotion.discountPrice,
        label: rawPromotion.label,
      } : null;
      const pricing = calculateProductPricing({
        price: item.price,
        discountPercent: item.discountPercent,
        promotion,
      }, nowMs);
      const storeName = storeNameBySeller.get(String(item.sellerId)) || "Marketplace seller";
      const publicProduct = toPublicProduct({ ...item, _id: String(item._id), promotion }, {
        seller: storeName,
        price: pricing.price,
        previousPrice: pricing.price < pricing.listPrice ? pricing.listPrice : undefined,
        discountPercent: pricing.discountPercent,
        promotionLabel: pricing.promotionWindowActive && typeof promotion?.type === "string"
          ? getPromotionLabel(promotion.type)
          : null,
        promotion,
        sellerStoreName: storeName,
        sellerBusinessType: profileByUserId.get(String(item.sellerId))?.businessType,
        sellerBusinessVerified: verifiedSellerIds.has(String(item.sellerId)),
      });
      // Keep the existing UI field as a server-derived public label; never expose
      // the raw MongoDB document or its internal identifiers.
      return { ...publicProduct, sellerName: storeName };
    });
    return NextResponse.json({ query: analysis.query || terms[0], terms, items, matchType: "visual-description" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ImageProcessingError) {
      const status = error.code === "too_large" ? 413 : error.code === "unsupported" ? 415 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Image search is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
