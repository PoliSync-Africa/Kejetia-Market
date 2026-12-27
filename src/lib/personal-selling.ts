import type { Db } from "mongodb";
import type { AuthUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { VENDOR_SUBSCRIPTION_PRICING } from "@/lib/vendor-subscription-pricing.mjs";

export class PersonalSellingAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersonalSellingAccessError";
  }
}

/**
 * Enable selling on the member's existing account. It does not create a second
 * login, require a shop, collect payout details, or start the trial early.
 * Existing approved shop fields and subscription history are preserved.
 */
export async function ensurePersonalSellerProfile(db: Db, user: AuthUser) {
  if (!user.verified) throw new PersonalSellingAccessError("EMAIL_VERIFICATION_REQUIRED");
  if (user.role === "staff" || user.sellerStatus === "suspended") {
    throw new PersonalSellingAccessError("SELLING_ACCESS_SUSPENDED");
  }

  const session = (await getMongoClient()).startSession();
  try {
    await session.withTransaction(async () => {
      const currentUser = await db.collection("users").findOne(
        {
          _id: user._id,
          role: { $in: ["buyer", "seller"] },
          sellerStatus: { $ne: "suspended" },
          disabledAt: { $exists: false },
          suspendedAt: { $exists: false },
        },
        { session, projection: { _id: 1, businessType: 1 } },
      );
      if (!currentUser) throw new PersonalSellingAccessError("SELLING_ACCESS_SUSPENDED");

      const profiles = db.collection("seller_profiles");
      const profile = await profiles.findOne({ $or: [{ userId: user._id }, { userId: user._id.toString() }] }, {
        session,
        projection: {
          status: 1, approvedAt: 1, approvalMethod: 1, storeName: 1, businessType: 1,
          vendorSubscription: 1,
        },
      });
      if (profile?.status === "suspended") throw new PersonalSellingAccessError("SELLING_ACCESS_SUSPENDED");

      const now = new Date();
      const subscription = profile?.vendorSubscription || {};
      const needsFirstListingState = !subscription.trialStartedAt &&
        !subscription.currentPeriodEndAt &&
        !["trial", "active"].includes(String(subscription.status || ""));
      const set: Record<string, unknown> = {
        status: "approved",
        approvedAt: profile?.approvedAt instanceof Date ? profile.approvedAt : now,
        approvalMethod: profile?.approvalMethod || "automatic_personal_selling",
        updatedAt: now,
      };

      if (!profile?.businessType && profile?.status !== "approved") set.businessType = currentUser.businessType || "retail";

      if (!profile) {
        Object.assign(set, {
          storeName: "",
          publishStoreName: false,
          description: "",
          phone: "",
          whatsappPhone: "",
          whatsappSameAsPhone: false,
          region: "",
          townCity: "",
          shopLocation: "",
          businessType: currentUser.businessType || "retail",
        });
      } else if (profile.status !== "approved" && typeof profile.storeName === "string" && profile.storeName.trim()) {
        // A previously pending shop is not published merely because personal selling was enabled.
        set.publishStoreName = false;
      }

      if (needsFirstListingState) {
        set.vendorSubscription = {
          ...subscription,
          status: "pending_first_listing",
          currency: VENDOR_SUBSCRIPTION_PRICING.currency,
          monthlyPriceGhs: VENDOR_SUBSCRIPTION_PRICING.standardMonthlyPriceGhs,
          introductoryMonthlyPriceGhs: VENDOR_SUBSCRIPTION_PRICING.introductoryMonthlyPriceGhs,
          yearlyPriceGhs: VENDOR_SUBSCRIPTION_PRICING.annualPriceGhs,
          updatedAt: now,
        };
      }

      await profiles.updateOne(
        profile ? { _id: profile._id } : { userId: user._id },
        { $set: set, $setOnInsert: { createdAt: now, userId: user._id } },
        { upsert: !profile, session },
      );
      const updatedUser = await db.collection("users").updateOne(
        { _id: user._id, role: { $in: ["buyer", "seller"] }, sellerStatus: { $ne: "suspended" } },
        { $set: { sellerStatus: "approved", updatedAt: now } },
        { session },
      );
      if (updatedUser.matchedCount !== 1) throw new PersonalSellingAccessError("SELLING_ACCESS_SUSPENDED");
    });
  } finally {
    await session.endSession();
  }

  const profile = await db.collection("seller_profiles").findOne({ $or: [{ userId: user._id }, { userId: user._id.toString() }] });
  if (!profile) throw new Error("PERSONAL_SELLER_PROFILE_NOT_CREATED");
  return profile;
}
