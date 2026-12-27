import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { normalizeGhanaMobilePhone } from "@/lib/seller-phone-verification";
import { MARKETPLACE_CATEGORY_NAMES, normalizeMarketplaceCategory } from "@/lib/category-taxonomy.mjs";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getVendorListingLeads } from "@/lib/vendor-listing-analytics";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const GHANA_REGIONS = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);
}
function safeImages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && /^https:\/\//i.test(item) && item.length <= 2048).slice(0, 5);
}
function canManageListings(user: { role: string; sellerStatus?: string }) {
  return ["buyer","seller"].includes(user.role) && user.sellerStatus !== "suspended";
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your ads." }, { status: 401, headers: NO_STORE });
  if (!canManageListings(user)) return NextResponse.json({ error: "This account cannot manage marketplace listings." }, { status: 403, headers: NO_STORE });
  const db = await getDatabase();
  const sellerId = user._id.toString();
  const sellerIds = ObjectId.isValid(sellerId) ? [sellerId, new ObjectId(sellerId)] : [sellerId];
  const [profile, products, drafts, leads] = await Promise.all([
    db.collection("marketplace_seller_profiles").findOne({ userId: user._id }, { projection: { storeName: 1, storeSlug: 1, description: 1, phone: 1, whatsappPhone: 1, whatsappSameAsPhone: 1, region: 1, townCity: 1, updatedAt: 1 } }),
    db.collection("products").find({ sellerId }, { projection: { name: 1, description: 1, category: 1, price: 1, status: 1, images: 1, image: 1, region: 1, town: 1, createdAt: 1, updatedAt: 1, sellerMode: 1 } }).sort({ updatedAt: -1 }).limit(100).toArray(),
    db.collection("marketplace_listing_drafts").find({ userId: user._id }, { projection: { name: 1, description: 1, category: 1, price: 1, condition: 1, images: 1, phone: 1, whatsappPhone: 1, region: 1, townCity: 1, updatedAt: 1 } }).sort({ updatedAt: -1 }).limit(50).toArray(),
    getVendorListingLeads(db, sellerId, sellerIds)
  ]);
  const items: Array<{ _id: string; draft: boolean; updatedAt?: Date | string; [key: string]: unknown }> = [
    ...products.map(item => ({ ...item, _id: item._id.toString(), draft: false })),
    ...drafts.map(item => ({ ...item, _id: item._id.toString(), status: "draft", draft: true }))
  ];
  items.sort((a,b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
  return NextResponse.json({ profile: profile ? { ...profile, _id: undefined } : null, items, leads }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to post an ad." }, { status: 401, headers: NO_STORE });
  if (!canManageListings(user)) return NextResponse.json({ error: "This account cannot post marketplace listings." }, { status: 403, headers: NO_STORE });
  if (user.role === "seller" && user.sellerStatus === "approved") return NextResponse.json({ error: "Use Vendor Centre to post under your approved shop and subscription." }, { status: 409, headers: NO_STORE });

  const parsed = await readJsonObjectLimited(request, 24 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Ad details are too large." }, { status: 413, headers: NO_STORE });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide valid ad details." }, { status: 400, headers: NO_STORE });
  const body = parsed.value;
  const db = await getDatabase();
  const now = new Date();

  if (body.intent === "draft") {
    const draftId = typeof body.draftId === "string" && ObjectId.isValid(body.draftId) ? new ObjectId(body.draftId) : new ObjectId();
    const draft = {
      userId: user._id,
      name: typeof body.name === "string" ? body.name.trim().slice(0,160) : "",
      description: typeof body.description === "string" ? body.description.trim().slice(0,4000) : "",
      category: normalizeMarketplaceCategory(body.category),
      price: typeof body.price === "string" ? body.price.slice(0,32) : String(body.price ?? ""),
      condition: typeof body.condition === "string" ? body.condition.slice(0,32) : "Used",
      images: safeImages(body.images),
      phone: typeof body.phone === "string" ? body.phone.slice(0,40) : "",
      whatsappPhone: typeof body.whatsappPhone === "string" ? body.whatsappPhone.slice(0,40) : "",
      region: typeof body.region === "string" ? body.region.slice(0,80) : "",
      townCity: typeof body.townCity === "string" ? body.townCity.slice(0,120) : "",
      updatedAt: now
    };
    if (typeof body.draftId === "string" && ObjectId.isValid(body.draftId)) {
      const owned = await db.collection("marketplace_listing_drafts").findOne({ _id: draftId, userId: user._id }, { projection: { _id: 1 } });
      if (!owned) return NextResponse.json({ error: "Draft not found." }, { status: 404, headers: NO_STORE });
      await db.collection("marketplace_listing_drafts").updateOne({ _id: draftId, userId: user._id }, { $set: draft });
    } else {
      const count = await db.collection("marketplace_listing_drafts").countDocuments({ userId: user._id });
      if (count >= 50) return NextResponse.json({ error: "You have reached the 50 saved-draft limit. Delete an old draft before starting another." }, { status: 429, headers: NO_STORE });
      await db.collection("marketplace_listing_drafts").insertOne({ _id: draftId, ...draft, createdAt: now });
    }
    return NextResponse.json({ draftId: draftId.toString(), status: "draft" }, { headers: NO_STORE });
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0,160) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0,4000) : "";
  const category = normalizeMarketplaceCategory(body.category);
  const price = Number(body.price);
  const phone = normalizeGhanaMobilePhone(typeof body.phone === "string" ? body.phone : user.phone || "");
  const whatsappInput = typeof body.whatsappPhone === "string" ? body.whatsappPhone.trim() : "";
  const whatsappPhone = whatsappInput ? normalizeGhanaMobilePhone(whatsappInput) : "";
  const regionInput = typeof body.region === "string" ? body.region.trim() : "";
  const region = GHANA_REGIONS.find(value => value.toLowerCase() === regionInput.toLowerCase()) || "";
  const townCity = typeof body.townCity === "string" ? body.townCity.trim().slice(0,120) : "";
  const images = safeImages(body.images);
  const imageInput = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
  if (!images.length && imageInput && /^https:\/\//i.test(imageInput) && imageInput.length <= 2048) images.push(imageInput);
  const ageConfirmed = body.ageConfirmed === true;
  const useShopProfile = body.useShopProfile === true;
  const storeName = useShopProfile && typeof body.storeName === "string" ? body.storeName.trim().slice(0,120) : "";
  const storeDescription = typeof body.storeDescription === "string" ? body.storeDescription.trim().slice(0,1000) : "";
  if (!name || !description || !MARKETPLACE_CATEGORY_NAMES.includes(category) || !Number.isFinite(price) || price <= 0 || price > 1000000000 || !phone || (whatsappInput && !whatsappPhone) || !region || !townCity || !ageConfirmed || images.length === 0 || (useShopProfile && !storeName)) {
    return NextResponse.json({ error: "Add at least one photo, confirm you are at least 21, and enter a title, description, valid category and price, valid Ghana phone number, region and town." }, { status: 400, headers: NO_STORE });
  }

  const allowed = await consumeAuthRateLimit(db, "personal-listing-create:" + user._id.toString(), 20, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "You have reached the hourly ad submission limit. Try again later." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });

  if (storeName) {
    const shopSlugBase = slugify(storeName) || "shop";
    let storeSlug = "";
    for (let suffix = 1; suffix <= 100; suffix++) {
      const candidate = suffix === 1 ? shopSlugBase : shopSlugBase + "-" + suffix;
      const collision = await db.collection("marketplace_seller_profiles").findOne({ storeSlug: candidate, userId: { $ne: user._id } }, { projection: { _id: 1 } });
      if (!collision) { storeSlug = candidate; break; }
    }
    if (!storeSlug) return NextResponse.json({ error: "Unable to create a public shop URL. Try a different shop name." }, { status: 409, headers: NO_STORE });
    await db.collection("marketplace_seller_profiles").updateOne(
      { userId: user._id },
      { $set: { userId: user._id, storeName, storeSlug, description: storeDescription, phone, whatsappPhone, region, townCity, updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
  }

  const baseSlug = slugify(name) || "listing";
  let slug = "";
  for (let suffix = 1; suffix <= 100; suffix++) {
    const candidate = suffix === 1 ? baseSlug : baseSlug + "-" + suffix;
    if (!(await db.collection("products").findOne({ slug: candidate }, { projection: { _id: 1 } }))) { slug = candidate; break; }
  }
  if (!slug) return NextResponse.json({ error: "Unable to create an ad URL. Please try again." }, { status: 409, headers: NO_STORE });
  const displayName = [user.firstName, user.surname].filter(Boolean).join(" ").trim() || (user.email ? user.email.split("@")[0] : "Kejetia member");
  const result = await db.collection("products").insertOne({
    name, slug, description, category, price: Math.round(price * 100) / 100, currency: "GHS",
    images, image: images[0], stock: 1, lowStockThreshold: 0,
    condition: typeof body.condition === "string" ? body.condition.slice(0,32) : "Used",
    status: "pending_review", sellerId: user._id.toString(), sellerMode: storeName ? "shop" : "personal",
    sellerName: displayName, sellerPhone: phone, sellerWhatsappPhone: whatsappPhone,
    sellerRegion: region, sellerTownCity: townCity, region, town: townCity, storeName, featured: false, rating: 0, reviews: 0,
    createdAt: now, updatedAt: now
  });
  if (typeof body.draftId === "string" && ObjectId.isValid(body.draftId)) {
    try { await db.collection("marketplace_listing_drafts").deleteOne({ _id: new ObjectId(body.draftId), userId: user._id }); } catch { /* Listing is saved; clean up a stale draft later. */ }
  }
  return NextResponse.json({ id: result.insertedId.toString(), status: "pending_review", message: "Your ad has been submitted for review. It will appear publicly only after approval." }, { status: 201, headers: NO_STORE });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage drafts." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 2048);
  if (parsed.kind !== "ok" || typeof parsed.value.draftId !== "string" || !ObjectId.isValid(parsed.value.draftId)) return NextResponse.json({ error: "Valid draft ID is required." }, { status: 400, headers: NO_STORE });
  const result = await (await getDatabase()).collection("marketplace_listing_drafts").deleteOne({ _id: new ObjectId(parsed.value.draftId), userId: user._id });
  return NextResponse.json({ deleted: result.deletedCount === 1 }, { headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your ads." }, { status: 401, headers: NO_STORE });
  if (!canManageListings(user)) return NextResponse.json({ error: "This account cannot manage marketplace listings." }, { status: 403, headers: NO_STORE });
  if (user.role === "seller" && user.sellerStatus === "approved") return NextResponse.json({ error: "Use Vendor Centre to manage approved shop listings." }, { status: 409, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 2048);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide valid ad status details." }, { status: 400, headers: NO_STORE });
  const listingId = typeof parsed.value.listingId === "string" ? parsed.value.listingId : "";
  const status = parsed.value.status;
  if (!ObjectId.isValid(listingId) || !["active","paused","sold"].includes(String(status))) return NextResponse.json({ error: "Choose a valid ad and status." }, { status: 400, headers: NO_STORE });
  const result = await (await getDatabase()).collection("products").updateOne(
    { _id: new ObjectId(listingId), sellerId: user._id.toString(), sellerMode: "personal", status: { $in: ["active","paused","sold"] } },
    { $set: { status, updatedAt: new Date() } }
  );
  if (result.matchedCount !== 1) return NextResponse.json({ error: "This ad cannot be updated. It may still be under review or no longer belong to this account." }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ ok: true, status }, { headers: NO_STORE });
}
