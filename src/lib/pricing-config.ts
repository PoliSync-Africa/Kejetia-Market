import type { Db, MongoClient } from "mongodb";

const MARKETPLACE_PRICING_KEY = "marketplace-default";
const MINIMUM_PRICING_VERSION = 2;

export async function updateMarketplacePricingWithAudit(
  db: Db,
  client: MongoClient,
  actorId: string,
  pricing: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const session = client.startSession();
  const now = new Date();
  let committedPricing: Record<string, unknown> | undefined;
  try {
    committedPricing = await session.withTransaction(async (): Promise<Record<string, unknown>> => {
      // Read the persisted version inside the same transaction. Never trust a
      // client-supplied version, and let MongoDB retry transaction conflicts.
      const saved = await db.collection("pricing_configs").findOne(
        { key: MARKETPLACE_PRICING_KEY },
        { session },
      );
      const savedVersion = Number(saved?.pricing?.version);
      const currentVersion =
        Number.isSafeInteger(savedVersion) && savedVersion >= MINIMUM_PRICING_VERSION
          ? savedVersion
          : MINIMUM_PRICING_VERSION;

      if (currentVersion >= Number.MAX_SAFE_INTEGER) {
        throw new Error("Marketplace pricing version limit reached.");
      }

      const versionedPricing = {
        ...pricing,
        version: currentVersion + 1,
        updatedAt: now,
        updatedBy: actorId,
      };

      await db.collection("pricing_configs").updateOne(
        { key: MARKETPLACE_PRICING_KEY },
        {
          $set: {
            key: MARKETPLACE_PRICING_KEY,
            pricing: versionedPricing,
            updatedAt: now,
            updatedBy: actorId,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true, session },
      );

      await db.collection("admin_audit_log").insertOne(
        {
          action: "marketplace_pricing_updated",
          actorId,
          actorType: "super_admin",
          targetType: "pricing_config",
          targetId: MARKETPLACE_PRICING_KEY,
          createdAt: now,
          pricingVersion: versionedPricing.version,
        },
        { session },
      );

      return versionedPricing;
    });
  } finally {
    await session.endSession();
  }

  if (!committedPricing) {
    throw new Error("Marketplace pricing transaction completed without a result.");
  }

  return committedPricing;
}
