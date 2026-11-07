import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { calculateProductPricing, getPromotionLabel } from "@/lib/product-pricing";
import { ObjectId, type Document, type UpdateFilter } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { assertQuantity } from "@/lib/marketplace";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const db = await getDatabase();
  const cart = await db.collection("carts").findOne({ userId: user._id });
  type StoredCartItem = { productId?: unknown; quantity?: unknown; [key: string]: unknown };
  const storedItems = (Array.isArray(cart?.items) ? cart.items : []) as unknown as StoredCartItem[];
  const isValidProductId = (value: unknown): value is ObjectId | string =>
    (typeof value === "string" || value instanceof ObjectId) && ObjectId.isValid(value);
  if (storedItems.some((item) => !isValidProductId(item.productId))) {
    return NextResponse.json(
      { error: "Your cart contains an invalid item. Remove it and add it again." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  const normalizedItems: Array<StoredCartItem & { productId: ObjectId; quantity: number }> = storedItems.map((item) => ({
    ...item,
    productId: item.productId instanceof ObjectId ? item.productId : new ObjectId(item.productId as string),
    quantity: Number(item.quantity)
  }));
  const uniqueItems = new Map<string, (typeof normalizedItems)[number]>();
  for (const item of normalizedItems) {
    uniqueItems.set(item.productId.toString(), item);
  }
  // Avoid showing or charging legacy duplicate lines while the cart is read.
  let rawItems = [...uniqueItems.values()];
  if (rawItems.some((item) => !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 999)) {
    return NextResponse.json(
      { error: "Your cart contains an invalid quantity. Remove the affected item and add it again." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  const ids = rawItems.map((item) => item.productId);
  const products = await db.collection("products").find({ _id: { $in: ids }, status: "active" }).toArray();
  const byId = new Map(products.map((product) => [product._id.toString(), product]));
  const unavailableItems = rawItems.filter((item) => !byId.has(item.productId.toString()));
  if (unavailableItems.length) {
    // Delisted/deleted products should not trap a buyer in a permanent 409.
    // Remove only unavailable lines from this buyer's cart; order history is untouched.
    const unavailableIds = unavailableItems.flatMap((item) => [item.productId, item.productId.toString()]);
    const removeUnavailableItems = {
      $pull: { items: { productId: { $in: unavailableIds } } },
      $set: { updatedAt: new Date() }
    } as unknown as UpdateFilter<Document>;
    await db.collection<Document>("carts").updateOne({ userId: user._id }, removeUnavailableItems);
    rawItems = rawItems.filter((item) => byId.has(item.productId.toString()));
  }
  if (products.some((product) => !Number.isFinite(Number(product.price)) || Number(product.price) <= 0)) {
    return NextResponse.json(
      { error: "A product in your cart has an invalid price. Contact the seller to correct the listing." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (products.some((product) => typeof product.currency === "string" && product.currency.trim().toUpperCase() !== "GHS")) {
    return NextResponse.json({ error: "Kejetia Market accepts Ghanaian cedis (GHS) only. A product in your cart has an unsupported currency; contact the seller to correct its price." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  const now = Date.now();

  const items = rawItems.map((item) => {
    const product = byId.get(item.productId.toString());
    if (!product) return null;

    const quantity = item.quantity;
    const pricing = calculateProductPricing({ price: product.price, discountPercent: product.discountPercent, promotion: product.promotion }, now);
    const listPrice = pricing.listPrice;
    const price = pricing.price;
    const discountPercent = pricing.discountPercent;
    const promotionLabel = pricing.promotionWindowActive && typeof product.promotion?.type === "string"
      ? getPromotionLabel(product.promotion.type)
      : null;

    return {
      productId: product._id.toString(),
      name: product.name,
      image: product.image || product.images?.[0] || "",
      sellerName: product.sellerName,
      listPrice,
      price,
      discountPercent,
      promotionLabel,
      currency: "GHS",
      quantity,
      lineTotal: Math.round(price * quantity * 100) / 100,
      savings: Math.round((listPrice - price) * quantity * 100) / 100,
      availableStock: product.stock
    };
  }).filter(Boolean);

  const total = items.reduce((sum, item) => sum + (item?.lineTotal || 0), 0);
  const savings = items.reduce((sum, item) => sum + (item?.savings || 0), 0);
  return NextResponse.json({ items, total: Math.round(total * 100) / 100, savings: Math.round(savings * 100) / 100, currency: "GHS", ...(unavailableItems.length ? { warning: `${unavailableItems.length} unavailable product(s) were removed from your cart. Review your updated cart before checkout.` } : {}) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  const productId = typeof body?.productId === "string" ? body.productId : "";
  const quantity = assertQuantity(body?.quantity);
  if (!ObjectId.isValid(productId) || !quantity) return NextResponse.json({ error: "Valid productId and quantity are required." }, { status: 400 });

  const db = await getDatabase();
  const product = await db.collection("products").findOne({ _id: new ObjectId(productId), status: "active" });
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  if (typeof product.currency === "string" && product.currency.trim().toUpperCase() !== "GHS") {
    return NextResponse.json({ error: "Kejetia Market accepts Ghanaian cedis (GHS) only. This product has an unsupported currency; contact the seller to correct its price." }, { status: 409 });
  }
  if (!Number.isFinite(Number(product.price)) || Number(product.price) <= 0) {
    return NextResponse.json({ error: "This product has an invalid price. Contact the seller to correct the listing." }, { status: 409 });
  }
  if (!Number.isSafeInteger(product.stock) || product.stock < 0 || product.stock < quantity) return NextResponse.json({ error: "Not enough stock available." }, { status: 409 });

  const carts = db.collection<Document>("carts");
  const now = new Date();
  const cart = await carts.findOne({ userId: user._id }, { projection: { _id: 1 } });
  const targetId = cart?._id || user._id;

  // Replace the target product entry atomically. Filtering it out before
  // appending ensures concurrent requests cannot create duplicate lines in
  // the same cart document, including when older data already has duplicates.
  const updatePipeline = [
    {
      $set: {
        userId: { $ifNull: ["$userId", { $literal: user._id }] },
        createdAt: { $ifNull: ["$createdAt", { $literal: now }] },
        updatedAt: { $literal: now },
        items: {
          $concatArrays: [
            {
              $filter: {
                input: { $ifNull: ["$items", []] },
                as: "item",
                cond: { $ne: ["$item.productId", { $literal: product._id }] }
              }
            },
            [{ productId: { $literal: product._id }, quantity: { $literal: quantity } }]
          ]
        }
      }
    }
  ];

  try {
    await carts.updateOne({ _id: targetId, userId: user._id }, updatePipeline, { upsert: !cart });
  } catch (error) {
    // If two first-time requests race to create the deterministic cart _id,
    // one insert may hit the _id index. Retry as an update of the winner.
    const duplicateKey = typeof error === "object" && error !== null && "code" in error &&
      (error as { code?: unknown }).code === 11000;
    if (!duplicateKey || cart) throw error;
    await carts.updateOne({ _id: user._id, userId: user._id }, updatePipeline);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const productId = new URL(request.url).searchParams.get("productId") || "";
  if (!ObjectId.isValid(productId)) return NextResponse.json({ error: "Valid productId is required." }, { status: 400 });
  const db = await getDatabase();
  const objectId = new ObjectId(productId);
  const pullUpdate = {
    // Remove both canonical ObjectId values and legacy string IDs so older
    // cart records cannot leave an item behind after the buyer removes it.
    $pull: { items: { productId: { $in: [objectId, productId] } } },
    $set: { updatedAt: new Date() }
  } as unknown as UpdateFilter<Document>;
  await db.collection<Document>("carts").updateOne({ userId: user._id }, pullUpdate);
  return NextResponse.json({ ok: true });
}