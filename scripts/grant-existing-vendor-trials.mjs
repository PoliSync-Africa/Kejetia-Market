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
    const now = new Date();
    const endAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const approved = await users.find(
      { role: "seller", sellerStatus: "approved", disabledAt: { $exists: false } },
      { projection: { _id: 1 } }
    ).toArray();
    const ids = approved.map((user) => user._id);
    const eligible = ids.length ? await profiles.find({
      userId: { $in: ids },
      status: "approved",
      "vendorSubscription.status": { $nin: ["active", "paid"] },
      "vendorSubscription.trialStartedAt": { $exists: false },
      "vendorSubscription.trialEndsAt": { $exists: false }
    }, { projection: { _id: 1, userId: 1 } }).toArray() : [];
    console.log("Database:", db.databaseName);
    console.log("Approved vendor profiles:", ids.length);
    console.log("Eligible existing vendors for a new 30-day trial:", eligible.length);
    console.log("Trial window:", now.toISOString(), "to", endAt.toISOString());
    if (!apply) {
      console.log("DRY RUN ONLY. No database changes made. Review this list and rerun with --apply to issue trials.");
      return;
    }
    let issued = 0;
    for (const profile of eligible) {
      const result = await profiles.updateOne({
        _id: profile._id,
        status: "approved",
        "vendorSubscription.status": { $nin: ["active", "paid"] },
        "vendorSubscription.trialStartedAt": { $exists: false },
        "vendorSubscription.trialEndsAt": { $exists: false }
      }, {
        $set: {
          "vendorSubscription.status": "trial",
          "vendorSubscription.trialStartedAt": now,
          "vendorSubscription.trialEndsAt": endAt,
          "vendorSubscription.currentPeriodEndAt": endAt,
          "vendorSubscription.currency": "GHS",
          "vendorSubscription.monthlyPriceGhs": 100,
          "vendorSubscription.trialIssuedBy": "existing-approved-vendor-rollout",
          "vendorSubscription.updatedAt": now
        }
      });
      issued += result.modifiedCount;
    }
    await db.collection("admin_audit_log").insertOne({
      action: "existing_vendor_trials_issued",
      actorRole: "system_migration",
      targetType: "vendor_subscription_rollout",
      eligibleCount: eligible.length,
      issuedCount: issued,
      trialDurationDays: 30,
      monthlyPriceGhs: 100,
      createdAt: new Date()
    });
    console.log("Trials issued:", issued);
  } finally {
    await client.close();
  }
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
