import { MongoClient } from "mongodb";

const apply = process.argv.includes("--apply");
if (process.argv.includes("--dry-run") && apply) throw new Error("Choose either --dry-run or --apply.");
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is required.");

async function main() {
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB?.trim() || "KejetiaMarket");
    const profiles = db.collection("seller_profiles");
    const users = db.collection("users");
    const settings = db.collection("platform_settings");
    const now = new Date();
    let transition = await settings.findOne({ _id: "vendor_subscription_transition" });
    if (!transition && apply) {
      try {
        await settings.insertOne({
          _id: "vendor_subscription_transition",
          startedAt: now,
          endsAt: new Date(now.getTime() + 30 * 86400000),
          createdAt: now
        });
      } catch (error) {
        if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
      }
      transition = await settings.findOne({ _id: "vendor_subscription_transition" });
    }
    const startedAt = transition?.startedAt instanceof Date ? transition.startedAt : now;
    const endsAt = transition?.endsAt instanceof Date ? transition.endsAt : new Date(startedAt.getTime() + 30 * 86400000);
    const approved = await users.find(
      { role: "seller", sellerStatus: "approved", disabledAt: { $exists: false } },
      { projection: { _id: 1 } }
    ).toArray();
    const ids = approved.map((user) => user._id);
    const candidates = ids.length ? await profiles.find({
      userId: { $in: ids },
      status: "approved",
      "vendorSubscription.transitionPeriodApplied": { $ne: true }
    }, { projection: { _id: 1, userId: 1, reviewedAt: 1, createdAt: 1 } }).toArray() : [];
    const eligible = candidates.filter((profile) => {
      const approvedAt = profile.reviewedAt instanceof Date ? profile.reviewedAt : profile.createdAt instanceof Date ? profile.createdAt : null;
      return !approvedAt || approvedAt < startedAt;
    });
    console.log("Database:", db.databaseName);
    console.log("Approved vendor accounts:", ids.length);
    console.log("Eligible existing vendor profiles:", eligible.length);
    console.log("Transition window:", startedAt.toISOString(), "to", endsAt.toISOString());
    if (!apply) {
      console.log("DRY RUN ONLY. No database changes made. Rerun with --apply after reviewing the transition window and eligible count.");
      return;
    }
    let initialized = 0;
    for (const profile of eligible) {
      const result = await profiles.updateOne({
        _id: profile._id,
        status: "approved",
        "vendorSubscription.transitionPeriodApplied": { $ne: true }
      }, {
        $set: {
          "vendorSubscription.status": "active",
          "vendorSubscription.transitionPeriod": true,
          "vendorSubscription.transitionPeriodApplied": true,
          "vendorSubscription.transitionStartedAt": startedAt,
          "vendorSubscription.currentPeriodEndAt": endsAt,
          "vendorSubscription.currency": "GHS",
          "vendorSubscription.monthlyPriceGhs": 100,
          "vendorSubscription.yearlyPriceGhs": 1050,
          "vendorSubscription.transitionIssuedBy": "existing-approved-vendor-rollout",
          "vendorSubscription.updatedAt": now
        }
      });
      initialized += result.modifiedCount;
    }
    await db.collection("admin_audit_log").insertOne({
      action: "existing_vendor_transition_initialized",
      actorRole: "system_migration",
      targetType: "vendor_subscription_rollout",
      eligibleCount: eligible.length,
      initializedCount: initialized,
      transitionDurationDays: 30,
      monthlyPriceGhs: 100,
      yearlyPriceGhs: 1050,
      transitionStartedAt: startedAt,
      transitionEndsAt: endsAt,
      createdAt: new Date()
    });
    console.log("Existing vendor transitions initialized:", initialized);
  } finally {
    await client.close();
  }
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
