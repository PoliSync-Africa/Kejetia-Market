import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";
import { assertSellerStoreNameIndex, isSellerStoreNameDuplicateError, isSellerStoreNameTaken, normalizeStoreName } from "@/lib/seller-store-name";
import { ensurePersonalSellerProfile, PersonalSellingAccessError } from "@/lib/personal-selling";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role === "staff" || user.sellerStatus === "suspended") {
    return NextResponse.json({ error: "This account is not eligible to sell. Contact support if you believe this is a mistake." }, { status: 403, headers: NO_STORE });
  }
  if (!user.verified) return NextResponse.json({ error: "Verify the email on your Kejetia account before enabling selling. This setup does not send a second verification code." }, { status: 403, headers: NO_STORE });
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (origin && expectedOrigin) {
    try {
      if (new URL(origin).origin !== new URL(expectedOrigin).origin) return NextResponse.json({ error: "Origin not allowed." }, { status: 403, headers: NO_STORE });
    } catch {
      return NextResponse.json({ error: "Selling setup is not configured for this origin." }, { status: 403, headers: NO_STORE });
    }
  }

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") {
    return NextResponse.json({ error: "Invalid selling setup request." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  }
  const body = parsed.value;
  if (body.mode !== "personal" && body.mode !== "shop") return NextResponse.json({ error: "Choose Post without a shop or Set up a shop." }, { status: 400, headers: NO_STORE });
  const mode = body.mode;
  const shopName = typeof body.shopName === "string" ? body.shopName.trim().slice(0, 80) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "";
  const region = typeof body.region === "string" ? body.region.trim().slice(0, 80) : "";
  const town = typeof body.town === "string" ? body.town.trim().slice(0, 80) : "";
  const rawShopPhone = typeof body.shopPhone === "string" ? body.shopPhone.trim() : "";
  const rawShopWhatsapp = typeof body.shopWhatsapp === "string" ? body.shopWhatsapp.trim() : "";
  const whatsappSameAsPhone = body.whatsappSameAsPhone === true;

  if (mode === "shop" && shopName.length < 2) {
    return NextResponse.json({ error: "Enter a shop name of at least two characters, or choose Post without a shop." }, { status: 400, headers: NO_STORE });
  }
  const shopPhone = rawShopPhone ? normalizeGhanaMobilePhone(rawShopPhone) : "";
  if (rawShopPhone && !shopPhone) {
    return NextResponse.json({ error: "Enter the shop phone as a valid Ghana number beginning with +233." }, { status: 400, headers: NO_STORE });
  }
  const separateWhatsapp = rawShopWhatsapp ? normalizeGhanaMobilePhone(rawShopWhatsapp) : "";
  if (!whatsappSameAsPhone && rawShopWhatsapp && !separateWhatsapp) {
    return NextResponse.json({ error: "Enter WhatsApp as a valid Ghana number beginning with +233, or leave it blank for calls only." }, { status: 400, headers: NO_STORE });
  }
  const personalPhone = normalizeGhanaMobilePhone(user.phone) || "";
  if (whatsappSameAsPhone && !(shopPhone || personalPhone)) {
    return NextResponse.json({ error: "Enter a valid Ghana phone number before using one number for calls and WhatsApp." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  const rateLimitAllowed = await consumeAuthRateLimit(db, `seller-activate:${user._id.toString()}`, 10, 60 * 60 * 1000);
  if (!rateLimitAllowed) return NextResponse.json({ error: "Too many selling setup attempts. Try again later." }, { status: 429, headers: NO_STORE });
  const storeNameNormalized = mode === "shop" ? normalizeStoreName(shopName) : "";
  if (mode === "shop") {
    try {
      await assertSellerStoreNameIndex(db);
    } catch {
      return NextResponse.json({ error: "Shop name checks are temporarily unavailable. You can still post without a shop and try shop setup later." }, { status: 503, headers: NO_STORE });
    }
    if (await isSellerStoreNameTaken(db, shopName, user._id)) {
      return NextResponse.json({ error: "This shop name is already taken. Choose another name or post without a shop." }, { status: 409, headers: NO_STORE });
    }
  }

  try {
    await ensurePersonalSellerProfile(db, user);
  } catch (error) {
    if (error instanceof PersonalSellingAccessError) {
      return NextResponse.json({ error: "This account is not eligible to sell. Contact support if you believe this is a mistake." }, { status: 403, headers: NO_STORE });
    }
    return NextResponse.json({ error: "Selling setup is temporarily unavailable. Please try again." }, { status: 503, headers: NO_STORE });
  }

  if (mode === "shop") {
    const now = new Date();
    const shopWhatsapp = whatsappSameAsPhone ? (shopPhone || personalPhone) : separateWhatsapp;
    try {
      const saved = await db.collection("seller_profiles").updateOne(
        { status: "approved", $or: [{ userId: user._id }, { userId: user._id.toString() }] },
        { $set: {
          storeName: shopName,
          storeNameNormalized,
          publishStoreName: true,
          description,
          phone: shopPhone,
          whatsappPhone: shopWhatsapp,
          whatsappSameAsPhone,
          region,
          townCity: town,
          shopLocation: [town, region].filter(Boolean).join(", "),
          updatedAt: now,
        } },
      );
      if (saved.matchedCount !== 1) return NextResponse.json({ error: "Selling access changed. Refresh the page and try again." }, { status: 403, headers: NO_STORE });
    } catch (error) {
      if (isSellerStoreNameDuplicateError(error)) {
        return NextResponse.json({ error: "This shop name is already taken. Choose another name or post without a shop." }, { status: 409, headers: NO_STORE });
      }
      return NextResponse.json({ error: "Shop details could not be saved. Please try again." }, { status: 503, headers: NO_STORE });
    }

    const publicProfiles = db.collection("marketplace_seller_profiles");
    const existingPublic = await publicProfiles.findOne({ userId: user._id }, { projection: { storeSlug: 1, storeName: 1 } });
    const baseSlug = slugify(shopName) || "shop";
    let storeSlug = existingPublic?.storeName === shopName && typeof existingPublic?.storeSlug === "string" ? existingPublic.storeSlug : "";
    if (!storeSlug) {
      for (let suffix = 1; suffix <= 100; suffix++) {
        const candidate = suffix === 1 ? baseSlug : baseSlug + "-" + suffix;
        const collision = await publicProfiles.findOne({ storeSlug: candidate, userId: { $ne: user._id } }, { projection: { _id: 1 } });
        if (!collision) { storeSlug = candidate; break; }
      }
    }
    if (!storeSlug) return NextResponse.json({ error: "Unable to create a public shop URL. Choose another shop name or try again." }, { status: 409, headers: NO_STORE });
    const publicPhone = shopPhone || personalPhone;
    await publicProfiles.updateOne(
      { userId: user._id },
      { $set: { userId: user._id, storeName: shopName, storeSlug, description, phone: publicPhone, whatsappPhone: shopWhatsapp, whatsappSameAsPhone, region, townCity: town, updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
  }

  return NextResponse.json({
    ok: true,
    mode,
    status: "approved",
    message: mode === "shop"
      ? "Your shop details are saved. Your listings, messages, and analytics stay attached to this same account."
      : "Selling is enabled on your existing account. You can post personal items without setting up a shop.",
  }, { headers: NO_STORE });
}
