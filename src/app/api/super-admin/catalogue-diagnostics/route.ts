import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = await getDatabase();
    const now = new Date();
    const collectionNames = new Set(
      (await db.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name),
    );

    const [activeProducts, allProducts, approvedProfiles, activeSubscriptionProfiles, approvedUsers] =
      await Promise.all([
        db.collection("products").countDocuments({ status: "active" }),
        db.collection("products").countDocuments({}),
        db.collection("seller_profiles").countDocuments({ status: "approved" }),
        db.collection("seller_profiles").countDocuments({
          status: "approved",
          businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] },
          "vendorSubscription.status": { $in: ["trial", "active"] },
          "vendorSubscription.currentPeriodEndAt": { $gt: now },
        }),
        db.collection("users").countDocuments({ role: "seller", sellerStatus: "approved" }),
      ]);

    const eligibleProfiles = await db.collection("seller_profiles").find(
      {
        status: "approved",
        businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] },
        "vendorSubscription.status": { $in: ["trial", "active"] },
        "vendorSubscription.currentPeriodEndAt": { $gt: now },
      },
      { projection: { userId: 1 } },
    ).toArray();

    const eligibleObjectIds = eligibleProfiles
      .map((profile) => String(profile.userId))
      .filter((id) => /^[a-f0-9]{24}$/i.test(id))
      .map((id) => new ObjectId(id));

    const eligibleApprovedUsers = eligibleObjectIds.length
      ? await db.collection("users").find(
          {
            _id: { $in: eligibleObjectIds },
            role: "seller",
            sellerStatus: "approved",
          },
          { projection: { _id: 1 } },
        ).toArray()
      : [];

    const eligibleSellerIds = eligibleApprovedUsers.map((user) => String(user._id));
    const activeProductsForEligibleSellers = eligibleSellerIds.length
      ? await db.collection("products").countDocuments({
          status: "active",
          sellerId: { $in: eligibleSellerIds },
        })
      : 0;

    const databaseName = process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true"
      ? "kejetia_mfa_staging"
      : (process.env.MONGODB_DB || "KejetiaMarket");

    return NextResponse.json(
      {
        status: "ok",
        database: databaseName,
        collections: {
          products: collectionNames.has("products"),
          seller_profiles: collectionNames.has("seller_profiles"),
          users: collectionNames.has("users"),
        },
        counts: {
          allProducts,
          activeProducts,
          approvedSellerProfiles: approvedProfiles,
          approvedProfilesWithCurrentSubscription: activeSubscriptionProfiles,
          approvedSellerUsers: approvedUsers,
          eligibleApprovedSellers: eligibleSellerIds.length,
          activeProductsForEligibleSellers,
        },
        checkedAt: now.toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Catalogue diagnostics failed. Check server logs for the underlying error." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
