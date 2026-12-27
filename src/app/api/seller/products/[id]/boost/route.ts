import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ADS_FROZEN_MESSAGE, isAdvertisingFrozen } from "@/lib/advertising-account";
import { boostEligibility, planBoost } from "@/lib/kejetia-assist-rules.mjs";
import { recordBusinessEvent } from "@/lib/business-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * One-tap Boost: turn a vendor's own live listing into a Sponsored product
 * promotion at the approved price. It joins the normal review queue; payment
 * opens only after Kejetia Market approves it, exactly like any other promotion.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to boost a listing." }, { status: 401, headers: NO_STORE });
  if (user.role === "staff" || user.sellerStatus === "suspended") return NextResponse.json({ error: "This account cannot promote listings." }, { status: 403, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "This listing is not in your shop." }, { status: 400, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Choose 7 days or 30 days for the boost." }, { status: 400, headers: NO_STORE });
  const now = new Date();
  const plan = planBoost((parsed.value as Record<string, unknown>).days, now);
  if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 400, headers: NO_STORE });

  const db = await getDatabase();
  if (await isAdvertisingFrozen(db, user._id)) return NextResponse.json({ error: ADS_FROZEN_MESSAGE }, { status: 403, headers: NO_STORE });
  const productId = new ObjectId(id);
  const product = await db.collection("products").findOne({ _id: productId, sellerId: user._id.toString() }, { projection: { sellerId: 1, status: 1, stock: 1, image: 1, images: 1, name: 1 } });
  const eligible = boostEligibility(product, user._id.toString());
  if (!eligible.ok) return NextResponse.json({ error: eligible.error }, { status: product ? 409 : 404, headers: NO_STORE });

  const campaigns = db.collection("advertising_campaigns");
  const running = await campaigns.findOne(
    { advertiserUserId: user._id, boostProductId: productId, status: { $in: ["pending_review", "approved", "active", "scheduled"] }, endAt: { $gt: now } },
    { projection: { status: 1 } }
  );
  if (running) {
    return NextResponse.json({ error: running.status === "pending_review" ? "This listing already has a boost waiting for review." : "This listing already has a boost. You can boost it again when that one ends." }, { status: 409, headers: NO_STORE });
  }

  // Ads live inside the vendor's own account: the advertiser profile is created from the shop on first use.
  const applications = db.collection("advertiser_applications");
  let application = await applications.findOne({ userId: user._id, status: { $in: ["pending", "approved"] } }, { sort: { status: 1, createdAt: -1 } });
  if (!application) {
    const profile = await db.collection("seller_profiles").findOne({ $or: [{ userId: user._id }, { userId: user._id.toString() }] }, { projection: { storeName: 1, phone: 1 } });
    const businessName = (typeof profile?.storeName === "string" && profile.storeName.trim() ? profile.storeName.trim() : `${user.firstName} ${user.surname}`.trim()).slice(0, 160);
    const phone = (typeof profile?.phone === "string" && profile.phone.trim() ? profile.phone.trim() : user.phone || "").slice(0, 40);
    const email = (user.email || "").slice(0, 254);
    if (!businessName || (!phone && !email)) return NextResponse.json({ error: "Add your shop name and a phone number or email to your vendor profile before boosting." }, { status: 409, headers: NO_STORE });
    const created = await applications.insertOne({
      userId: user._id, advertiserUserId: user._id, businessName, contactName: `${user.firstName} ${user.surname}`.trim().slice(0, 120), email, phone,
      country: "Ghana", category: "Retail / Consumer brand", website: "", registrationNumber: "", objective: "Product discovery",
      status: "approved", accountType: "business", createdAt: now, updatedAt: now, approvedAt: now, approvedBy: "self-service-registration"
    });
    await db.collection("users").updateOne({ _id: user._id }, { $set: { advertiserAccount: true, updatedAt: now } });
    application = await applications.findOne({ _id: created.insertedId });
  }
  if (!application) return NextResponse.json({ error: "Your advertiser profile could not be prepared. Try again." }, { status: 503, headers: NO_STORE });

  const productName = typeof product?.name === "string" && product.name.trim() ? product.name.trim() : "Listing";
  const result = await campaigns.insertOne({
    advertiserApplicationId: application._id, advertiserUserId: user._id, businessName: application.businessName,
    name: `Boost: ${productName}`.slice(0, 120), placement: plan.placement, objective: "Product discovery", templateId: null,
    creativeUrl: "", creativeText: "", destinationUrl: "", ctaType: "message", ctaTarget: productId.toString(),
    boostProductId: productId, source: "boost",
    startAt: plan.startAt, endAt: plan.endAt, budget: plan.amount, currency: "GHS",
    pricingApprovedAt: null, pricingApprovedBy: null, billingStatus: "not_configured", status: "pending_review",
    createdAt: now, updatedAt: now
  });
  const campaignId = result.insertedId.toString();
  await recordBusinessEvent(db, "promotion_submission", `promotion_submission:${campaignId}`, { placement: plan.placement, source: "boost", amount: plan.amount, campaignId });
  try {
    const key = `business-campaign-submitted:${campaignId}`;
    await db.collection("notifications").updateOne(
      { key },
      { $setOnInsert: { key, recipientId: user._id, type: "business_update", businessId: application._id.toString(), campaignId, event: "advertising_campaign_submitted", title: "Boost sent for review", message: `Your boost for ${productName} was sent for review. You pay GHS ${plan.amount.toFixed(2)} only after Kejetia Market approves it.`, metadata: { href: "/advertise" }, read: false, createdAt: now } },
      { upsert: true }
    );
  } catch {
    // The boost is saved; a missing notice must not undo it.
  }
  return NextResponse.json({
    ok: true, id: campaignId, status: "pending_review", days: plan.days, amount: plan.amount, startAt: plan.startAt.toISOString(), endAt: plan.endAt.toISOString(),
    message: `Boost sent for review. Nothing has been charged. You pay GHS ${plan.amount.toFixed(2)} from Ads & promotions once Kejetia Market approves it.`
  }, { status: 201, headers: NO_STORE });
}
