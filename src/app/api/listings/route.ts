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
const GHANA_REGIONS = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your listings." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!["buyer", "seller"].includes(user.role) || user.sellerStatus === "suspended") return NextResponse.json({ error: "This account cannot manage marketplace listings." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const [profile, items] = await Promise.all([
    db.collection("marketplace_seller_profiles").findOne({ userId: user._id }, { projection: { storeName: 1, storeSlug: 1, description: 1, phone: 1, whatsappPhone: 1, region: 1, townCity: 1, updatedAt: 1 } }),
    db.collection("products").find({ sellerId: user._id.toString() }, { projection: { name: 1, category: 1, price: 1, status: 1, createdAt: 1, updatedAt: 1, sellerMode: 1 } }).sort({ updatedAt: -1 }).limit(100).toArray()
  ]);
  const sellerId = user._id.toString();
  const sellerIds = ObjectId.isValid(sellerId) ? [sellerId, new ObjectId(sellerId)] : [sellerId];
  const leads = await getVendorListingLeads(db, sellerId, sellerIds);
  return NextResponse.json({ profile: profile ? { ...profile, _id: undefined } : null, items, leads }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to post a listing." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!["buyer", "seller"].includes(user.role) || user.sellerStatus === "suspended") return NextResponse.json({ error: "This account cannot post marketplace listings." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  // Existing approved shops retain the subscription-gated listing workflow.
  if (user.role === "seller" && user.sellerStatus === "approved") return NextResponse.json({ error: "Use Vendor Centre to post under your approved shop and subscription." }, { status: 409, headers: { "Cache-Control": "no-store" } });

  const parsed = await readJsonObjectLimited(request, 12 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Listing details are too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide valid listing details." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const body = parsed.value;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 160) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 4000) : "";
  const category = normalizeMarketplaceCategory(body.category);
  const price = Number(body.price);
  const phone = normalizeGhanaMobilePhone(typeof body.phone === "string" ? body.phone : user.phone || "");
  const whatsappInput = typeof body.whatsappPhone === "string" ? body.whatsappPhone.trim() : "";
  const whatsappPhone = whatsappInput ? normalizeGhanaMobilePhone(whatsappInput) : "";
  const regionInput = typeof body.region === "string" ? body.region.trim() : "";
  const region = GHANA_REGIONS.find(value => value.toLowerCase() === regionInput.toLowerCase()) || "";
  const townCity = typeof body.townCity === "string" ? body.townCity.trim().slice(0, 120) : "";
  const useShopProfile = body.useShopProfile === true;
  const ageConfirmed = body.ageConfirmed === true;
  const storeName = useShopProfile && typeof body.storeName === "string" ? body.storeName.trim().slice(0, 120) : "";
  const storeDescription = typeof body.storeDescription === "string" ? body.storeDescription.trim().slice(0, 1000) : "";
  const imageInput = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
  const imageUrl = imageInput && /^https:\/\//i.test(imageInput) && imageInput.length <= 2048 ? imageInput : "";
  if (!name || !description || !MARKETPLACE_CATEGORY_NAMES.includes(category) || !Number.isFinite(price) || price <= 0 || price > 1000000000 || !phone || (whatsappInput && !whatsappPhone) || !region || !townCity || !ageConfirmed || (useShopProfile && !storeName) || (imageInput && !imageUrl)) {
    return NextResponse.json({ error: "Confirm you are at least 21, then enter a title, description, valid category and price, valid Ghana phone number, region and town. WhatsApp and shop details are optional." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
  const allowed = await consumeAuthRateLimit(db, "personal-listing-create:" + user._id.toString(), 20, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "You have reached the hourly listing submission limit. Try again later." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });

  const now = new Date();
  const displayName = [user.firstName, user.surname].filter(Boolean).join(" ").trim() || (user.email ? user.email.split("@")[0] : "Kejetia member");
  if (storeName) {
    const shopSlugBase = slugify(storeName) || "shop";
    let storeSlug = "";
    for (let suffix = 1; suffix <= 100; suffix++) {
      const candidate = suffix === 1 ? shopSlugBase : shopSlugBase + "-" + suffix;
      const collision = await db.collection("marketplace_seller_profiles").findOne({ storeSlug: candidate, userId: { $ne: user._id } }, { projection: { _id: 1 } });
      if (!collision) { storeSlug = candidate; break; }
    }
    if (!storeSlug) return NextResponse.json({ error: "Unable to create a public shop URL. Try a different shop name." }, { status: 409, headers: { "Cache-Control": "no-store" } });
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
    if (!(await db.collection("products").findOne({ slug: candidate }))) { slug = candidate; break; }
  }
  if (!slug) return NextResponse.json({ error: "Unable to create a listing URL. Please try again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  const result = await db.collection("products").insertOne({
    name, slug, description, category, price: Math.round(price * 100) / 100, currency: "GHS",
    images: imageUrl ? [imageUrl] : [], image: imageUrl, stock: 1, lowStockThreshold: 0,
    status: "pending_review", sellerId: user._id.toString(), sellerMode: storeName ? "shop" : "personal",
    sellerName: displayName, sellerPhone: phone, sellerWhatsappPhone: whatsappPhone,
    sellerRegion: region, sellerTownCity: townCity, storeName, featured: false, rating: 0, reviews: 0,
    createdAt: now, updatedAt: now
  });
  return NextResponse.json({ id: result.insertedId.toString(), status: "pending_review", message: "Your listing has been submitted for review. It will appear publicly only after approval." }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
